import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  MapPin,
  RefreshCw,
  Search,
  User as UserIcon,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  createProject,
  deleteProject,
  fetchProjectPermissionsByUser,
  fetchProjects,
  fetchUsers,
  isMissingPermissionsTableError,
  updateProject,
} from '../services/supabaseApi';
import type { AuthUser, ProjectItem, ProjectPayload, ToastType } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { ProjectDetailView } from './ProjectDetailView';
import { ProjectModal } from './ProjectModal';
import { StatusBadge } from './StatusBadge';

interface ProjectsTabProps {
  currentUser: AuthUser;
  onNotify: (type: ToastType, title: string, description?: string) => void;
  canManageProjects?: boolean;
}

function formatDisplayDate(rawDate?: string): string {
  if (!rawDate) return '—';
  const match = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return rawDate;
}

const STATUS_GROUP_ORDER = ['Đang triển khai', 'Hoàn thành', 'Chưa triển khai'] as const;

interface StatusGroupStyle {
  dotClass: string;
  headerBgClass: string;
  titleClass: string;
  countClass: string;
}

const STATUS_GROUP_STYLES: Record<string, StatusGroupStyle> = {
  'Đang triển khai': {
    dotClass: 'bg-amber-400',
    headerBgClass: 'bg-amber-400/20 hover:bg-amber-400/28',
    titleClass: 'text-amber-100',
    countClass: 'border-amber-300/30 bg-amber-400/20 text-amber-100',
  },
  'Hoàn thành': {
    dotClass: 'bg-emerald-400',
    headerBgClass: 'bg-emerald-400/18 hover:bg-emerald-400/28',
    titleClass: 'text-emerald-100',
    countClass: 'border-emerald-300/30 bg-emerald-400/20 text-emerald-100',
  },
  'Chưa triển khai': {
    dotClass: 'bg-sky-300',
    headerBgClass: 'bg-white/[0.06] hover:bg-white/[0.10]',
    titleClass: 'text-white/90',
    countClass: 'border-white/20 bg-white/[0.10] text-white/90',
  },
};

const DEFAULT_GROUP_STYLE: StatusGroupStyle = {
  dotClass: 'bg-sky-200/55',
  headerBgClass: 'bg-white/[0.03] hover:bg-white/[0.08]',
  titleClass: 'text-white/90',
  countClass: 'border-white/20 bg-white/[0.08] text-sky-100/80',
};

function normalizeProjectStatusGroup(rawStatus?: string): string {
  const cleaned = (rawStatus ?? '').trim();
  const lower = cleaned.toLowerCase();
  if (lower === 'đang triển khai') return 'Đang triển khai';
  if (lower === 'hoàn thành') return 'Hoàn thành';
  if (lower === 'chưa triển khai') return 'Chưa triển khai';
  return cleaned || 'Khác';
}

