import { Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { CongTacItem, CongTacPayload, TaskStatus } from '../types';

interface TaskModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  projectId: string;
  initialTask: CongTacItem | null;
  defaultFloor?: string;
  floorOptions: string[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CongTacPayload, mode: 'create' | 'edit') => Promise<void>;
}

const STATUS_OPTIONS: TaskStatus[] = ['Chưa làm', 'Đang làm', 'Hoàn thành'];
const UNIT_SUGGESTIONS = ['m', 'm²', 'm³', 'kg', 'tấn', 'cái', 'bộ', 'điểm', 'tuyến'];
const CUSTOM_FLOOR_VALUE = '__CUSTOM__';

function generateTaskId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `CT-${num}`;
}

export function TaskModal({
  open,
  mode,
  projectId,
  initialTask,
  defaultFloor,
  floorOptions,
  submitting,
  onClose,
  onSubmit,
}: TaskModalProps) {
  const [tenCongTac, setTenCongTac] = useState('');
  const [selectedFloor, setSelectedFloor] = useState('');
  const [customFloor, setCustomFloor] = useState('');
  const [donVi, setDonVi] = useState('');
  const [linkBanVe, setLinkBanVe] = useState('');
  const [trangThai, setTrangThai] = useState<TaskStatus | string>('Chưa làm');
  const [ghiChu, setGhiChu] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    if (mode === 'edit' && initialTask) {
      setTenCongTac(initialTask.ten_cong_tac ?? '');
      const existingFloor = initialTask.tang_khu_vuc ?? '';
      if (existingFloor && floorOptions.includes(existingFloor)) {
        setSelectedFloor(existingFloor);
        setCustomFloor('');
      } else if (existingFloor) {
        setSelectedFloor(CUSTOM_FLOOR_VALUE);
        setCustomFloor(existingFloor);
      } else {
        setSelectedFloor('');
        setCustomFloor('');
      }
      setDonVi(initialTask.don_vi ?? '');
      setLinkBanVe(initialTask.link_ban_ve ?? '');
      setTrangThai(initialTask.trang_thai || 'Chưa làm');
      setGhiChu(initialTask.ghi_chu ?? '');
    } else {
      setTenCongTac('');
      const initialFloor = defaultFloor ?? '';
      if (initialFloor && floorOptions.includes(initialFloor)) {
        setSelectedFloor(initialFloor);
        setCustomFloor('');
      } else if (initialFloor) {
        setSelectedFloor(CUSTOM_FLOOR_VALUE);
        setCustomFloor(initialFloor);
      } else if (floorOptions.length > 0) {
        setSelectedFloor(floorOptions[0]);
        setCustomFloor('');
      } else {
        setSelectedFloor(CUSTOM_FLOOR_VALUE);
        setCustomFloor('');
      }
      setDonVi('');
      setLinkBanVe('');
      setTrangThai('Chưa làm');
      setGhiChu('');
    }
    setError(null);
  }, [open, mode, initialTask, defaultFloor, floorOptions]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = tenCongTac.trim();
    if (!cleanName) {
      setError('Vui lòng nhập tên công tác.');
      return;
    }

    const resolvedFloor =
      selectedFloor === CUSTOM_FLOOR_VALUE ? customFloor.trim() : selectedFloor.trim();

    if (!resolvedFloor) {
      setError('Vui lòng chọn hoặc nhập tầng / khu vực.');
      return;
    }

    const cleanLink = linkBanVe.trim();
    if (cleanLink) {
      try {
        const parsed = new URL(cleanLink);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setError('Đường dẫn bản vẽ phải bắt đầu bằng http:// hoặc https://');
          return;
        }
      } catch {
        setError('Đường dẫn bản vẽ không đúng định dạng URL.');
        return;
      }
    }

    setError(null);
    const payload: CongTacPayload = {
      ...(mode === 'create' ? { id: generateTaskId(), ngay_tao: new Date().toISOString() } : {}),
      du_an_id: projectId,
      ten_cong_tac: cleanName,
      tang_khu_vuc: resolvedFloor,
      don_vi: donVi.trim() || null,
      link_ban_ve: cleanLink || null,
      trang_thai: trangThai || 'Chưa làm',
      ghi_chu: ghiChu.trim() || null,
    };

    await onSubmit(payload, mode);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="task-modal-title" className="text-base font-semibold text-slate-900">
              {mode === 'create' ? 'Thêm công tác mới' : 'Sửa thông tin công tác'}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              Dự án: {projectId}
              {mode === 'edit' && initialTask ? ` · Mã: ${initialTask.id}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="task-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Tên công tác <span className="text-rose-500">*</span>
              </label>
              <input
                id="task-name"
                type="text"
                value={tenCongTac}
                onChange={(e) => setTenCongTac(e.target.value)}
                placeholder="VD: Đổ bê tông dầm sàn, Xây tường bao..."
                disabled={submitting}
                className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="task-floor"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Tầng / Khu vực <span className="text-rose-500">*</span>
                </label>
                <select
                  id="task-floor"
                  value={selectedFloor}
                  onChange={(e) => setSelectedFloor(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                >
                  <option value="" disabled>
                    -- Chọn tầng / khu vực --
                  </option>
                  {floorOptions.map((floor) => (
                    <option key={floor} value={floor}>
                      {floor}
                    </option>
                  ))}
                  <option value={CUSTOM_FLOOR_VALUE}>+ Nhập tầng / khu vực khác...</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="task-unit"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Đơn vị tính
                </label>
                <input
                  id="task-unit"
                  type="text"
                  list="task-unit-suggestions"
                  value={donVi}
                  onChange={(e) => setDonVi(e.target.value)}
                  placeholder="VD: m³, m², m, kg..."
                  disabled={submitting}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
                <datalist id="task-unit-suggestions">
                  {UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            {selectedFloor === CUSTOM_FLOOR_VALUE ? (
              <div>
                <label
                  htmlFor="task-custom-floor"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Tên tầng / khu vực mới <span className="text-rose-500">*</span>
                </label>
                <input
                  id="task-custom-floor"
                  type="text"
                  value={customFloor}
                  onChange={(e) => setCustomFloor(e.target.value)}
                  placeholder="VD: Hầm B1, Tầng 1, Tầng lửng, Mái..."
                  disabled={submitting}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
              </div>
            ) : null}

            <div>
              <label
                htmlFor="task-status"
                className="block text-xs font-semibold text-slate-700"
              >
                Trạng thái
              </label>
              <select
                id="task-status"
                value={trangThai}
                onChange={(e) => setTrangThai(e.target.value)}
                disabled={submitting}
                className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-drawing-link"
                className="block text-xs font-semibold text-slate-700"
              >
                Link bản vẽ mặt bằng (Google Drive / URL ảnh)
              </label>
              <input
                id="task-drawing-link"
                type="url"
                value={linkBanVe}
                onChange={(e) => setLinkBanVe(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                disabled={submitting}
                className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="task-note"
                className="block text-xs font-semibold text-slate-700"
              >
                Ghi chú
              </label>
              <textarea
                id="task-note"
                rows={3}
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Ghi chú kỹ thuật, phạm vi công việc..."
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{mode === 'create' ? 'Thêm công tác' : 'Lưu thay đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
