import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createCongTac,
  deleteCongTac,
  fetchCongTacByProject,
  fetchProjectFloors,
  updateCongTac,
} from '../services/supabaseApi';
import type { CongTacItem, CongTacPayload, ToastType } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { StatusBadge } from './StatusBadge';
import { TaskDetailView } from './TaskDetailView';
import { TaskModal } from './TaskModal';

interface TasksTabPanelProps {
  projectId: string;
  onNotify: (type: ToastType, title: string, description?: string) => void;
  onCountChange?: (count: number) => void;
  /** Increment externally to open the "Thêm công tác mới" modal from the parent header bar. */
  createTrigger?: number;
  /** Increment externally to reload tasks from the parent header bar. */
  refreshTrigger?: number;
  onSelectedTaskChange?: (hasSelected: boolean) => void;
}

const DEFAULT_FLOOR_SUGGESTIONS = [
  'Hầm B1',
  'Tầng 1',
  'Tầng 2',
  'Tầng 3',
  'Tầng 4',
  'Sân thượng',
  'Mái',
];

const KNOWN_TASK_FIELDS = new Set([
  'id',
  'du_an_id',
  'ten_cong_tac',
  'tang_khu_vuc',
  'don_vi',
  'link_ban_ve',
  'trang_thai',
  'ghi_chu',
  'ngay_tao',
]);

function formatExtraValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function TasksTabPanel({
  projectId,
  onNotify,
  onCountChange,
  createTrigger = 0,
  refreshTrigger = 0,
  onSelectedTaskChange,
}: TasksTabPanelProps) {
  const [tasks, setTasks] = useState<CongTacItem[]>([]);
  const [dbFloors, setDbFloors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [collapsedFloors, setCollapsedFloors] = useState<Record<string, boolean>>({});
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingTask, setEditingTask] = useState<CongTacItem | null>(null);
  const [defaultFloor, setDefaultFloor] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CongTacItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) ?? null : null),
    [selectedTaskId, tasks]
  );

  useEffect(() => {
    onSelectedTaskChange?.(Boolean(selectedTask));
  }, [selectedTask, onSelectedTaskChange]);

  const loadTasks = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) {
        setLoading(true);
      }
      setError(null);

      try {
        const [taskList, floorRows] = await Promise.all([
          fetchCongTacByProject(projectId),
          fetchProjectFloors(projectId).catch(() => []),
        ]);
        const safeTasks = Array.isArray(taskList) ? taskList : [];
        setTasks(safeTasks);
        onCountChange?.(safeTasks.length);

        const extractedFloors = (Array.isArray(floorRows) ? floorRows : [])
          .map((row) => String(row.ten_tang ?? row.tang_khu_vuc ?? '').trim())
          .filter(Boolean);
        setDbFloors(Array.from(new Set(extractedFloors)));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể tải danh sách công tác.';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [projectId, onCountChange]
  );

  useEffect(() => {
    void loadTasks(false);
  }, [loadTasks]);

  const lastRefreshTriggerRef = useRef(refreshTrigger);
  const lastCreateTriggerRef = useRef(createTrigger);

  useEffect(() => {
    if (refreshTrigger !== lastRefreshTriggerRef.current) {
      lastRefreshTriggerRef.current = refreshTrigger;
      void loadTasks(true);
    }
  }, [refreshTrigger, loadTasks]);

  useEffect(() => {
    if (createTrigger !== lastCreateTriggerRef.current) {
      lastCreateTriggerRef.current = createTrigger;
      setModalMode('create');
      setEditingTask(null);
      setDefaultFloor(undefined);
      setModalOpen(true);
    }
  }, [createTrigger]);

  const floorOptions = useMemo(() => {
    const merged: string[] = [];
    const addUnique = (val?: string | null) => {
      const clean = (val ?? '').trim();
      if (clean && !merged.includes(clean)) merged.push(clean);
    };
    dbFloors.forEach(addUnique);
    tasks.forEach((t) => addUnique(t.tang_khu_vuc));
    if (dbFloors.length === 0) {
      DEFAULT_FLOOR_SUGGESTIONS.forEach(addUnique);
    }
    return merged;
  }, [dbFloors, tasks]);

  const groupedByFloor = useMemo(() => {
    const map = new Map<string, CongTacItem[]>();
    for (const task of tasks) {
      const floorKey = (task.tang_khu_vuc ?? '').trim() || 'Chưa phân tầng';
      const list = map.get(floorKey) ?? [];
      list.push(task);
      map.set(floorKey, list);
    }

    return Array.from(map.entries())
      .map(([floor, items]) => ({ floor, items }))
      .sort((a, b) => {
        if (a.floor === 'Chưa phân tầng' && b.floor !== 'Chưa phân tầng') return 1;
        if (a.floor !== 'Chưa phân tầng' && b.floor === 'Chưa phân tầng') return -1;
        return a.floor.localeCompare(b.floor, 'vi', { numeric: true });
      });
  }, [tasks]);

  const extraTaskKeys = useMemo(() => {
    const keys = new Set<string>();
    tasks.forEach((task) => {
      Object.keys(task).forEach((key) => {
        if (!KNOWN_TASK_FIELDS.has(key)) {
          keys.add(key);
        }
      });
    });
    return Array.from(keys);
  }, [tasks]);

  const allCollapsed =
    groupedByFloor.length > 0 && groupedByFloor.every((g) => Boolean(collapsedFloors[g.floor]));

  const toggleFloor = (floor: string) => {
    setCollapsedFloors((prev) => ({ ...prev, [floor]: !prev[floor] }));
  };

  const handleToggleAll = () => {
    if (allCollapsed) {
      setCollapsedFloors({});
    } else {
      const next: Record<string, boolean> = {};
      groupedByFloor.forEach((g) => {
        next[g.floor] = true;
      });
      setCollapsedFloors(next);
    }
  };

  const handleOpenCreate = (floor?: string) => {
    setModalMode('create');
    setEditingTask(null);
    setDefaultFloor(floor);
    setModalOpen(true);
  };

  const handleOpenEdit = (task: CongTacItem) => {
    setModalMode('edit');
    setEditingTask(task);
    setDefaultFloor(undefined);
    setModalOpen(true);
  };

  const handleModalSubmit = async (payload: CongTacPayload, mode: 'create' | 'edit') => {
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createCongTac({ ...payload, du_an_id: projectId });
        onNotify('success', 'Thêm công tác thành công', `Đã tạo "${payload.ten_cong_tac}".`);
      } else if (editingTask) {
        const updatedRows = await updateCongTac(editingTask.id, {
          du_an_id: projectId,
          ten_cong_tac: payload.ten_cong_tac,
          tang_khu_vuc: payload.tang_khu_vuc,
          don_vi: payload.don_vi,
          link_ban_ve: payload.link_ban_ve,
          trang_thai: payload.trang_thai,
          ghi_chu: payload.ghi_chu,
        });
        const updated = updatedRows[0];
        if (updated) {
          setTasks((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
        }
        onNotify('success', 'Cập nhật công tác thành công', `Đã lưu "${payload.ten_cong_tac}".`);
      }
      setModalOpen(false);
      await loadTasks(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm công tác thất bại' : 'Cập nhật công tác thất bại',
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
      await deleteCongTac(deleteTarget.id);
      onNotify(
        'success',
        'Xóa công tác thành công',
        `Đã xóa công tác "${deleteTarget.ten_cong_tac}".`
      );
      if (selectedTaskId === deleteTarget.id) {
        setSelectedTaskId(null);
      }
      setDeleteTarget(null);
      await loadTasks(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa công tác.';
      onNotify('error', 'Xóa công tác thất bại', msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      {selectedTask ? (
        <TaskDetailView
          task={selectedTask}
          onBack={() => setSelectedTaskId(null)}
          onEditTask={handleOpenEdit}
          onDeleteTask={(target) => setDeleteTarget(target)}
          onNotify={onNotify}
        />
      ) : loading ? (
        <div className="space-y-3">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="animate-pulse overflow-hidden rounded-xl border border-white/20 bg-white/[0.04] p-4"
            >
              <div className="h-5 w-36 rounded bg-white/15" />
              <div className="mt-3 space-y-2">
                <div className="h-10 w-full rounded bg-white/10" />
                <div className="h-10 w-full rounded bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-white">
            Không thể tải danh sách công tác
          </p>
          <p className="mt-1 max-w-md text-sm text-sky-100/80">{error}</p>
          <button
            type="button"
            onClick={() => void loadTasks(false)}
            className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 hover:bg-white/[0.16] hover:text-white"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Thử lại</span>
          </button>
        </div>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-400/15 text-sky-100/80">
            <ClipboardList className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-white">
            Chưa có công tác nào cho dự án này
          </p>
          <p className="mt-1 max-w-sm text-sm text-sky-100/75">
            Thêm công tác đầu tiên để phân nhóm theo tầng, đính kèm bản vẽ và bóc tách khối lượng
            chi tiết.
          </p>
          <button
            type="button"
            onClick={() => handleOpenCreate()}
            className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0990c7]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm công tác mới</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByFloor.length > 1 ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleToggleAll}
                className="text-xs font-medium text-sky-300 hover:text-white hover:underline whitespace-nowrap"
              >
                {allCollapsed ? 'Mở tất cả tầng' : 'Thu gọn tất cả'}
              </button>
            </div>
          ) : null}

          {groupedByFloor.map((group) => {
            const isCollapsed = Boolean(collapsedFloors[group.floor]);
            return (
              <section
                key={group.floor}
                aria-label={`Tầng ${group.floor}`}
                className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.04]"
              >
                {/* Accordion Header */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2.5 bg-white/[0.04] px-4 py-3 ${
                    isCollapsed ? '' : 'border-b border-white/12'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleFloor(group.floor)}
                    aria-expanded={!isCollapsed}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70"
                  >
                    {isCollapsed ? (
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-sky-200/75"
                        aria-hidden="true"
                      />
                    ) : (
                      <ChevronDown
                        className="h-4 w-4 shrink-0 text-sky-100/80"
                        aria-hidden="true"
                      />
                    )}
                    <Layers className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                    <span className="truncate text-sm font-semibold text-white">
                      {group.floor}
                    </span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full border border-white/25 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-medium text-white/90 tabular-nums whitespace-nowrap">
                      {group.items.length} công tác
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenCreate(group.floor === 'Chưa phân tầng' ? undefined : group.floor)
                      }
                      aria-label={`Thêm công tác vào ${group.floor}`}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-sky-300/35 bg-sky-400/15 px-2.5 py-1 text-xs font-medium text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Thêm</span>
                    </button>
                  </div>
                </div>

                {/* Accordion Body — Horizontal Table */}
                {!isCollapsed ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                      <thead className="border-b border-white/12 bg-white/[0.04] text-xs font-semibold text-white/90">
                        <tr>
                          <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                            STT
                          </th>
                          <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                            Mã
                          </th>
                          <th scope="col" className="px-3.5 py-2.5">
                            Tên công tác
                          </th>
                          <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                            Đơn vị
                          </th>
                          <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                            Bản vẽ
                          </th>
                          <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                            Trạng thái
                          </th>
                          <th scope="col" className="px-3.5 py-2.5">
                            Ghi chú
                          </th>
                          {extraTaskKeys.map((key) => (
                            <th key={key} scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                              {key}
                            </th>
                          ))}
                          <th scope="col" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                            Thao tác
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {group.items.map((task, idx) => (
                          <tr
                            key={task.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedTaskId(task.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedTaskId(task.id);
                              }
                            }}
                            className="cursor-pointer transition-colors hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70"
                          >
                            <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-sky-100/75 whitespace-nowrap">
                              {idx + 1}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-xs font-medium tabular-nums text-sky-200/75 whitespace-nowrap">
                              {task.id}
                            </td>
                            <td className="px-3.5 py-2.5 font-medium text-white">
                              {task.ten_cong_tac}
                            </td>
                            <td className="px-3.5 py-2.5 text-white/90 whitespace-nowrap">
                              {task.don_vi || '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs whitespace-nowrap">
                              {task.link_ban_ve ? (
                                <span className="inline-flex items-center gap-1 font-medium text-sky-300">
                                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Có</span>
                                </span>
                              ) : (
                                <span className="text-sky-200/75">—</span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <StatusBadge status={task.trang_thai} tone="dark" />
                            </td>
                            <td className="max-w-[240px] px-3.5 py-2.5 text-xs text-sky-100/85 whitespace-pre-line">
                              {task.ghi_chu || '—'}
                            </td>
                            {extraTaskKeys.map((key) => (
                              <td
                                key={key}
                                className="px-3.5 py-2.5 text-xs text-sky-100/85 whitespace-nowrap"
                              >
                                {formatExtraValue(task[key])}
                              </td>
                            ))}
                            <td
                              className="px-3.5 py-2.5 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(task)}
                                  aria-label={`Sửa công tác ${task.ten_cong_tac}`}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Sửa</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(task)}
                                  aria-label={`Xóa công tác ${task.ten_cong_tac}`}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-300/30 bg-rose-400/15 px-2.5 py-1 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Xóa</span>
                                </button>
                                <ChevronRight
                                  className="ml-0.5 h-4 w-4 text-sky-200/75"
                                  aria-hidden="true"
                                />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      <TaskModal
        open={modalOpen}
        mode={modalMode}
        projectId={projectId}
        initialTask={editingTask}
        defaultFloor={defaultFloor}
        floorOptions={floorOptions}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa công tác"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa công tác "${deleteTarget.ten_cong_tac}" (${deleteTarget.id})? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa công tác"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </>
  );
}