export function ProjectsTab({ currentUser, onNotify, canManageProjects = false }: ProjectsTabProps) {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [allowedProjectIds, setAllowedProjectIds] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null);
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
        const [projectsResult, usersResult, permsResult] = await Promise.allSettled([
          fetchProjects(),
          fetchUsers(),
          canManageProjects
            ? Promise.resolve(null)
            : fetchProjectPermissionsByUser(currentUser.id),
        ]);

        if (projectsResult.status === 'rejected') {
          throw projectsResult.reason;
        }

        setProjects(Array.isArray(projectsResult.value) ? projectsResult.value : []);
        if (usersResult.status === 'fulfilled' && Array.isArray(usersResult.value)) {
          setUsers(usersResult.value);
        } else {
          setUsers([]);
        }

        if (canManageProjects) {
          setAllowedProjectIds(null);
        } else if (permsResult.status === 'fulfilled' && Array.isArray(permsResult.value)) {
          setAllowedProjectIds(
            permsResult.value
              .map((r) => r.du_an_id)
              .filter((id): id is string => typeof id === 'string' && id.length > 0)
          );
        } else if (
          permsResult.status === 'rejected' &&
          isMissingPermissionsTableError(permsResult.reason)
        ) {
          setAllowedProjectIds(null);
        } else {
          // Fail-closed for members if permission lookup fails unexpectedly (non-404).
          setAllowedProjectIds([]);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải danh sách dự án từ máy chủ.';
        setError(msg);
        onNotify('error', 'Lỗi tải dữ liệu dự án', msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify, canManageProjects, currentUser.id]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const usersById = useMemo(() => {
    const map = new Map<string, AuthUser>();
    users.forEach((u) => map.set(u.id, u));
    return map;
  }, [users]);

  const resolveAssigneeDisplay = useCallback(
    (value?: string) => {
      if (!value) return 'Chưa phân công';
      const matched = usersById.get(value);
      return matched ? matched.ho_va_ten : value;
    },
    [usersById]
  );

  const visibleProjects = useMemo(() => {
    if (canManageProjects || allowedProjectIds === null) return projects;
    const allowedSet = new Set(allowedProjectIds);
    return projects.filter((p) => allowedSet.has(p.id));
  }, [projects, canManageProjects, allowedProjectIds]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleProjects.filter((project) => {
      const groupKey = normalizeProjectStatusGroup(project.trang_thai);
      const matchesStatus = statusFilter === 'ALL' || groupKey === statusFilter;
      if (!matchesStatus) return false;

      if (!q) return true;
      const idMatch = project.id?.toLowerCase().includes(q);
      const nameMatch = project.ten_du_an?.toLowerCase().includes(q);
      const ownerMatch = resolveAssigneeDisplay(project.nguoi_phu_trach).toLowerCase().includes(q);
      const addressMatch =
        typeof project.dia_chi === 'string' && project.dia_chi.toLowerCase().includes(q);
      const infoMatch = (project.thong_tin ?? '').toLowerCase().includes(q);
      return Boolean(idMatch || nameMatch || ownerMatch || addressMatch || infoMatch);
    });
  }, [visibleProjects, searchQuery, statusFilter, resolveAssigneeDisplay]);

  const groupedProjects = useMemo(() => {
    const buckets = new Map<string, ProjectItem[]>();
    for (const status of STATUS_GROUP_ORDER) {
      buckets.set(status, []);
    }
    for (const project of filteredProjects) {
      const groupKey = normalizeProjectStatusGroup(project.trang_thai);
      const list = buckets.get(groupKey);
      if (list) {
        list.push(project);
      } else {
        buckets.set(groupKey, [project]);
      }
    }

    const result: Array<{ status: string; items: ProjectItem[] }> = [];
    for (const status of STATUS_GROUP_ORDER) {
      const items = buckets.get(status) ?? [];
      if (items.length > 0) {
        result.push({ status, items });
      }
      buckets.delete(status);
    }
    for (const [status, items] of buckets.entries()) {
      if (items.length > 0) {
        result.push({ status, items });
      }
    }
    return result;
  }, [filteredProjects]);

  const toggleGroup = useCallback((status: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [status]: !prev[status] }));
  }, []);

  const stats = useMemo(() => {
    let inProgress = 0;
    let completed = 0;
    let notStarted = 0;
    visibleProjects.forEach((p) => {
      const normalized = normalizeProjectStatusGroup(p.trang_thai);
      if (normalized === 'Đang triển khai') inProgress += 1;
      else if (normalized === 'Hoàn thành') completed += 1;
      else if (normalized === 'Chưa triển khai') notStarted += 1;
    });
    return {
      total: visibleProjects.length,
      inProgress,
      completed,
      notStarted,
    };
  }, [visibleProjects]);

  const handleOpenCreate = () => {
    if (!canManageProjects) return;
    setModalMode('create');
    setEditingProject(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (project: ProjectItem) => {
    if (!canManageProjects) return;
    setModalMode('edit');
    setEditingProject(project);
    setModalOpen(true);
  };

  const handleModalSubmit = async (payload: ProjectPayload, mode: 'create' | 'edit') => {
    if (!canManageProjects) return;
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createProject(payload);
        onNotify('success', 'Thêm dự án thành công', `Đã tạo dự án "${payload.ten_du_an}".`);
      } else if (editingProject) {
        await updateProject(editingProject.id, {
          ten_du_an: payload.ten_du_an,
          nguoi_phu_trach: payload.nguoi_phu_trach,
          trang_thai: payload.trang_thai,
          ngay_tao: payload.ngay_tao,
          dia_chi: payload.dia_chi,
          thong_tin: payload.thong_tin,
        });
        onNotify('success', 'Cập nhật dự án thành công', `Đã lưu thay đổi cho mã ${editingProject.id}.`);
      }
      setModalOpen(false);
      await loadData(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm dự án thất bại' : 'Cập nhật dự án thất bại',
        msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedProject = useMemo(() => {
    if (!selectedProjectId) return null;
    return visibleProjects.find((p) => p.id === selectedProjectId) ?? null;
  }, [visibleProjects, selectedProjectId]);

  const handleConfirmDelete = async () => {
    if (!canManageProjects || !deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProject(deleteTarget.id);
      onNotify(
        'success',
        'Xóa dự án thành công',
        `Đã xóa dự án "${deleteTarget.ten_du_an}" (${deleteTarget.id}).`
      );
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      if (selectedProjectId === deletedId) {
        setSelectedProjectId(null);
      }
      await loadData(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa dự án.';
      onNotify('error', 'Xóa dự án thất bại', msg);
    } finally {
      setDeleting(false);
    }
  };

  if (selectedProject) {
    return (
      <>
        <ProjectDetailView
          project={selectedProject}
          assigneeDisplay={resolveAssigneeDisplay(selectedProject.nguoi_phu_trach)}
          currentUser={currentUser}
          canManageProjects={canManageProjects}
          members={users}
          onBack={() => setSelectedProjectId(null)}
          onEditProject={handleOpenEdit}
          onDeleteProject={(project) => setDeleteTarget(project)}
          onNotify={onNotify}
        />

        <ProjectModal
          open={modalOpen}
          mode={modalMode}
          initialProject={editingProject}
          users={users}
          submitting={submitting}
          onClose={() => {
            if (!submitting) setModalOpen(false);
          }}
          onSubmit={handleModalSubmit}
        />

        <ConfirmModal
          open={Boolean(deleteTarget)}
          title="Xác nhận xóa dự án"
          description={
            deleteTarget
              ? `Bạn có chắc chắn muốn xóa dự án "${deleteTarget.ten_du_an}" (${deleteTarget.id})? Hành động này không thể hoàn tác.`
              : ''
          }
          confirmLabel="Xóa dự án"
          loading={deleting}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        />
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Primary Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Quản lý Dự án
          </h1>
          <p className="mt-1 text-sm text-sky-100/85">
            Theo dõi tiến độ, người phụ trách và cập nhật trạng thái triển khai các dự án.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={loading || refreshing}
            aria-label="Làm mới danh sách dự án"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-2 text-sm font-medium text-white/95 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          {canManageProjects ? (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm dự án</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Summary Strip (Admin only) */}
      {canManageProjects ? (
        <div className="grid grid-cols-2 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-sky-100/80">Tổng dự án</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
              {stats.total}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-sky-100/80">Đang triển khai</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-100">
              {stats.inProgress}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-sky-100/80">Hoàn thành</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-200">
              {stats.completed}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-sky-100/80">Chưa triển khai</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white/90">
              {stats.notStarted}
            </p>
          </div>
        </div>
      ) : null}

      {/* Main Content Container */}
      <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
        {/* Search & Filter Toolbar */}
        <div className="flex flex-col gap-3 border-b border-white/12 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-200/75"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã dự án, tên dự án, địa chỉ hoặc người phụ trách..."
              aria-label="Tìm kiếm dự án"
              className="jade-glass-control w-full min-h-[40px] rounded-lg border border-white/25 bg-white/[0.08] py-2 pl-10 pr-3.5 text-sm text-white placeholder:text-sky-100/50 transition-colors focus:border-sky-300/75 focus:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-sky-300/25"
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="project-status-filter" className="text-xs font-medium text-sky-100/80 whitespace-nowrap">
              Trạng thái:
            </label>
            <select
              id="project-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="jade-glass-control min-h-[40px] flex-1 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-2 text-sm text-white transition-colors focus:border-sky-300/75 focus:outline-none focus:ring-2 focus:ring-sky-300/25 sm:w-48 sm:flex-none"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="Đang triển khai">Đang triển khai</option>
              <option value="Hoàn thành">Hoàn thành</option>
              <option value="Chưa triển khai">Chưa triển khai</option>
            </select>
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="divide-y divide-white/10">
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex animate-pulse items-center justify-between gap-4 px-5 py-4"
              >
                <div className="h-4 w-20 rounded bg-white/15" />
                <div className="h-4 flex-1 max-w-xs rounded bg-white/15" />
                <div className="hidden h-4 w-32 rounded bg-white/15 sm:block" />
                <div className="h-6 w-28 rounded bg-white/15" />
                <div className="hidden h-4 w-24 rounded bg-white/15 md:block" />
                <div className="h-8 w-20 rounded bg-white/15" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-white">
              Không thể tải danh sách dự án
            </p>
            <p className="mt-1 max-w-md text-sm text-sky-100/85">{error}</p>
            <button
              type="button"
              onClick={() => void loadData(false)}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-semibold text-white">
              {visibleProjects.length === 0
                ? canManageProjects
                  ? 'Chưa có dự án nào trong hệ thống'
                  : 'Bạn chưa được cấp quyền xem dự án nào'
                : 'Không tìm thấy dự án phù hợp'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-sky-100/75">
              {visibleProjects.length === 0
                ? canManageProjects
                  ? 'Bắt đầu bằng cách tạo dự án đầu tiên để theo dõi tiến độ và phân công.'
                  : 'Vui lòng liên hệ quản trị viên để được cấp quyền truy cập dự án.'
                : 'Hãy thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.'}
            </p>
            {visibleProjects.length === 0 ? (
              canManageProjects ? (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0990c7]"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm dự án đầu tiên</span>
                </button>
              ) : null
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16]"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table (grouped by Trạng thái) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/12 bg-white/[0.04] text-xs font-semibold text-white/90">
                    <th className="px-5 py-3.5 whitespace-nowrap">Mã dự án</th>
                    <th className="px-5 py-3.5">Tên dự án</th>
                    <th className="px-5 py-3.5">Địa chỉ</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Người phụ trách</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Trạng thái</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Ngày tạo</th>
                    <th className="w-10 px-3 py-3.5" aria-hidden="true" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-sm">
                  {groupedProjects.map((group) => {
                    const style = STATUS_GROUP_STYLES[group.status] ?? DEFAULT_GROUP_STYLE;
                    const isCollapsed = Boolean(collapsedGroups[group.status]);

                    return (
                      <Fragment key={group.status}>
                        <tr>
                          <td colSpan={7} className="p-0">
                            <button
                              type="button"
                              onClick={() => toggleGroup(group.status)}
                              aria-expanded={!isCollapsed}
                              className={`flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70 ${style.headerBgClass}`}
                            >
                              <span className="flex items-center gap-2.5">
                                <span
                                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dotClass}`}
                                  aria-hidden="true"
                                />
                                <span className={`text-xs font-bold uppercase tracking-wide ${style.titleClass}`}>
                                  {group.status}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${style.countClass}`}
                                >
                                  {group.items.length}
                                </span>
                              </span>
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 transition-transform duration-150 ${style.titleClass} ${isCollapsed ? '-rotate-90' : ''}`}
                                aria-hidden="true"
                              />
                            </button>
                          </td>
                        </tr>

                        {!isCollapsed
                          ? group.items.map((project) => (
                              <tr
                                key={project.id}
                                onClick={() => setSelectedProjectId(project.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setSelectedProjectId(project.id);
                                  }
                                }}
                                tabIndex={0}
                                role="button"
                                aria-label={`Xem chi tiết dự án ${project.ten_du_an}`}
                                className="group cursor-pointer transition-colors hover:bg-white/[0.14] focus-visible:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70"
                              >
                                <td className="px-5 py-3.5 font-mono text-xs font-medium text-sky-100/80 tabular-nums whitespace-nowrap align-top">
                                  {project.id}
                                </td>
                                <td className="px-5 py-3.5 font-semibold text-white group-hover:text-white align-top">
                                  {project.ten_du_an}
                                </td>
                                <td className="px-5 py-3.5 max-w-xs text-sky-100/85 align-top">
                                  {typeof project.dia_chi === 'string' && project.dia_chi.trim() ? (
                                    <p
                                      className="flex items-start gap-1.5 text-xs leading-relaxed"
                                      title={project.dia_chi.trim()}
                                    >
                                      <MapPin
                                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-200/80"
                                        aria-hidden="true"
                                      />
                                      <span className="line-clamp-2">{project.dia_chi.trim()}</span>
                                    </p>
                                  ) : (
                                    <span className="text-xs text-sky-100/75">—</span>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-white/95 whitespace-nowrap align-top">
                                  {resolveAssigneeDisplay(project.nguoi_phu_trach)}
                                </td>
                                <td className="px-5 py-3.5 whitespace-nowrap align-top">
                                  <StatusBadge status={project.trang_thai} tone="dark" />
                                </td>
                                <td className="px-5 py-3.5 font-mono text-xs text-sky-100/80 tabular-nums whitespace-nowrap align-top">
                                  {formatDisplayDate(project.ngay_tao)}
                                </td>
                                <td className="px-3 py-3.5 text-right text-sky-200/75 group-hover:text-white align-top">
                                  <ChevronRight
                                    className="ml-auto h-4 w-4 transition-transform group-hover:translate-x-0.5"
                                    aria-hidden="true"
                                  />
                                </td>
                              </tr>
                            ))
                          : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (grouped by Trạng thái) */}
            <div className="divide-y divide-white/12 md:hidden">
              {groupedProjects.map((group) => {
                const style = STATUS_GROUP_STYLES[group.status] ?? DEFAULT_GROUP_STYLE;
                const isCollapsed = Boolean(collapsedGroups[group.status]);

                return (
                  <div key={group.status}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.status)}
                      aria-expanded={!isCollapsed}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70 ${style.headerBgClass}`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dotClass}`}
                          aria-hidden="true"
                        />
                        <span className={`text-xs font-bold uppercase tracking-wide ${style.titleClass}`}>
                          {group.status}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${style.countClass}`}
                        >
                          {group.items.length}
                        </span>
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${style.titleClass} ${isCollapsed ? '-rotate-90' : ''}`}
                        aria-hidden="true"
                      />
                    </button>

                    {!isCollapsed ? (
                      <div className="divide-y divide-white/10 border-t border-white/10">
                        {group.items.map((project) => (
                          <button
                            key={project.id}
                            type="button"
                            onClick={() => setSelectedProjectId(project.id)}
                            className="flex w-full cursor-pointer items-start justify-between gap-3 p-4 text-left transition-colors hover:bg-white/[0.14] active:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70"
                          >
                            <div className="min-w-0 flex-1 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-mono text-xs font-medium text-sky-100/75 tabular-nums">
                                    {project.id}
                                  </p>
                                  <h3 className="mt-0.5 text-sm font-semibold text-white">
                                    {project.ten_du_an}
                                  </h3>
                                </div>
                                <StatusBadge status={project.trang_thai} tone="dark" />
                              </div>

                              {typeof project.dia_chi === 'string' && project.dia_chi.trim() ? (
                                <p className="flex items-start gap-1.5 text-xs leading-relaxed text-sky-100/85">
                                  <MapPin
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-200/80"
                                    aria-hidden="true"
                                  />
                                  <span className="line-clamp-2">{project.dia_chi.trim()}</span>
                                </p>
                              ) : null}

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-sky-100/85">
                                <span className="inline-flex items-center gap-1.5">
                                  <UserIcon className="h-3.5 w-3.5 text-sky-200/80" aria-hidden="true" />
                                  <span>{resolveAssigneeDisplay(project.nguoi_phu_trach)}</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                                  <Calendar className="h-3.5 w-3.5 text-sky-200/80" aria-hidden="true" />
                                  <span>{formatDisplayDate(project.ngay_tao)}</span>
                                </span>
                              </div>
                            </div>
                            <ChevronRight className="mt-5 h-4 w-4 shrink-0 text-sky-200/75" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <ProjectModal
        open={modalOpen}
        mode={modalMode}
        initialProject={editingProject}
        users={users}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa dự án"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa dự án "${deleteTarget.ten_du_an}" (${deleteTarget.id})? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa dự án"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
