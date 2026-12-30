import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  RefreshCw,
  Search,
  User as UserIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createCongViec,
  deleteCongViec,
  fetchCongViecByProject,
  fetchUsers,
  updateCongViec,
  updateCongViecStatus,
} from '../services/supabaseApi';
import type { AuthUser, CongViecItem, CongViecPayload, ScheduleStatus, ToastType } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { CongViecDetailView } from './CongViecDetailView';
import { CongViecModal } from './CongViecModal';

interface CongViecTabPanelProps {
  projectId: string;
  isAdmin?: boolean;
  onNotify: (type: ToastType, title: string, description?: string) => void;
  onCountChange?: (count: number) => void;
  createTrigger?: number;
  refreshTrigger?: number;
}

type TreeGroupKey = 'UPCOMING' | 'TODAY' | 'PAST' | 'OTHER';

interface TreeGroup {
  key: TreeGroupKey;
  label: string;
  folderColorClass: string;
  countColorClass: string;
  items: CongViecItem[];
}

const KNOWN_COLUMNS = new Set([
  'id',
  'du_an_id',
  'ngay',
  'cong_viec',
  'deadline',
  'nguoi_dam_nhan',
  'trang_thai',
  'ghi_chu',
]);

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function extractIsoDate(rawDate?: string | null): string {
  if (!rawDate) return '';
  const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function formatDisplayDate(rawDate?: string | null): string {
  const iso = extractIsoDate(rawDate);
  if (!iso) return rawDate || '—';
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

function formatExtraValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function getStatusDotMeta(status: string): { dotClass: string; textClass: string; label: string } {
  if (status === 'Hoàn thành') {
    return {
      dotClass: 'bg-emerald-400',
      textClass: 'text-emerald-200',
      label: 'Hoàn thành',
    };
  }
  if (status === 'Quá hạn/Hủy') {
    return {
      dotClass: 'bg-rose-400',
      textClass: 'text-rose-200',
      label: 'Quá hạn/Hủy',
    };
  }
  return {
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-100',
    label: status || 'Đang chờ',
  };
}

export function CongViecTabPanel({
  projectId,
  isAdmin = false,
  onNotify,
  onCountChange,
  createTrigger = 0,
  refreshTrigger = 0,
}: CongViecTabPanelProps) {
  const [items, setItems] = useState<CongViecItem[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'Đang chờ' | 'Hoàn thành' | 'Quá hạn/Hủy'
  >('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingItem, setEditingItem] = useState<CongViecItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CongViecItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const lastCreateTriggerRef = useRef(createTrigger);
  const lastRefreshTriggerRef = useRef(refreshTrigger);
  const todayIso = useMemo(() => getTodayIso(), []);

  const loadItems = useCallback(
    async (isBackgroundRefresh = false) => {
      if (!isBackgroundRefresh) {
        setLoading(true);
      }
      setError(null);

      try {
        const list = await fetchCongViecByProject(projectId);
        const safeList = Array.isArray(list) ? list : [];
        setItems(safeList);
        onCountChange?.(safeList.length);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải danh sách công việc từ máy chủ.';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [projectId, onCountChange]
  );

  useEffect(() => {
    void loadItems(false);
    fetchUsers()
      .then((list) => setUsers(Array.isArray(list) ? list : []))
      .catch(() => setUsers([]));
  }, [loadItems]);

  useEffect(() => {
    if (createTrigger !== lastCreateTriggerRef.current) {
      lastCreateTriggerRef.current = createTrigger;
      setModalMode('create');
      setEditingItem(null);
      setModalOpen(true);
    }
  }, [createTrigger]);

  useEffect(() => {
    if (refreshTrigger !== lastRefreshTriggerRef.current) {
      lastRefreshTriggerRef.current = refreshTrigger;
      void loadItems(true);
    }
  }, [refreshTrigger, loadItems]);

  const extraColumns = useMemo(() => {
    const extras: string[] = [];
    for (const row of items) {
      for (const key of Object.keys(row)) {
        if (!KNOWN_COLUMNS.has(key) && !extras.includes(key)) {
          extras.push(key);
        }
      }
    }
    return extras;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = items.filter((item) => {
      const isoDate = extractIsoDate(item.ngay);
      const normalizedStatus = item.trang_thai || 'Đang chờ';

      if (dateFilter && isoDate !== dateFilter) return false;
      if (statusFilter !== 'ALL' && normalizedStatus !== statusFilter) return false;

      if (!q) return true;
      const idMatch = String(item.id).toLowerCase().includes(q);
      const taskMatch = (item.cong_viec ?? '').toLowerCase().includes(q);
      const assigneeMatch = (item.nguoi_dam_nhan ?? '').toLowerCase().includes(q);
      const noteMatch = (item.ghi_chu ?? '').toLowerCase().includes(q);
      const statusMatch = normalizedStatus.toLowerCase().includes(q);
      const dateMatch = formatDisplayDate(item.ngay).toLowerCase().includes(q);
      const deadlineMatch = formatDisplayDate(item.deadline).toLowerCase().includes(q);
      const extraMatch = extraColumns.some((col) =>
        formatExtraValue(item[col]).toLowerCase().includes(q)
      );

      return Boolean(
        idMatch ||
          taskMatch ||
          assigneeMatch ||
          noteMatch ||
          statusMatch ||
          dateMatch ||
          deadlineMatch ||
          extraMatch
      );
    });

    return matched.sort((a, b) => {
      const dateA = extractIsoDate(a.ngay);
      const dateB = extractIsoDate(b.ngay);
      if (dateA !== dateB) {
        if (!dateA) return 1;
        if (!dateB) return -1;
        return dateB.localeCompare(dateA);
      }
      return String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
    });
  }, [items, searchQuery, statusFilter, dateFilter, extraColumns]);

  const treeGroups = useMemo<TreeGroup[]>(() => {
    const upcomingItems: CongViecItem[] = [];
    const todayItems: CongViecItem[] = [];
    const pastItems: CongViecItem[] = [];
    const otherItems: CongViecItem[] = [];

    for (const item of filteredItems) {
      const iso = extractIsoDate(item.ngay);
      if (!iso) {
        otherItems.push(item);
      } else if (iso > todayIso) {
        upcomingItems.push(item);
      } else if (iso === todayIso) {
        todayItems.push(item);
      } else {
        pastItems.push(item);
      }
    }

    const groups: TreeGroup[] = [
      {
        key: 'UPCOMING',
        label: 'Sắp tới',
        folderColorClass: 'text-emerald-200',
        countColorClass: 'bg-emerald-400/20 text-emerald-100',
        items: upcomingItems,
      },
      {
        key: 'TODAY',
        label: 'Hôm nay',
        folderColorClass: 'text-sky-300',
        countColorClass: 'bg-sky-400/15 text-white/90',
        items: todayItems,
      },
      {
        key: 'PAST',
        label: 'Đã qua',
        folderColorClass: 'text-sky-200/75',
        countColorClass: 'bg-white/[0.08] text-sky-100/85',
        items: pastItems,
      },
      {
        key: 'OTHER',
        label: 'Khác',
        folderColorClass: 'text-sky-200/75',
        countColorClass: 'bg-white/[0.08] text-sky-100/85',
        items: otherItems,
      },
    ];

    return groups.filter((g) => g.items.length > 0);
  }, [filteredItems, todayIso]);

  useEffect(() => {
    if (loading) return;
    if (filteredItems.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    const stillVisible = selectedId !== null && filteredItems.some((item) => item.id === selectedId);
    if (!stillVisible) {
      setSelectedId(filteredItems[0].id);
    }
  }, [loading, filteredItems, selectedId]);

  const selectedItem = useMemo(
    () => (selectedId !== null ? items.find((item) => item.id === selectedId) ?? null : null),
    [selectedId, items]
  );

  const allGroupsCollapsed =
    treeGroups.length > 0 && treeGroups.every((g) => Boolean(collapsedGroups[g.key]));

  const toggleGroup = (key: TreeGroupKey) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleAllGroups = () => {
    if (allGroupsCollapsed) {
      setCollapsedGroups({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of treeGroups) {
        next[g.key] = true;
      }
      setCollapsedGroups(next);
    }
  };

  const handleOpenCreate = () => {
    setModalMode('create');
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item: CongViecItem) => {
    setModalMode('edit');
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleModalSubmit = async (payload: CongViecPayload, mode: 'create' | 'edit') => {
    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await createCongViec(payload);
        onNotify(
          'success',
          'Thêm công việc thành công',
          `Đã lưu công việc ngày ${formatDisplayDate(payload.ngay)}.`
        );
        if (Array.isArray(created) && created[0]?.id) {
          setSelectedId(created[0].id);
        }
      } else if (editingItem) {
        await updateCongViec(editingItem.id, {
          du_an_id: payload.du_an_id,
          ngay: payload.ngay,
          deadline: payload.deadline,
          nguoi_dam_nhan: payload.nguoi_dam_nhan,
          cong_viec: payload.cong_viec,
          ghi_chu: payload.ghi_chu,
          trang_thai: payload.trang_thai,
        });
        onNotify(
          'success',
          'Cập nhật công việc thành công',
          `Đã lưu thay đổi cho công việc #${editingItem.id}.`
        );
      }
      setModalOpen(false);
      await loadItems(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm công việc thất bại' : 'Cập nhật công việc thất bại',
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
      await deleteCongViec(deleteTarget.id);
      onNotify(
        'success',
        'Xóa công việc thành công',
        `Đã xóa công việc #${deleteTarget.id} (${formatDisplayDate(deleteTarget.ngay)}).`
      );
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
        setMobileShowDetail(false);
      }
      setDeleteTarget(null);
      await loadItems(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa công việc.';
      onNotify('error', 'Xóa công việc thất bại', msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleChangeStatus = async (item: CongViecItem, nextStatus: ScheduleStatus | string) => {
    if (!isAdmin) return;
    setTogglingId(item.id);
    try {
      await updateCongViecStatus(item.id, nextStatus);
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, trang_thai: nextStatus } : row))
      );
      onNotify(
        'success',
        'Cập nhật trạng thái thành công',
        `Công việc #${item.id} đã chuyển sang "${nextStatus}".`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể chuyển đổi trạng thái.';
      onNotify('error', 'Cập nhật trạng thái thất bại', msg);
    } finally {
      setTogglingId(null);
    }
  };

  const getDateTagLabel = (rawDate?: string | null): { text: string; className: string } | null => {
    const iso = extractIsoDate(rawDate);
    if (!iso) return null;
    if (iso === todayIso) {
      return { text: 'Hôm nay', className: 'text-sky-300 font-medium' };
    }
    if (iso > todayIso) {
      return { text: 'Sắp tới', className: 'text-emerald-200 font-medium' };
    }
    return { text: 'Đã qua', className: 'text-sky-200/75' };
  };

  const getDeadlineTagLabel = (
    rawDeadline?: string | null,
    status?: string | null
  ): { text: string; className: string } | null => {
    const iso = extractIsoDate(rawDeadline);
    if (!iso) return null;
    if (status === 'Hoàn thành') {
      return { text: 'Đã xong', className: 'text-emerald-200 font-medium' };
    }
    if (iso < todayIso) {
      return { text: 'Quá hạn', className: 'text-rose-200 font-medium' };
    }
    if (iso === todayIso) {
      return { text: 'Đến hạn hôm nay', className: 'text-amber-100 font-medium' };
    }
    return { text: 'Còn hạn', className: 'text-sky-200/75' };
  };

  const hasActiveFilter = Boolean(searchQuery.trim() || statusFilter !== 'ALL' || dateFilter);

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left Pane: Folder Tree */}
        <aside
          aria-label="Cây thư mục công việc"
          className={`${
            mobileShowDetail ? 'hidden lg:block' : 'block'
          } overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md`}
        >
          {/* Tree Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/12 bg-white/[0.04] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <FolderOpen className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <h3 className="truncate text-sm font-semibold text-white">Cây công việc</h3>
              <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums text-white/90">
                {filteredItems.length}
              </span>
            </div>
            {treeGroups.length > 1 ? (
              <button
                type="button"
                onClick={handleToggleAllGroups}
                className="text-xs font-medium text-sky-300 hover:text-white hover:underline whitespace-nowrap shrink-0"
              >
                {allGroupsCollapsed ? 'Mở rộng' : 'Thu gọn'}
              </button>
            ) : null}
          </div>

          {/* Search & Filters */}
          <div className="space-y-2.5 border-b border-white/12 p-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-200/80"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm công việc, ghi chú, mã..."
                aria-label="Tìm kiếm công việc"
                className="jade-glass-control min-h-[38px] w-full rounded-lg border border-white/25 bg-white/[0.08] py-1.5 pl-9 pr-3 text-sm text-white placeholder:text-sky-100/50 transition-colors focus:border-sky-300/75 focus:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-sky-300/25"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label htmlFor="project-cv-status-filter" className="sr-only">
                Lọc theo trạng thái
              </label>
              <select
                id="project-cv-status-filter"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'ALL' | 'Đang chờ' | 'Hoàn thành' | 'Quá hạn/Hủy'
                  )
                }
                aria-label="Lọc công việc theo trạng thái"
                className="jade-glass-control min-h-[36px] w-full rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white transition-colors focus:border-sky-300/75 focus:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-sky-300/25"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="Đang chờ">Đang chờ</option>
                <option value="Hoàn thành">Hoàn thành</option>
                <option value="Quá hạn/Hủy">Quá hạn/Hủy</option>
              </select>

              <label htmlFor="project-cv-date-filter" className="sr-only">
                Lọc theo ngày cụ thể
              </label>
              <input
                id="project-cv-date-filter"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Lọc công việc theo ngày cụ thể"
                className="jade-glass-control min-h-[36px] w-full rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 font-mono text-xs text-white transition-colors focus:border-sky-300/75 focus:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-sky-300/25"
              />
            </div>

            {hasActiveFilter ? (
              <div className="flex items-center justify-between pt-0.5 text-xs">
                <span className="text-sky-100/75">Đang lọc kết quả</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setDateFilter('');
                  }}
                  className="font-medium text-sky-300 hover:text-white hover:underline"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : null}
          </div>

          {/* Tree Content */}
          <div className="max-h-[560px] min-h-[240px] overflow-y-auto p-2.5">
            {loading ? (
              <div className="space-y-3 p-2">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="animate-pulse space-y-2">
                    <div className="h-5 w-28 rounded bg-white/15" />
                    <div className="ml-4 space-y-1.5 border-l border-white/12 pl-3">
                      <div className="h-12 w-full rounded-lg bg-white/10" />
                      <div className="h-12 w-5/6 rounded-lg bg-white/10" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Không thể tải công việc
                </p>
                <p className="mt-1 text-xs text-sky-100/80">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadItems(false)}
                  className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : treeGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <Calendar className="h-8 w-8 text-sky-200/75" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-semibold text-white">
                  {items.length === 0
                    ? 'Chưa có công việc nào'
                    : 'Không tìm thấy công việc phù hợp'}
                </p>
                <p className="mt-1 text-xs text-sky-100/75">
                  {items.length === 0
                    ? 'Thêm công việc đầu tiên cho dự án này.'
                    : 'Thử thay đổi từ khóa hoặc bộ lọc.'}
                </p>
                {items.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0990c7]"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thêm công việc</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <ul className="space-y-2" role="tree" aria-label="Nhóm công việc theo thời gian">
                {treeGroups.map((group) => {
                  const isCollapsed = Boolean(collapsedGroups[group.key]);
                  return (
                    <li key={group.key} role="treeitem" aria-expanded={!isCollapsed}>
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.key)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm font-semibold text-white/95 transition-colors hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {isCollapsed ? (
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-sky-200/75"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className="h-4 w-4 shrink-0 text-sky-200/75"
                              aria-hidden="true"
                            />
                          )}
                          {isCollapsed ? (
                            <Folder
                              className={`h-4 w-4 shrink-0 ${group.folderColorClass}`}
                              aria-hidden="true"
                            />
                          ) : (
                            <FolderOpen
                              className={`h-4 w-4 shrink-0 ${group.folderColorClass}`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{group.label}</span>
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums shrink-0 ${group.countColorClass}`}
                        >
                          {group.items.length}
                        </span>
                      </button>

                      {!isCollapsed ? (
                        <ul
                          className="ml-3.5 mt-1 space-y-1 border-l border-white/20 pl-3"
                          role="group"
                        >
                          {group.items.map((item) => {
                            const isSelected = selectedId === item.id;
                            const statusMeta = getStatusDotMeta(item.trang_thai || 'Đang chờ');
                            const deadlineIso = extractIsoDate(item.deadline);
                            const isOverdue =
                              Boolean(deadlineIso) &&
                              deadlineIso < todayIso &&
                              item.trang_thai !== 'Hoàn thành';

                            return (
                              <li
                                key={item.id}
                                className="relative"
                                role="treeitem"
                                aria-selected={isSelected}
                              >
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -left-3 top-5 h-px w-3 bg-white/15"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedId(item.id);
                                    setMobileShowDetail(true);
                                  }}
                                  className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 ${
                                    isSelected
                                      ? 'border-sky-300/45 bg-white/[0.16] text-white shadow-sm'
                                      : 'border-transparent bg-white/[0.04] text-white/95 hover:bg-white/[0.10]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-mono font-medium tabular-nums text-sky-200/75">
                                      {formatDisplayDate(item.ngay)}
                                    </span>
                                    <span className="font-mono tabular-nums text-sky-200/75">
                                      #{item.id}
                                    </span>
                                  </div>
                                  <p
                                    className={`mt-1 line-clamp-2 text-sm font-medium leading-snug ${
                                      isSelected ? 'text-white' : 'text-white/95'
                                    }`}
                                  >
                                    {item.cong_viec || '—'}
                                  </p>
                                  {item.nguoi_dam_nhan ? (
                                    <p className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-sky-100/75">
                                      <UserIcon className="h-3 w-3 shrink-0 text-sky-200/75" aria-hidden="true" />
                                      <span className="truncate">{item.nguoi_dam_nhan}</span>
                                    </p>
                                  ) : null}
                                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                                    <span className="inline-flex items-center gap-1.5">
                                      <span
                                        className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
                                        aria-hidden="true"
                                      />
                                      <span className={`font-medium ${statusMeta.textClass}`}>
                                        {statusMeta.label}
                                      </span>
                                    </span>
                                    {deadlineIso ? (
                                      <span
                                        className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                                          isOverdue ? 'font-medium text-rose-200' : 'text-sky-200/75'
                                        }`}
                                      >
                                        <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                        <span>{formatDisplayDate(item.deadline)}</span>
                                      </span>
                                    ) : null}
                                  </div>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Right Pane: Detail View */}
        <div
          aria-label="Chi tiết công việc"
          className={`${!mobileShowDetail ? 'hidden lg:block' : 'block'} min-w-0`}
        >
          {selectedItem ? (
            <CongViecDetailView
              embedded
              isAdmin={isAdmin}
              item={selectedItem}
              dateTag={getDateTagLabel(selectedItem.ngay)}
              deadlineTag={getDeadlineTagLabel(selectedItem.deadline, selectedItem.trang_thai)}
              togglingStatus={togglingId === selectedItem.id}
              onBack={() => setMobileShowDetail(false)}
              onEdit={handleOpenEdit}
              onDelete={(target) => setDeleteTarget(target)}
              onChangeStatus={(target, next) => void handleChangeStatus(target, next)}
            />
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-white/20 bg-white/[0.06] px-6 py-14 text-center shadow-lg shadow-slate-950/25 backdrop-blur-md">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-400/15 text-sky-100/80">
                <Calendar className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-white">
                {items.length === 0
                  ? 'Chưa có công việc để hiển thị'
                  : 'Chọn một công việc để xem chi tiết'}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-sky-100/75">
                {items.length === 0
                  ? 'Nhấn nút thêm công việc mới để bắt đầu theo dõi công việc của dự án.'
                  : 'Mở các thư mục Sắp tới, Hôm nay hoặc Đã qua ở bên trái và chọn một mục.'}
              </p>
              {items.length === 0 ? (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0990c7]"
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Thêm công việc đầu tiên</span>
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <CongViecModal
        open={modalOpen}
        mode={modalMode}
        initialItem={editingItem}
        fixedProjectId={projectId}
        users={users}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa công việc"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa công việc #${deleteTarget.id} ngày ${formatDisplayDate(deleteTarget.ngay)}? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa công việc"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </>
  );
}
