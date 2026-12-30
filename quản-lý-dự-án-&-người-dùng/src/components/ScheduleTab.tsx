import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createSchedule,
  deleteSchedule,
  fetchSchedules,
  updateSchedule,
  updateScheduleStatus,
} from '../services/supabaseApi';
import type { ScheduleItem, SchedulePayload, ScheduleStatus, ToastType } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { ScheduleDetailView } from './ScheduleDetailView';
import { ScheduleModal } from './ScheduleModal';

interface ScheduleTabProps {
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

type TreeGroupKey = 'TODAY' | 'UPCOMING' | 'PAST' | 'OTHER';

interface TreeGroup {
  key: TreeGroupKey;
  label: string;
  folderColorClass: string;
  countColorClass: string;
  items: ScheduleItem[];
}

const KNOWN_COLUMNS = new Set(['id', 'ngay', 'cong_viec', 'thong_tin', 'ghi_chu', 'trang_thai']);

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function extractIsoDate(rawDate?: string): string {
  if (!rawDate) return '';
  const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function formatDisplayDate(rawDate?: string): string {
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

export function ScheduleTab({ onNotify }: ScheduleTabProps) {
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'Đang chờ' | 'Hoàn thành' | 'Quá hạn/Hủy'
  >('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<number | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ScheduleItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const todayIso = useMemo(() => getTodayIso(), []);

  const loadSchedules = useCallback(
    async (isBackgroundRefresh = false) => {
      if (isBackgroundRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const list = await fetchSchedules();
        setSchedules(Array.isArray(list) ? list : []);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải danh sách lịch trình từ máy chủ.';
        setError(msg);
        onNotify('error', 'Lỗi tải dữ liệu lịch trình', msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadSchedules(false);
  }, [loadSchedules]);

  const extraColumns = useMemo(() => {
    const extras: string[] = [];
    for (const row of schedules) {
      for (const key of Object.keys(row)) {
        if (!KNOWN_COLUMNS.has(key) && !extras.includes(key)) {
          extras.push(key);
        }
      }
    }
    return extras;
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = schedules.filter((item) => {
      const isoDate = extractIsoDate(item.ngay);
      const normalizedStatus = item.trang_thai || 'Đang chờ';

      if (dateFilter && isoDate !== dateFilter) return false;
      if (statusFilter !== 'ALL' && normalizedStatus !== statusFilter) return false;

      if (!q) return true;
      const idMatch = String(item.id).toLowerCase().includes(q);
      const taskMatch = (item.cong_viec ?? '').toLowerCase().includes(q);
      const infoMatch = String(item.thong_tin ?? '').toLowerCase().includes(q);
      const noteMatch = (item.ghi_chu ?? '').toLowerCase().includes(q);
      const statusMatch = normalizedStatus.toLowerCase().includes(q);
      const dateMatch = formatDisplayDate(item.ngay).toLowerCase().includes(q);
      const extraMatch = extraColumns.some((col) =>
        formatExtraValue(item[col]).toLowerCase().includes(q)
      );

      return Boolean(
        idMatch || taskMatch || infoMatch || noteMatch || statusMatch || dateMatch || extraMatch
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
      return b.id - a.id;
    });
  }, [schedules, searchQuery, statusFilter, dateFilter, extraColumns]);

  const treeGroups = useMemo<TreeGroup[]>(() => {
    const upcomingItems: ScheduleItem[] = [];
    const todayItems: ScheduleItem[] = [];
    const pastItems: ScheduleItem[] = [];
    const otherItems: ScheduleItem[] = [];

    for (const item of filteredSchedules) {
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
        countColorClass: 'bg-emerald-400/18 text-emerald-100',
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
        countColorClass: 'bg-white/[0.08] text-sky-100/80',
        items: pastItems,
      },
      {
        key: 'OTHER',
        label: 'Khác',
        folderColorClass: 'text-sky-200/75',
        countColorClass: 'bg-white/[0.08] text-sky-100/80',
        items: otherItems,
      },
    ];

    return groups.filter((g) => g.items.length > 0);
  }, [filteredSchedules, todayIso]);

  // Auto-select the first visible schedule for desktop split view without switching mobile pane.
  useEffect(() => {
    if (loading) return;
    if (filteredSchedules.length === 0) {
      if (selectedScheduleId !== null) setSelectedScheduleId(null);
      return;
    }
    const stillVisible =
      selectedScheduleId !== null && filteredSchedules.some((s) => s.id === selectedScheduleId);
    if (!stillVisible) {
      setSelectedScheduleId(filteredSchedules[0].id);
    }
  }, [loading, filteredSchedules, selectedScheduleId]);

  const selectedSchedule = useMemo(
    () =>
      selectedScheduleId !== null
        ? schedules.find((s) => s.id === selectedScheduleId) ?? null
        : null,
    [selectedScheduleId, schedules]
  );

  const stats = useMemo(() => {
    let todayCount = 0;
    let upcomingCount = 0;
    schedules.forEach((item) => {
      const isoDate = extractIsoDate(item.ngay);
      if (isoDate === todayIso) todayCount += 1;
      else if (isoDate > todayIso) upcomingCount += 1;
    });
    return {
      total: schedules.length,
      today: todayCount,
      upcoming: upcomingCount,
    };
  }, [schedules, todayIso]);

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
    setEditingSchedule(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item: ScheduleItem) => {
    setModalMode('edit');
    setEditingSchedule(item);
    setModalOpen(true);
  };

  const handleModalSubmit = async (payload: SchedulePayload, mode: 'create' | 'edit') => {
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createSchedule(payload);
        onNotify(
          'success',
          'Thêm lịch trình thành công',
          `Đã lưu công việc ngày ${formatDisplayDate(payload.ngay)}.`
        );
      } else if (editingSchedule) {
        await updateSchedule(editingSchedule.id, payload);
        onNotify(
          'success',
          'Cập nhật lịch trình thành công',
          `Đã lưu thay đổi cho lịch trình #${editingSchedule.id}.`
        );
      }
      setModalOpen(false);
      await loadSchedules(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm lịch trình thất bại' : 'Cập nhật lịch trình thất bại',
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
      await deleteSchedule(deleteTarget.id);
      onNotify(
        'success',
        'Xóa lịch trình thành công',
        `Đã xóa lịch trình #${deleteTarget.id} (${formatDisplayDate(deleteTarget.ngay)}).`
      );
      if (selectedScheduleId === deleteTarget.id) {
        setSelectedScheduleId(null);
        setMobileShowDetail(false);
      }
      setDeleteTarget(null);
      await loadSchedules(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa lịch trình.';
      onNotify('error', 'Xóa lịch trình thất bại', msg);
    } finally {
      setDeleting(false);
    }
  };

  const getDateTagLabel = (rawDate?: string): { text: string; className: string } | null => {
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

  const handleChangeStatus = async (item: ScheduleItem, nextStatus: ScheduleStatus | string) => {
    setTogglingId(item.id);
    try {
      await updateScheduleStatus(item.id, nextStatus);
      setSchedules((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, trang_thai: nextStatus } : row))
      );
      onNotify(
        'success',
        'Cập nhật trạng thái thành công',
        `Lịch trình #${item.id} đã chuyển sang "${nextStatus}".`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể chuyển đổi trạng thái.';
      onNotify('error', 'Cập nhật trạng thái thất bại', msg);
    } finally {
      setTogglingId(null);
    }
  };

  const handleSelectSchedule = (item: ScheduleItem) => {
    setSelectedScheduleId(item.id);
    setMobileShowDetail(true);
  };

  const hasActiveFilter = Boolean(searchQuery.trim() || statusFilter !== 'ALL' || dateFilter);

  return (
    <>
      <div className="space-y-6">
        {/* Page Title & Primary Action */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Lịch Trình
            </h1>
            <p className="mt-1 text-sm text-sky-100/85">
              Chọn lịch trình ở cây thư mục bên trái để xem và cập nhật chi tiết.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => void loadSchedules(true)}
              disabled={loading || refreshing}
              aria-label="Làm mới danh sách lịch trình"
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-2 text-sm font-medium text-white/95 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Làm mới</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm lịch trình</span>
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-3 divide-x divide-white/10 overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-sky-100/80">Tổng lịch trình</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
              {stats.total}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-sky-100/80">Hôm nay</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sky-300">
              {stats.today}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-sky-100/80">Sắp tới</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-200">
              {stats.upcoming}
            </p>
          </div>
        </div>

        {/* Two-Pane Folder-Tree Master-Detail Split */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)]">
          {/* Left Pane: Folder Tree */}
          <aside
            aria-label="Cây thư mục lịch trình"
            className={`${
              mobileShowDetail ? 'hidden lg:block' : 'block'
            } overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md lg:sticky lg:top-6`}
          >
            {/* Tree Header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/12 bg-white/[0.04] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <FolderOpen className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                <h2 className="truncate text-sm font-semibold text-white">Cây lịch trình</h2>
                <span className="rounded bg-white/[0.14] px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums text-white/90">
                  {filteredSchedules.length}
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

            {/* Compact Search & Filters */}
            <div className="space-y-2.5 border-b border-white/12 p-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-200/75"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm công việc, ghi chú, mã..."
                  aria-label="Tìm kiếm lịch trình"
                  className="jade-glass-control min-h-[38px] w-full rounded-lg border border-white/25 bg-white/[0.08] py-1.5 pl-9 pr-3 text-sm text-white placeholder:text-sky-100/50 transition-colors focus:border-sky-300/75 focus:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-sky-300/25"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label htmlFor="schedule-status-filter" className="sr-only">
                  Lọc theo trạng thái
                </label>
                <select
                  id="schedule-status-filter"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as 'ALL' | 'Đang chờ' | 'Hoàn thành' | 'Quá hạn/Hủy'
                    )
                  }
                  aria-label="Lọc theo trạng thái"
                  className="jade-glass-control min-h-[36px] w-full rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white transition-colors focus:border-sky-300/75 focus:outline-none focus:ring-2 focus:ring-sky-300/25"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="Đang chờ">Đang chờ</option>
                  <option value="Hoàn thành">Hoàn thành</option>
                  <option value="Quá hạn/Hủy">Quá hạn/Hủy</option>
                </select>

                <label htmlFor="schedule-date-filter" className="sr-only">
                  Lọc theo ngày cụ thể
                </label>
                <input
                  id="schedule-date-filter"
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label="Lọc theo ngày cụ thể"
                  className="jade-glass-control min-h-[36px] w-full rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 font-mono text-xs text-white transition-colors focus:border-sky-300/75 focus:outline-none focus:ring-2 focus:ring-sky-300/25"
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
            <div className="max-h-[calc(100vh-280px)] min-h-[260px] overflow-y-auto p-2.5">
              {loading ? (
                <div className="space-y-3 p-2">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="animate-pulse space-y-2">
                      <div className="h-5 w-28 rounded bg-white/15" />
                      <div className="ml-4 space-y-1.5 border-l border-white/20 pl-3">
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
                    Không thể tải lịch trình
                  </p>
                  <p className="mt-1 text-xs text-sky-100/85">{error}</p>
                  <button
                    type="button"
                    onClick={() => void loadSchedules(false)}
                    className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 hover:bg-white/[0.16]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                </div>
              ) : treeGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                  <Calendar className="h-8 w-8 text-sky-200/75" aria-hidden="true" />
                  <p className="mt-2.5 text-sm font-semibold text-white">
                    {schedules.length === 0
                      ? 'Chưa có lịch trình nào'
                      : 'Không tìm thấy lịch trình phù hợp'}
                  </p>
                  <p className="mt-1 text-xs text-sky-100/75">
                    {schedules.length === 0
                      ? 'Thêm lịch trình đầu tiên để bắt đầu.'
                      : 'Thử thay đổi từ khóa hoặc bộ lọc.'}
                  </p>
                  {schedules.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleOpenCreate}
                      className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0990c7]"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Thêm lịch trình</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <ul className="space-y-2" role="tree" aria-label="Nhóm lịch trình theo thời gian">
                  {treeGroups.map((group) => {
                    const isCollapsed = Boolean(collapsedGroups[group.key]);
                    return (
                      <li key={group.key} role="treeitem" aria-expanded={!isCollapsed}>
                        {/* Folder Branch Header */}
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

                        {/* Indented Tree Children */}
                        {!isCollapsed ? (
                          <ul
                            className="ml-3.5 mt-1 space-y-1 border-l border-white/20 pl-3"
                            role="group"
                          >
                            {group.items.map((item) => {
                              const isSelected = selectedScheduleId === item.id;
                              const statusMeta = getStatusDotMeta(item.trang_thai || 'Đang chờ');
                              return (
                                <li key={item.id} className="relative" role="treeitem" aria-selected={isSelected}>
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -left-3 top-5 h-px w-3 bg-white/15"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSelectSchedule(item)}
                                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 ${
                                      isSelected
                                        ? 'border-sky-300/45 bg-white/[0.16] text-white shadow-sm'
                                        : 'border-transparent bg-white/[0.04] text-white/95 hover:bg-white/[0.10]'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                      <span className="font-mono font-medium tabular-nums text-sky-100/80">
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
                                    <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                                      <span
                                        className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
                                        aria-hidden="true"
                                      />
                                      <span className={`font-medium ${statusMeta.textClass}`}>
                                        {statusMeta.label}
                                      </span>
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

          {/* Right Pane: Schedule Detail */}
          <section
            aria-label="Chi tiết lịch trình"
            className={`${!mobileShowDetail ? 'hidden lg:block' : 'block'} min-w-0`}
          >
            {selectedSchedule ? (
              <ScheduleDetailView
                embedded
                schedule={selectedSchedule}
                dateTag={getDateTagLabel(selectedSchedule.ngay)}
                togglingStatus={togglingId === selectedSchedule.id}
                onBack={() => setMobileShowDetail(false)}
                onEdit={handleOpenEdit}
                onDelete={(target) => setDeleteTarget(target)}
                onChangeStatus={(target, next) => void handleChangeStatus(target, next)}
              />
            ) : (
              <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-white/20 bg-white/[0.06] px-6 py-16 text-center shadow-lg shadow-slate-950/25 backdrop-blur-md">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-400/15 text-sky-100/80">
                  <Calendar className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-white">
                  {schedules.length === 0
                    ? 'Chưa có lịch trình để hiển thị'
                    : 'Chọn một lịch trình để xem chi tiết'}
                </h2>
                <p className="mt-1 max-w-sm text-sm text-sky-100/75">
                  {schedules.length === 0
                    ? 'Nhấn nút thêm lịch trình mới để bắt đầu quản lý công việc hàng ngày.'
                    : 'Mở các thư mục Hôm nay, Sắp tới hoặc Đã qua ở bên trái và chọn một mục.'}
                </p>
                {schedules.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0990c7]"
                  >
                    <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Thêm lịch trình đầu tiên</span>
                  </button>
                ) : null}
              </div>
            )}
          </section>
        </div>
      </div>

      <ScheduleModal
        open={modalOpen}
        mode={modalMode}
        initialSchedule={editingSchedule}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa lịch trình"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa lịch trình #${deleteTarget.id} ngày ${formatDisplayDate(deleteTarget.ngay)}? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa lịch trình"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </>
  );
}
