import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderKanban,
  Layers,
  LayoutList,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createHoSo,
  deleteHoSo,
  fetchHoSo,
  fetchProjects,
  updateHoSo,
} from '../services/supabaseApi';
import type { HoSoItem, HoSoPayload, ProjectItem, ToastType } from '../types';
import { isSafeHttpUrl } from '../utils/drive';
import { ConfirmModal } from './ConfirmModal';
import { HoSoModal } from './HoSoModal';
import { StatusBadge } from './StatusBadge';

interface HoSoTabProps {
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

const KNOWN_COLUMNS = new Set(['id', 'du_an_id', 'ten_ho_so', 'url_ho_so', 'file_pdf', 'ngay_tai']);

function getLocalIsoDate(raw?: string | null): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDisplayDateTime(raw?: string | null): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

function formatExtraValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function HoSoTab({ onNotify }: HoSoTabProps) {
  const [hoSoList, setHoSoList] = useState<HoSoItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [viewMode, setViewMode] = useState<'grouped' | 'list'>('grouped');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingHoSo, setEditingHoSo] = useState<HoSoItem | null>(null);
  const [createFixedProjectId, setCreateFixedProjectId] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<HoSoItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(
    async (isBackgroundRefresh = false) => {
      if (isBackgroundRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [docs, projectList] = await Promise.all([fetchHoSo(), fetchProjects()]);
        setHoSoList(Array.isArray(docs) ? docs : []);
        setProjects(Array.isArray(projectList) ? projectList : []);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải danh sách hồ sơ từ máy chủ.';
        setError(msg);
        onNotify('error', 'Lỗi tải dữ liệu hồ sơ', msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const projectsById = useMemo(() => {
    const map = new Map<string, ProjectItem>();
    projects.forEach((p) => map.set(p.id, p));
    return map;
  }, [projects]);

  const resolveProjectLabel = useCallback(
    (duAnId?: string | null) => {
      if (!duAnId) return 'Chưa gắn dự án';
      const found = projectsById.get(duAnId);
      return found ? `${found.ten_du_an}` : duAnId;
    },
    [projectsById]
  );

  const extraColumns = useMemo(() => {
    const extras: string[] = [];
    for (const row of hoSoList) {
      for (const key of Object.keys(row)) {
        if (!KNOWN_COLUMNS.has(key) && !extras.includes(key)) {
          extras.push(key);
        }
      }
    }
    return extras;
  }, [hoSoList]);

  const filteredHoSo = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hoSoList.filter((item) => {
      if (projectFilter === 'UNASSIGNED' && item.du_an_id) return false;
      if (
        projectFilter !== 'ALL' &&
        projectFilter !== 'UNASSIGNED' &&
        item.du_an_id !== projectFilter
      ) {
        return false;
      }

      if (dateFilter) {
        const isoDate = getLocalIsoDate(item.ngay_tai);
        if (isoDate !== dateFilter) return false;
      }

      if (!q) return true;
      const idMatch = (item.id ?? '').toLowerCase().includes(q);
      const nameMatch = (item.ten_ho_so ?? '').toLowerCase().includes(q);
      const urlMatch = (item.url_ho_so ?? '').toLowerCase().includes(q);
      const pdfMatch = (item.file_pdf ?? '').toLowerCase().includes(q);
      const projIdMatch = (item.du_an_id ?? '').toLowerCase().includes(q);
      const projNameMatch = resolveProjectLabel(item.du_an_id).toLowerCase().includes(q);
      const dateMatch = formatDisplayDateTime(item.ngay_tai).toLowerCase().includes(q);
      const extraMatch = extraColumns.some((col) =>
        formatExtraValue(item[col]).toLowerCase().includes(q)
      );

      return Boolean(
        idMatch ||
          nameMatch ||
          urlMatch ||
          pdfMatch ||
          projIdMatch ||
          projNameMatch ||
          dateMatch ||
          extraMatch
      );
    });
  }, [hoSoList, searchQuery, projectFilter, dateFilter, resolveProjectLabel, extraColumns]);

  const stats = useMemo(() => {
    let linkedCount = 0;
    let webCount = 0;
    hoSoList.forEach((item) => {
      if (item.du_an_id) linkedCount += 1;
      if (isSafeHttpUrl(item.url_ho_so)) webCount += 1;
    });
    return {
      total: hoSoList.length,
      linked: linkedCount,
      web: webCount,
    };
  }, [hoSoList]);

  const groupedHoSo = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        projectId: string | null;
        label: string;
        project?: ProjectItem;
        items: HoSoItem[];
      }
    >();

    for (const item of filteredHoSo) {
      const key = item.du_an_id ? item.du_an_id : '__UNASSIGNED__';
      let group = map.get(key);
      if (!group) {
        const proj = item.du_an_id ? projectsById.get(item.du_an_id) : undefined;
        group = {
          key,
          projectId: item.du_an_id ?? null,
          label: item.du_an_id ? proj?.ten_du_an || item.du_an_id : 'Chưa gắn dự án',
          project: proj,
          items: [],
        };
        map.set(key, group);
      }
      group.items.push(item);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.projectId === null && b.projectId !== null) return 1;
      if (a.projectId !== null && b.projectId === null) return -1;
      return a.label.localeCompare(b.label, 'vi');
    });
  }, [filteredHoSo, projectsById]);

  const allGroupsCollapsed =
    groupedHoSo.length > 0 && groupedHoSo.every((g) => Boolean(collapsedGroups[g.key]));

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleAllGroups = () => {
    if (allGroupsCollapsed) {
      setCollapsedGroups({});
    } else {
      const next: Record<string, boolean> = {};
      groupedHoSo.forEach((g) => {
        next[g.key] = true;
      });
      setCollapsedGroups(next);
    }
  };

  const handleCopyUrl = async (item: HoSoItem) => {
    const text = item.url_ho_so ?? '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      onNotify('success', 'Đã sao chép đường dẫn', item.ten_ho_so);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      onNotify('error', 'Không thể sao chép', 'Trình duyệt không cho phép truy cập bộ nhớ tạm.');
    }
  };

  const handleOpenCreate = (fixedProjectId?: string) => {
    setModalMode('create');
    setEditingHoSo(null);
    setCreateFixedProjectId(fixedProjectId);
    setModalOpen(true);
  };

  const handleOpenEdit = (item: HoSoItem) => {
    setModalMode('edit');
    setEditingHoSo(item);
    setCreateFixedProjectId(undefined);
    setModalOpen(true);
  };

  const handleModalSubmit = async (payload: HoSoPayload, mode: 'create' | 'edit') => {
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createHoSo(payload);
        onNotify('success', 'Thêm hồ sơ thành công', `Đã tạo hồ sơ "${payload.ten_ho_so}".`);
      } else if (editingHoSo) {
        await updateHoSo(editingHoSo.id, {
          du_an_id: payload.du_an_id,
          ten_ho_so: payload.ten_ho_so,
          url_ho_so: payload.url_ho_so,
          file_pdf: payload.file_pdf,
          ngay_tai: payload.ngay_tai,
        });
        onNotify(
          'success',
          'Cập nhật hồ sơ thành công',
          `Đã lưu thay đổi cho mã ${editingHoSo.id}.`
        );
      }
      setModalOpen(false);
      setCreateFixedProjectId(undefined);
      await loadData(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm hồ sơ thất bại' : 'Cập nhật hồ sơ thất bại',
        msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHoSo(deleteTarget.id);
      onNotify(
        'success',
        'Xóa hồ sơ thành công',
        `Đã xóa hồ sơ "${deleteTarget.ten_ho_so}" (${deleteTarget.id}).`
      );
      setDeleteTarget(null);
      await loadData(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa hồ sơ.';
      onNotify('error', 'Xóa hồ sơ thất bại', msg);
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilter = Boolean(searchQuery.trim() || projectFilter !== 'ALL' || dateFilter);

  return (
    <div className="space-y-6">
      {/* Page Title & Primary Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Quản lý Hồ sơ
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Lưu trữ và tra cứu hồ sơ dự án, tài liệu đính kèm và đường dẫn truy cập nhanh.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={loading || refreshing}
            aria-label="Làm mới danh sách hồ sơ"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin text-blue-700' : 'text-slate-500'}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenCreate()}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>Thêm hồ sơ</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 divide-x divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="px-4 py-3.5 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Tổng hồ sơ</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {stats.total}
          </p>
        </div>
        <div className="px-4 py-3.5 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Đã gắn dự án</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-blue-700">
            {stats.linked}
          </p>
        </div>
        <div className="px-4 py-3.5 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Liên kết web</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {stats.web}
          </p>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Search & Filter Toolbar */}
        <div className="space-y-3 border-b border-slate-200 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo mã, tên hồ sơ, dự án hoặc đường dẫn..."
                aria-label="Tìm kiếm hồ sơ"
                className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50/60 py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="hoso-project-filter"
                  className="text-xs font-medium text-slate-500 whitespace-nowrap"
                >
                  Dự án:
                </label>
                <select
                  id="hoso-project-filter"
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="min-h-[40px] max-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                >
                  <option value="ALL">Tất cả dự án</option>
                  <option value="UNASSIGNED">Chưa gắn dự án</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.ten_du_an} ({p.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="hoso-date-filter" className="sr-only">
                  Lọc theo ngày tải lên
                </label>
                <input
                  id="hoso-date-filter"
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label="Lọc theo ngày tải lên"
                  className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-700 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
                {dateFilter ? (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Bỏ lọc ngày
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="group"
              aria-label="Chế độ hiển thị hồ sơ"
            >
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                aria-pressed={viewMode === 'grouped'}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'grouped'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Theo dự án</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'list'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Danh sách</span>
              </button>
            </div>

            {viewMode === 'grouped' && groupedHoSo.length > 1 ? (
              <button
                type="button"
                onClick={handleToggleAllGroups}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap"
              >
                {allGroupsCollapsed ? 'Mở tất cả nhóm' : 'Thu gọn tất cả'}
              </button>
            ) : null}
          </div>
        </div>

        {/* Loading / Error / Empty / Data */}
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex animate-pulse items-center justify-between gap-4 px-5 py-4"
              >
                <div className="h-4 w-20 rounded bg-slate-200" />
                <div className="h-4 w-48 rounded bg-slate-200" />
                <div className="hidden h-4 w-36 rounded bg-slate-200 sm:block" />
                <div className="h-4 flex-1 max-w-xs rounded bg-slate-200" />
                <div className="h-8 w-24 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900">
              Không thể tải danh sách hồ sơ
            </p>
            <p className="mt-1 max-w-md text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => void loadData(false)}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : filteredHoSo.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {hoSoList.length === 0
                ? 'Chưa có hồ sơ nào trong hệ thống'
                : 'Không tìm thấy hồ sơ phù hợp'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {hoSoList.length === 0
                ? 'Thêm hồ sơ đầu tiên để liên kết tài liệu với từng dự án.'
                : 'Hãy thử thay đổi từ khóa tìm kiếm hoặc bộ lọc dự án/ngày.'}
            </p>
            {hoSoList.length === 0 ? (
              <button
                type="button"
                onClick={() => handleOpenCreate()}
                className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>Thêm hồ sơ đầu tiên</span>
              </button>
            ) : hasActiveFilter ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setProjectFilter('ALL');
                  setDateFilter('');
                }}
                className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Xóa bộ lọc
              </button>
            ) : null}
          </div>
        ) : viewMode === 'grouped' ? (
          <div className="space-y-4 bg-slate-50/50 p-4">
            {groupedHoSo.map((group) => {
              const isCollapsed = Boolean(collapsedGroups[group.key]);
              return (
                <section
                  key={group.key}
                  aria-label={`Nhóm hồ sơ ${group.label}`}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {/* Group Header */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                      isCollapsed ? '' : 'border-b border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      aria-expanded={!isCollapsed}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-colors hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
                    >
                      {isCollapsed ? (
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronDown
                          className="h-4 w-4 shrink-0 text-slate-500"
                          aria-hidden="true"
                        />
                      )}
                      <FolderKanban
                        className={`h-4 w-4 shrink-0 ${
                          group.projectId ? 'text-blue-700' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {group.label}
                        </span>
                        {group.projectId ? (
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {group.projectId}
                          </span>
                        ) : null}
                        {group.project?.trang_thai ? (
                          <span className="hidden sm:inline-flex">
                            <StatusBadge status={group.project.trang_thai} />
                          </span>
                        ) : null}
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                        {group.items.length} hồ sơ
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenCreate(group.projectId ?? undefined)}
                        aria-label={`Thêm hồ sơ vào ${group.label}`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70 whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Thêm</span>
                      </button>
                    </div>
                  </div>

                  {/* Group Items */}
                  {!isCollapsed ? (
                    <>
                      {/* Desktop Table inside Group */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                              <th className="px-5 py-2.5 whitespace-nowrap">Mã hồ sơ</th>
                              <th className="px-5 py-2.5">Tên hồ sơ</th>
                              <th className="px-5 py-2.5">Đường dẫn</th>
                              <th className="px-5 py-2.5 whitespace-nowrap">File PDF</th>
                              <th className="px-5 py-2.5 whitespace-nowrap">Ngày tải</th>
                              {extraColumns.map((col) => (
                                <th key={col} className="px-5 py-2.5 whitespace-nowrap">
                                  {col}
                                </th>
                              ))}
                              <th className="px-5 py-2.5 text-right whitespace-nowrap">
                                Hành động
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-sm">
                            {group.items.map((item) => {
                              const isWeb = isSafeHttpUrl(item.url_ho_so);
                              const isCopied = copiedId === item.id;
                              return (
                                <tr
                                  key={item.id}
                                  className="transition-colors hover:bg-slate-50/75"
                                >
                                  <td className="px-5 py-3 font-mono text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap align-top">
                                    {item.id}
                                  </td>
                                  <td className="px-5 py-3 font-medium text-slate-900 align-top">
                                    <div className="flex items-start gap-2">
                                      <FileText
                                        className="mt-0.5 h-4 w-4 shrink-0 text-blue-600"
                                        aria-hidden="true"
                                      />
                                      <span className="break-words">{item.ten_ho_so || '—'}</span>
                                    </div>
                                  </td>
                                  <td className="px-5 py-3 align-top">
                                    <div className="flex max-w-xs items-center gap-2">
                                      {isWeb ? (
                                        <a
                                          href={item.url_ho_so.trim()}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="truncate font-mono text-xs text-blue-700 hover:underline"
                                          title={item.url_ho_so}
                                        >
                                          {item.url_ho_so}
                                        </a>
                                      ) : (
                                        <span
                                          className="truncate font-mono text-xs text-slate-700"
                                          title={item.url_ho_so}
                                        >
                                          {item.url_ho_so || '—'}
                                        </span>
                                      )}
                                      {item.url_ho_so ? (
                                        <button
                                          type="button"
                                          onClick={() => void handleCopyUrl(item)}
                                          aria-label={`Sao chép đường dẫn của ${item.ten_ho_so}`}
                                          title="Sao chép đường dẫn"
                                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                                        >
                                          {isCopied ? (
                                            <Check
                                              className="h-3.5 w-3.5 text-emerald-600"
                                              aria-hidden="true"
                                            />
                                          ) : (
                                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                          )}
                                        </button>
                                      ) : null}
                                    </div>
                                  </td>
                                  <td className="px-5 py-3 align-top">
                                    {item.file_pdf ? (
                                      isSafeHttpUrl(item.file_pdf) ? (
                                        <a
                                          href={item.file_pdf.trim()}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title={item.file_pdf}
                                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50/70 px-2 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/70 whitespace-nowrap"
                                        >
                                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>Mở PDF</span>
                                        </a>
                                      ) : (
                                        <span
                                          className="block max-w-[180px] truncate font-mono text-xs text-slate-700"
                                          title={item.file_pdf}
                                        >
                                          {item.file_pdf}
                                        </span>
                                      )
                                    ) : (
                                      <span className="text-xs text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap align-top">
                                    {formatDisplayDateTime(item.ngay_tai)}
                                  </td>
                                  {extraColumns.map((col) => (
                                    <td
                                      key={col}
                                      className="px-5 py-3 text-slate-600 align-top"
                                    >
                                      {formatExtraValue(item[col])}
                                    </td>
                                  ))}
                                  <td className="px-5 py-3 text-right whitespace-nowrap align-top">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                      {isWeb ? (
                                        <a
                                          href={item.url_ho_so.trim()}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          aria-label={`Mở hồ sơ ${item.ten_ho_so}`}
                                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70 whitespace-nowrap"
                                        >
                                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                          <span>Mở</span>
                                        </a>
                                      ) : null}
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEdit(item)}
                                        aria-label={`Sửa hồ sơ ${item.ten_ho_so}`}
                                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-700 whitespace-nowrap"
                                      >
                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Sửa</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeleteTarget(item)}
                                        aria-label={`Xóa hồ sơ ${item.ten_ho_so}`}
                                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition-colors hover:border-rose-200 hover:bg-rose-50 whitespace-nowrap"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Xóa</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile List inside Group */}
                      <div className="divide-y divide-slate-100 md:hidden">
                        {group.items.map((item) => {
                          const isWeb = isSafeHttpUrl(item.url_ho_so);
                          const isCopied = copiedId === item.id;
                          return (
                            <div key={item.id} className="space-y-2.5 p-4">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono tabular-nums">
                                <span className="font-medium">{item.id}</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatDisplayDateTime(item.ngay_tai)}</span>
                              </div>
                              <h3 className="break-words text-sm font-semibold text-slate-900">
                                {item.ten_ho_so || '—'}
                              </h3>
                              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                                <span
                                  className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700"
                                  title={item.url_ho_so}
                                >
                                  {item.url_ho_so || '—'}
                                </span>
                                {item.url_ho_so ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyUrl(item)}
                                    aria-label={`Sao chép đường dẫn của ${item.ten_ho_so}`}
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-800"
                                  >
                                    {isCopied ? (
                                      <Check
                                        className="h-3.5 w-3.5 text-emerald-600"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                ) : null}
                              </div>
                              {item.file_pdf ? (
                                <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200/80 bg-rose-50/50 px-3 py-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 shrink-0">
                                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>PDF:</span>
                                  </span>
                                  {isSafeHttpUrl(item.file_pdf) ? (
                                    <a
                                      href={item.file_pdf.trim()}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-w-0 flex-1 truncate text-right font-mono text-xs text-rose-700 hover:underline"
                                      title={item.file_pdf}
                                    >
                                      Mở file PDF
                                    </a>
                                  ) : (
                                    <span
                                      className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700"
                                      title={item.file_pdf}
                                    >
                                      {item.file_pdf}
                                    </span>
                                  )}
                                </div>
                              ) : null}
                              <div className="flex items-center gap-2 pt-0.5">
                                {isWeb ? (
                                  <a
                                    href={item.url_ho_so.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-medium text-blue-700"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Mở</span>
                                  </a>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(item)}
                                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Sửa</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-1.5 text-xs font-medium text-rose-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Xóa</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                </section>
              );
            })}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3.5 whitespace-nowrap">Mã hồ sơ</th>
                    <th className="px-5 py-3.5">Tên hồ sơ</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Dự án</th>
                    <th className="px-5 py-3.5">Đường dẫn</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">File PDF</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Ngày tải</th>
                    {extraColumns.map((col) => (
                      <th key={col} className="px-5 py-3.5 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredHoSo.map((item) => {
                    const isWeb = isSafeHttpUrl(item.url_ho_so);
                    const isCopied = copiedId === item.id;
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-slate-50/75">
                        <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap align-top">
                          {item.id}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-900 align-top">
                          <div className="flex items-start gap-2">
                            <FileText
                              className="mt-0.5 h-4 w-4 shrink-0 text-blue-600"
                              aria-hidden="true"
                            />
                            <span className="break-words">{item.ten_ho_so || '—'}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 align-top">
                          {item.du_an_id ? (
                            <div>
                              <p className="font-medium text-slate-800">
                                {resolveProjectLabel(item.du_an_id)}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {item.du_an_id}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Chưa gắn</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 align-top">
                          <div className="flex max-w-xs items-center gap-2">
                            {isWeb ? (
                              <a
                                href={item.url_ho_so.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="truncate font-mono text-xs text-blue-700 hover:underline"
                                title={item.url_ho_so}
                              >
                                {item.url_ho_so}
                              </a>
                            ) : (
                              <span
                                className="truncate font-mono text-xs text-slate-700"
                                title={item.url_ho_so}
                              >
                                {item.url_ho_so || '—'}
                              </span>
                            )}
                            {item.url_ho_so ? (
                              <button
                                type="button"
                                onClick={() => void handleCopyUrl(item)}
                                aria-label={`Sao chép đường dẫn của ${item.ten_ho_so}`}
                                title="Sao chép đường dẫn"
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                              >
                                {isCopied ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 align-top">
                          {item.file_pdf ? (
                            isSafeHttpUrl(item.file_pdf) ? (
                              <a
                                href={item.file_pdf.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={item.file_pdf}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50/70 px-2 py-1 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/70 whitespace-nowrap"
                              >
                                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Mở PDF</span>
                              </a>
                            ) : (
                              <span
                                className="block max-w-[180px] truncate font-mono text-xs text-slate-700"
                                title={item.file_pdf}
                              >
                                {item.file_pdf}
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap align-top">
                          {formatDisplayDateTime(item.ngay_tai)}
                        </td>
                        {extraColumns.map((col) => (
                          <td key={col} className="px-5 py-3.5 text-slate-600 align-top">
                            {formatExtraValue(item[col])}
                          </td>
                        ))}
                        <td className="px-5 py-3.5 text-right whitespace-nowrap align-top">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isWeb ? (
                              <a
                                href={item.url_ho_so.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Mở hồ sơ ${item.ten_ho_so}`}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70 whitespace-nowrap"
                              >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Mở</span>
                              </a>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              aria-label={`Sửa hồ sơ ${item.ten_ho_so}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-700 whitespace-nowrap"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label={`Xóa hồ sơ ${item.ten_ho_so}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:border-rose-200 hover:bg-rose-50 whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-200 md:hidden">
              {filteredHoSo.map((item) => {
                const isWeb = isSafeHttpUrl(item.url_ho_so);
                const isCopied = copiedId === item.id;
                return (
                  <div key={item.id} className="space-y-3 p-4">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                        {item.id}
                      </p>
                      <h3 className="mt-0.5 break-words text-sm font-semibold text-slate-900">
                        {item.ten_ho_so || '—'}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <FolderKanban className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>{resolveProjectLabel(item.du_an_id)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>{formatDisplayDateTime(item.ngay_tai)}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <span
                        className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700"
                        title={item.url_ho_so}
                      >
                        {item.url_ho_so || '—'}
                      </span>
                      {item.url_ho_so ? (
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(item)}
                          aria-label={`Sao chép đường dẫn của ${item.ten_ho_so}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-800"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      ) : null}
                    </div>

                    {item.file_pdf ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200/80 bg-rose-50/50 px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 shrink-0">
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>PDF:</span>
                        </span>
                        {isSafeHttpUrl(item.file_pdf) ? (
                          <a
                            href={item.file_pdf.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 flex-1 truncate text-right font-mono text-xs text-rose-700 hover:underline"
                            title={item.file_pdf}
                          >
                            Mở file PDF
                          </a>
                        ) : (
                          <span
                            className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700"
                            title={item.file_pdf}
                          >
                            {item.file_pdf}
                          </span>
                        )}
                      </div>
                    ) : null}

                    <div className="flex items-center gap-2 pt-1">
                      {isWeb ? (
                        <a
                          href={item.url_ho_so.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100/70"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mở</span>
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <HoSoModal
        open={modalOpen}
        mode={modalMode}
        initialHoSo={editingHoSo}
        projects={projects}
        fixedProjectId={createFixedProjectId}
        submitting={submitting}
        onClose={() => {
          if (!submitting) {
            setModalOpen(false);
            setCreateFixedProjectId(undefined);
          }
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa hồ sơ"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa hồ sơ "${deleteTarget.ten_ho_so}" (${deleteTarget.id})? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa hồ sơ"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
