import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Files,
  FolderKanban,
  LayoutDashboard,
  RefreshCw,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchAllCongTac,
  fetchAllCongViec,
  fetchAllThietBi,
  fetchFiles,
  fetchHoSo,
  fetchProjectPermissionsByUser,
  fetchProjects,
  fetchUsers,
  isMissingPermissionsTableError,
} from '../services/supabaseApi';
import type {
  AuthUser,
  CongTacItem,
  CongViecItem,
  FileManagerItem,
  HoSoItem,
  ProjectItem,
  ThietBiItem,
  ToastType,
} from '../types';
import { resolveCreatorDisplay } from '../utils/creator';
import { isSafeHttpUrl } from '../utils/drive';
import { StatusBadge } from './StatusBadge';

interface DashboardTabProps {
  currentUser: AuthUser;
  canManageProjects: boolean;
  onNavigateToProjects: () => void;
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

interface RecentDocumentRow {
  key: string;
  kind: 'ho_so' | 'file';
  title: string;
  url: string | null;
  projectId: string | null;
  dateRaw: string | null;
  timestamp: number;
  creatorRaw: string | null | undefined;
}

interface DonutSlice {
  name: string;
  value: number;
  color: string;
}

interface ProjectBarDatum {
  id: string;
  name: string;
  fullName: string;
  congTac: number;
  congViec: number;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function isCompletedTaskStatus(status: string | null | undefined): boolean {
  const s = normalizeText(status);
  return s === 'hoàn thành' || s === 'hoan thanh' || s === 'done' || s === 'completed';
}

function isCancelledOrOverdueStatus(status: string | null | undefined): boolean {
  const s = normalizeText(status);
  return s.includes('quá hạn') || s.includes('qua han') || s.includes('hủy') || s.includes('huy');
}

function parseDateTimestamp(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3]);
    return new Date(year, month, day).getTime() || 0;
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatDateVi(raw: string | null | undefined): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) return trimmed;
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const ts = Date.parse(trimmed);
  if (!Number.isNaN(ts)) {
    const d = new Date(ts);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }
  return trimmed;
}

function truncateLabel(text: string, max = 14): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trim()}…`;
}

function getTaskPriorityRank(task: CongViecItem, todayStartMs: number): number {
  if (isCompletedTaskStatus(task.trang_thai)) return 3;
  if (isCancelledOrOverdueStatus(task.trang_thai)) return 0;
  const deadlineMs = parseDateTimestamp(task.deadline);
  if (deadlineMs > 0 && deadlineMs < todayStartMs) return 0;
  if (deadlineMs > 0) return 1;
  return 2;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: {
    fullName?: string;
    name?: string;
  };
}

function GlassChartTooltip({
  active,
  payload,
  label,
  isDonut = false,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
  isDonut?: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const heading = isDonut
    ? payload[0]?.name || ''
    : payload[0]?.payload?.fullName || label || '';

  return (
    <div className="min-w-[150px] rounded-lg border border-white/25 bg-[#0c0f14]/92 px-3 py-2 text-xs text-white shadow-xl backdrop-blur-md">
      {heading ? <p className="mb-1.5 font-semibold text-white">{heading}</p> : null}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.name ?? idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-sky-100/85">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#38bdf8' }}
              />
              <span>{entry.name || 'Số lượng'}</span>
            </span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {entry.value ?? 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardTab({
  currentUser,
  canManageProjects,
  onNavigateToProjects,
  onNotify,
}: DashboardTabProps) {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [congTacList, setCongTacList] = useState<CongTacItem[]>([]);
  const [congViecList, setCongViecList] = useState<CongViecItem[]>([]);
  const [thietBiList, setThietBiList] = useState<ThietBiItem[]>([]);
  const [hoSoList, setHoSoList] = useState<HoSoItem[]>([]);
  const [fileList, setFileList] = useState<FileManagerItem[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [allowedProjectIds, setAllowedProjectIds] = useState<Set<string> | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboardData = useCallback(
    async (isManualRefresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const [
          projectsRes,
          congTacRes,
          congViecRes,
          thietBiRes,
          hoSoRes,
          filesRes,
          usersRes,
          permsRes,
        ] = await Promise.allSettled([
          fetchProjects(),
          fetchAllCongTac(),
          fetchAllCongViec(),
          fetchAllThietBi(),
          fetchHoSo(),
          fetchFiles(),
          fetchUsers(),
          canManageProjects
            ? Promise.resolve(null)
            : fetchProjectPermissionsByUser(currentUser.id),
        ]);

        const failedTables: string[] = [];

        if (projectsRes.status === 'fulfilled') {
          setProjects(projectsRes.value);
        } else {
          failedTables.push('Dự án');
        }

        if (congTacRes.status === 'fulfilled') {
          setCongTacList(congTacRes.value);
        } else {
          failedTables.push('Công tác');
        }

        if (congViecRes.status === 'fulfilled') {
          setCongViecList(congViecRes.value);
        } else {
          failedTables.push('Công việc');
        }

        if (thietBiRes.status === 'fulfilled') {
          setThietBiList(thietBiRes.value);
        } else {
          failedTables.push('Thiết bị');
        }

        if (hoSoRes.status === 'fulfilled') {
          setHoSoList(hoSoRes.value);
        } else {
          failedTables.push('Hồ sơ');
        }

        if (filesRes.status === 'fulfilled') {
          setFileList(filesRes.value);
        } else {
          failedTables.push('File');
        }

        if (usersRes.status === 'fulfilled') {
          setUsers(usersRes.value);
        }

        if (canManageProjects) {
          setAllowedProjectIds(null);
        } else if (permsRes.status === 'fulfilled') {
          const rows = permsRes.value ?? [];
          setAllowedProjectIds(new Set(rows.map((r) => String(r.du_an_id ?? '').trim()).filter(Boolean)));
        } else if (isMissingPermissionsTableError(permsRes.reason)) {
          setAllowedProjectIds(null);
        } else {
          setAllowedProjectIds(new Set());
        }

        if (projectsRes.status === 'rejected' && congViecRes.status === 'rejected') {
          setError('Không thể tải dữ liệu tổng quan từ Supabase. Vui lòng thử lại.');
        } else if (failedTables.length > 0) {
          onNotify(
            'info',
            'Tải dữ liệu một phần',
            `Không thể tải bảng: ${failedTables.join(', ')}.`
          );
        } else if (isManualRefresh) {
          onNotify('success', 'Đã làm mới dữ liệu tổng quan');
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Không thể tải dữ liệu tổng quan.';
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [canManageProjects, currentUser.id, onNotify]
  );

  useEffect(() => {
    void loadDashboardData(false);
  }, [loadDashboardData]);

  // Scope visible projects to authorized access for non-admin accounts.
  const authorizedProjects = useMemo(() => {
    if (allowedProjectIds === null) return projects;
    return projects.filter((p) => allowedProjectIds.has(String(p.id)));
  }, [projects, allowedProjectIds]);

  const authorizedProjectIdSet = useMemo(
    () => new Set(authorizedProjects.map((p) => String(p.id))),
    [authorizedProjects]
  );

  // Reset filter if selected project is no longer in the authorized list.
  useEffect(() => {
    if (selectedProjectId !== 'ALL' && !authorizedProjectIdSet.has(selectedProjectId)) {
      setSelectedProjectId('ALL');
    }
  }, [selectedProjectId, authorizedProjectIdSet]);

  const projectNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of authorizedProjects) {
      map.set(String(p.id), p.ten_du_an || p.id);
    }
    return map;
  }, [authorizedProjects]);

  // Filter all datasets by authorization + selected project dropdown.
  const matchProject = useCallback(
    (duAnId: string | null | undefined) => {
      const id = (duAnId ?? '').trim();
      if (selectedProjectId !== 'ALL') {
        return id === selectedProjectId;
      }
      if (allowedProjectIds === null) return true;
      return id ? authorizedProjectIdSet.has(id) : false;
    },
    [selectedProjectId, allowedProjectIds, authorizedProjectIdSet]
  );

  const filteredProjects = useMemo(() => {
    if (selectedProjectId === 'ALL') return authorizedProjects;
    return authorizedProjects.filter((p) => String(p.id) === selectedProjectId);
  }, [authorizedProjects, selectedProjectId]);

  const filteredCongTac = useMemo(
    () => congTacList.filter((item) => matchProject(item.du_an_id)),
    [congTacList, matchProject]
  );

  const filteredCongViec = useMemo(
    () => congViecList.filter((item) => matchProject(item.du_an_id)),
    [congViecList, matchProject]
  );

  const filteredThietBi = useMemo(
    () => thietBiList.filter((item) => matchProject(item.du_an_id)),
    [thietBiList, matchProject]
  );

  const filteredHoSo = useMemo(
    () => hoSoList.filter((item) => matchProject(item.du_an_id)),
    [hoSoList, matchProject]
  );

  const filteredFiles = useMemo(
    () => fileList.filter((item) => matchProject(item.du_an_id)),
    [fileList, matchProject]
  );

  // KPI metrics
  const kpiStats = useMemo(() => {
    const activeProjects = filteredProjects.filter(
      (p) => normalizeText(p.trang_thai) === 'đang triển khai'
    ).length;
    const completedProjects = filteredProjects.filter(
      (p) => normalizeText(p.trang_thai) === 'hoàn thành'
    ).length;

    const totalTasks = filteredCongViec.length;
    const completedTasks = filteredCongViec.filter((t) =>
      isCompletedTaskStatus(t.trang_thai)
    ).length;
    const completionPct =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const totalHoSo = filteredHoSo.length;
    const totalFiles = filteredFiles.length;
    const totalDocuments = totalHoSo + totalFiles;

    return {
      totalProjects: filteredProjects.length,
      activeProjects,
      completedProjects,
      totalTasks,
      completedTasks,
      completionPct,
      totalHoSo,
      totalFiles,
      totalDocuments,
      totalCongTac: filteredCongTac.length,
      totalThietBi: filteredThietBi.length,
    };
  }, [
    filteredProjects,
    filteredCongViec,
    filteredHoSo,
    filteredFiles,
    filteredCongTac,
    filteredThietBi,
  ]);

  // Donut Chart: task status distribution from cong_viec
  const taskStatusDonutData = useMemo<DonutSlice[]>(() => {
    let completed = 0;
    let inProgress = 0;
    let overdueOrCancelled = 0;
    let other = 0;

    for (const item of filteredCongViec) {
      if (isCompletedTaskStatus(item.trang_thai)) {
        completed += 1;
      } else if (isCancelledOrOverdueStatus(item.trang_thai)) {
        overdueOrCancelled += 1;
      } else if (!item.trang_thai || normalizeText(item.trang_thai).includes('chờ') || normalizeText(item.trang_thai).includes('đang')) {
        inProgress += 1;
      } else {
        other += 1;
      }
    }

    const slices: DonutSlice[] = [
      { name: 'Hoàn thành', value: completed, color: '#34d399' },
      { name: 'Đang chờ / Thực hiện', value: inProgress, color: '#fbbf24' },
      { name: 'Quá hạn / Hủy', value: overdueOrCancelled, color: '#fb7185' },
    ];
    if (other > 0) {
      slices.push({ name: 'Trạng thái khác', value: other, color: '#7dd3fc' });
    }
    return slices.filter((s) => s.value > 0);
  }, [filteredCongViec]);

  // Bar Chart: công tác & công việc count by project
  const projectBarData = useMemo<ProjectBarDatum[]>(() => {
    const congTacCountMap = new Map<string, number>();
    const congViecCountMap = new Map<string, number>();

    for (const item of filteredCongTac) {
      const id = (item.du_an_id ?? '').trim();
      if (!id) continue;
      congTacCountMap.set(id, (congTacCountMap.get(id) ?? 0) + 1);
    }

    for (const item of filteredCongViec) {
      const id = (item.du_an_id ?? '').trim();
      if (!id) continue;
      congViecCountMap.set(id, (congViecCountMap.get(id) ?? 0) + 1);
    }

    return filteredProjects
      .map((p) => {
        const id = String(p.id);
        const fullName = p.ten_du_an || id;
        return {
          id,
          name: truncateLabel(fullName, filteredProjects.length > 6 ? 12 : 16),
          fullName,
          congTac: congTacCountMap.get(id) ?? 0,
          congViec: congViecCountMap.get(id) ?? 0,
        };
      })
      .sort((a, b) => b.congTac + b.congViec - (a.congTac + a.congViec))
      .slice(0, 10);
  }, [filteredProjects, filteredCongTac, filteredCongViec]);

  // Left List: 5 priority / newest tasks
  const priorityTasks = useMemo(() => {
    const now = new Date();
    const todayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return [...filteredCongViec]
      .sort((a, b) => {
        const rankA = getTaskPriorityRank(a, todayStartMs);
        const rankB = getTaskPriorityRank(b, todayStartMs);
        if (rankA !== rankB) return rankA - rankB;

        if (rankA === 1) {
          const dA = parseDateTimestamp(a.deadline);
          const dB = parseDateTimestamp(b.deadline);
          if (dA !== dB) return dA - dB;
        }

        const nA = parseDateTimestamp(a.ngay);
        const nB = parseDateTimestamp(b.ngay);
        if (nA !== nB) return nB - nA;
        return String(b.id).localeCompare(String(a.id));
      })
      .slice(0, 5);
  }, [filteredCongViec]);

  // Right List: 5 newest ho_so + file_manager records merged
  const recentDocuments = useMemo<RecentDocumentRow[]>(() => {
    const merged: RecentDocumentRow[] = [];

    for (const hs of filteredHoSo) {
      const candidateUrl = hs.url_ho_so?.trim() || hs.file_pdf?.trim() || null;
      merged.push({
        key: `ho_so-${hs.id}`,
        kind: 'ho_so',
        title: hs.ten_ho_so || 'Hồ sơ chưa đặt tên',
        url: candidateUrl && isSafeHttpUrl(candidateUrl) ? candidateUrl : null,
        projectId: hs.du_an_id,
        dateRaw: hs.ngay_tai,
        timestamp: parseDateTimestamp(hs.ngay_tai),
        creatorRaw: hs.nguoi_tao,
      });
    }

    for (const fl of filteredFiles) {
      const candidateUrl = fl.duong_dan?.trim() || null;
      merged.push({
        key: `file-${fl.id}`,
        kind: 'file',
        title: fl.ten_file || 'File chưa đặt tên',
        url: candidateUrl && isSafeHttpUrl(candidateUrl) ? candidateUrl : null,
        projectId: fl.du_an_id,
        dateRaw: fl.ngay_tao,
        timestamp: parseDateTimestamp(fl.ngay_tao),
        creatorRaw: fl.nguoi_tao,
      });
    }

    return merged
      .sort((a, b) => {
        if (a.timestamp !== b.timestamp) return b.timestamp - a.timestamp;
        return b.key.localeCompare(a.key);
      })
      .slice(0, 5);
  }, [filteredHoSo, filteredFiles]);

  const selectedProjectName =
    selectedProjectId === 'ALL'
      ? 'Tất cả dự án'
      : projectNameMap.get(selectedProjectId) || 'Dự án đã chọn';

  return (
    <div className="space-y-6">
      {/* Page Title & Top Project Filter Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-white/20 bg-white/[0.06] p-4 shadow-lg shadow-slate-950/25 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <LayoutDashboard className="h-5 w-5 text-sky-300 shrink-0" aria-hidden="true" />
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Tổng quan
            </h1>
          </div>
          <p className="mt-1 text-sm text-sky-100/75">
            Phạm vi hiển thị:{' '}
            <span className="font-medium text-white/95">{selectedProjectName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <label htmlFor="dashboard-project-filter" className="sr-only">
            Lọc theo dự án
          </label>
          <select
            id="dashboard-project-filter"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            disabled={loading && authorizedProjects.length === 0}
            className="jade-glass-control min-h-[40px] flex-1 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-2 text-sm text-white transition-colors focus:border-sky-300/75 focus:outline-none focus:ring-2 focus:ring-sky-300/25 sm:w-64 sm:flex-none"
          >
            <option value="ALL">Tất cả dự án ({authorizedProjects.length})</option>
            {authorizedProjects.map((project) => (
              <option key={project.id} value={String(project.id)}>
                {project.ten_du_an || project.id}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadDashboardData(true)}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-2 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-300/35 bg-rose-400/15 p-4 text-rose-100 backdrop-blur-md sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-200" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboardData(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.16] whitespace-nowrap shrink-0"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {/* Row 1: 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* KPI 1: Tổng số dự án */}
        <div className="rounded-xl border border-white/20 bg-white/[0.06] p-5 shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-sky-100/75">
              Tổng số dự án
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-300/25 bg-sky-400/15 text-sky-200">
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse">
              <div className="h-8 w-16 rounded bg-white/15" />
              <div className="h-3.5 w-36 rounded bg-white/10" />
            </div>
          ) : (
            <>
              <p className="mt-2.5 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
                {kpiStats.totalProjects}
              </p>
              <p className="mt-2 text-xs text-sky-100/75">
                {selectedProjectId === 'ALL'
                  ? `${kpiStats.activeProjects} đang triển khai · ${kpiStats.completedProjects} hoàn thành`
                  : filteredProjects[0]?.trang_thai || 'Đang theo dõi dự án'}
              </p>
            </>
          )}
        </div>

        {/* KPI 2: Tổng công việc (completed / total) */}
        <div className="rounded-xl border border-white/20 bg-white/[0.06] p-5 shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-sky-100/75">
              Tổng công việc
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-300/25 bg-emerald-400/15 text-emerald-200">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse">
              <div className="h-8 w-24 rounded bg-white/15" />
              <div className="h-2 w-full rounded bg-white/10" />
            </div>
          ) : (
            <>
              <div className="mt-2.5 flex items-baseline gap-2">
                <p className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
                  {kpiStats.completedTasks}
                  <span className="text-lg font-medium text-sky-100/60">
                    {' '}
                    / {kpiStats.totalTasks}
                  </span>
                </p>
                <span className="font-mono text-xs font-semibold text-emerald-200 tabular-nums">
                  {kpiStats.completionPct}%
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${kpiStats.completionPct}%` }}
                />
              </div>
            </>
          )}
        </div>

        {/* KPI 3: Hồ sơ & File đã lưu */}
        <div className="rounded-xl border border-white/20 bg-white/[0.06] p-5 shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-sky-100/75">
              Hồ sơ & File đã lưu
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-300/25 bg-amber-400/15 text-amber-200">
              <Files className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse">
              <div className="h-8 w-16 rounded bg-white/15" />
              <div className="h-3.5 w-32 rounded bg-white/10" />
            </div>
          ) : (
            <>
              <p className="mt-2.5 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
                {kpiStats.totalDocuments}
              </p>
              <p className="mt-2 text-xs text-sky-100/75">
                {kpiStats.totalHoSo} hồ sơ · {kpiStats.totalFiles} file tài liệu
              </p>
            </>
          )}
        </div>

        {/* KPI 4: Công tác & Thiết bị */}
        <div className="rounded-xl border border-white/20 bg-white/[0.06] p-5 shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-sky-100/75">
              Công tác & Thiết bị
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-white/[0.1] text-white/90">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          {loading ? (
            <div className="mt-3 space-y-2 animate-pulse">
              <div className="h-8 w-16 rounded bg-white/15" />
              <div className="h-3.5 w-32 rounded bg-white/10" />
            </div>
          ) : (
            <>
              <p className="mt-2.5 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
                {kpiStats.totalCongTac}
              </p>
              <p className="mt-2 text-xs text-sky-100/75">
                Hạng mục công tác · {kpiStats.totalThietBi} thiết bị
              </p>
            </>
          )}
        </div>
      </div>

      {/* Row 2: Main Charts (2 columns desktop, 1 column mobile) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Donut Chart: Task Status Distribution */}
        <section className="flex flex-col rounded-xl border border-white/20 bg-white/[0.06] p-5 shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Phân bổ trạng thái công việc
              </h2>
              <p className="mt-0.5 text-xs text-sky-100/70">
                Tổng hợp trực tiếp từ bảng công việc
              </p>
            </div>
            <span className="rounded-md border border-white/20 bg-white/[0.08] px-2 py-0.5 font-mono text-xs font-medium text-white/90 tabular-nums">
              {kpiStats.totalTasks} việc
            </span>
          </div>

          {loading ? (
            <div className="flex h-[260px] items-center justify-center animate-pulse">
              <div className="h-44 w-44 rounded-full border-[18px] border-white/12" />
            </div>
          ) : taskStatusDonutData.length === 0 ? (
            <div className="flex h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-4 text-center">
              <ClipboardCheck className="h-8 w-8 text-sky-200/50" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-white/85">Chưa có dữ liệu công việc</p>
              <p className="mt-0.5 text-xs text-sky-100/65">
                Thêm công việc trong dự án để xem biểu đồ phân bổ.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center gap-4">
              <div className="relative h-[240px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={taskStatusDonutData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={64}
                      outerRadius={94}
                      paddingAngle={3}
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth={1}
                    >
                      {taskStatusDonutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<GlassChartTooltip isDonut />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-2xl font-bold text-white tabular-nums">
                    {kpiStats.totalTasks}
                  </span>
                  <span className="text-[11px] font-medium text-sky-100/70">Tổng việc</span>
                </div>
              </div>

              <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3">
                {taskStatusDonutData.map((slice) => {
                  const pct =
                    kpiStats.totalTasks > 0
                      ? Math.round((slice.value / kpiStats.totalTasks) * 100)
                      : 0;
                  return (
                    <div
                      key={slice.name}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-sky-100/85">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate">{slice.name}</span>
                      </span>
                      <span className="font-mono font-semibold text-white tabular-nums shrink-0">
                        {slice.value} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Bar Chart: Công tác / Công việc by Project */}
        <section className="flex flex-col rounded-xl border border-white/20 bg-white/[0.06] p-5 shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Công tác & Công việc theo dự án
              </h2>
              <p className="mt-0.5 text-xs text-sky-100/70">
                So sánh khối lượng theo từng dự án (tối đa 10 dự án đầu)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-sky-100/80 shrink-0">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
                Công tác
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                Công việc
              </span>
            </div>
          </div>

          {loading ? (
            <div className="flex h-[290px] items-end justify-around gap-3 px-6 pb-8 animate-pulse">
              {[52, 76, 40, 88, 60].map((h, i) => (
                <div
                  key={i}
                  className="w-full max-w-[44px] rounded-t bg-white/15"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          ) : projectBarData.length === 0 ? (
            <div className="flex h-[290px] flex-col items-center justify-center rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-4 text-center">
              <FolderKanban className="h-8 w-8 text-sky-200/50" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-white/85">Chưa có dự án để thống kê</p>
              <p className="mt-0.5 text-xs text-sky-100/65">
                Khi có dự án và dữ liệu công tác/công việc, biểu đồ sẽ hiển thị tại đây.
              </p>
            </div>
          ) : (
            <div className="h-[290px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={projectBarData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 20 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'rgba(224,242,254,0.8)', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.2)' }}
                    tickLine={false}
                    interval={0}
                    angle={projectBarData.length > 4 ? -20 : 0}
                    textAnchor={projectBarData.length > 4 ? 'end' : 'middle'}
                    height={projectBarData.length > 4 ? 48 : 28}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'rgba(224,242,254,0.75)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={<GlassChartTooltip />}
                    cursor={{ fill: 'rgba(255,255,255,0.06)' }}
                  />
                  <Bar
                    dataKey="congTac"
                    name="Công tác"
                    fill="#38bdf8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="congViec"
                    name="Công việc"
                    fill="#34d399"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Quick Tracking Lists (2 columns desktop, 1 column mobile) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left List: Top 5 priority / newest tasks */}
        <section className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 border-b border-white/12 bg-white/[0.04] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-white">
              Công việc cần ưu tiên / mới nhất
            </h2>
            <button
              type="button"
              onClick={onNavigateToProjects}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-200/85 transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              <span>Xem dự án</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <div className="divide-y divide-white/10 p-4 space-y-3 animate-pulse">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="pt-3 first:pt-0 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-white/15" />
                  <div className="h-3 w-1/2 rounded bg-white/10" />
                </div>
              ))}
            </div>
          ) : priorityTasks.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-sky-100/70">
              Không có công việc nào trong phạm vi lọc hiện tại.
            </div>
          ) : (
            <ul className="divide-y divide-white/10">
              {priorityTasks.map((task) => {
                const projectName = task.du_an_id
                  ? projectNameMap.get(String(task.du_an_id)) || task.du_an_id
                  : 'Chưa gắn dự án';
                return (
                  <li
                    key={task.id}
                    className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-white/[0.08] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate text-sm font-medium text-white" title={task.cong_viec}>
                        {task.cong_viec}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-100/70">
                        <span className="inline-flex min-w-0 items-center gap-1">
                          <FolderKanban className="h-3 w-3 shrink-0 text-sky-300/80" aria-hidden="true" />
                          <span className="truncate max-w-[200px]">{projectName}</span>
                        </span>
                        {task.deadline ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Calendar className="h-3 w-3 shrink-0 text-sky-200/70" aria-hidden="true" />
                            <span>Hạn: {formatDateVi(task.deadline)}</span>
                          </span>
                        ) : task.ngay ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Calendar className="h-3 w-3 shrink-0 text-sky-200/70" aria-hidden="true" />
                            <span>{formatDateVi(task.ngay)}</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge
                        status={task.trang_thai || 'Đang chờ'}
                        tone="dark"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right List: Top 5 newest ho_so + file_manager */}
        <section className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 border-b border-white/12 bg-white/[0.04] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-white">
              Hồ sơ & File mới cập nhật
            </h2>
            <span className="font-mono text-xs text-sky-100/70 tabular-nums">
              5 mục gần nhất
            </span>
          </div>

          {loading ? (
            <div className="divide-y divide-white/10 p-4 space-y-3 animate-pulse">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="pt-3 first:pt-0 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-white/15" />
                  <div className="h-3 w-1/2 rounded bg-white/10" />
                </div>
              ))}
            </div>
          ) : recentDocuments.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-sky-100/70">
              Chưa có hồ sơ hoặc file nào trong phạm vi lọc hiện tại.
            </div>
          ) : (
            <ul className="divide-y divide-white/10">
              {recentDocuments.map((doc) => {
                const creatorName = resolveCreatorDisplay(doc.creatorRaw, users, currentUser);
                const projectName = doc.projectId
                  ? projectNameMap.get(String(doc.projectId)) || doc.projectId
                  : null;
                return (
                  <li
                    key={doc.key}
                    className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-white/[0.08] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            doc.kind === 'ho_so'
                              ? 'border-sky-300/35 bg-sky-400/15 text-sky-100'
                              : 'border-amber-300/35 bg-amber-400/15 text-amber-100'
                          }`}
                        >
                          <FileText className="h-2.5 w-2.5" aria-hidden="true" />
                          {doc.kind === 'ho_so' ? 'Hồ sơ' : 'File'}
                        </span>
                        {doc.url ? (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-w-0 items-center gap-1 truncate text-sm font-medium text-white transition-colors hover:text-sky-200 hover:underline"
                            title={doc.title}
                          >
                            <span className="truncate">{doc.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="truncate text-sm font-medium text-white" title={doc.title}>
                            {doc.title}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-100/70">
                        <span className="inline-flex items-center gap-1">
                          <UserIcon className="h-3 w-3 shrink-0 text-sky-200/75" aria-hidden="true" />
                          <span>Người tạo: {creatorName}</span>
                        </span>
                        {projectName ? (
                          <span className="truncate max-w-[160px] text-sky-100/60">
                            · {projectName}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <span className="shrink-0 font-mono text-xs text-sky-100/65 tabular-nums">
                      {formatDateVi(doc.dateRaw)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
