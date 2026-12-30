import { AlertCircle, Loader2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { ScheduleItem, SchedulePayload } from '../types';

interface ScheduleModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialSchedule?: ScheduleItem | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: SchedulePayload, mode: 'create' | 'edit') => Promise<void>;
}

function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeDateForInput(rawDate?: string): string {
  if (!rawDate) return getTodayLocalDate();
  const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : getTodayLocalDate();
}

export function ScheduleModal({
  open,
  mode,
  initialSchedule,
  submitting,
  onClose,
  onSubmit,
}: ScheduleModalProps) {
  const [ngay, setNgay] = useState(getTodayLocalDate());
  const [congViec, setCongViec] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [trangThai, setTrangThai] = useState('Đang chờ');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);

    if (mode === 'edit' && initialSchedule) {
      setNgay(normalizeDateForInput(initialSchedule.ngay));
      setCongViec(initialSchedule.cong_viec ?? '');
      setGhiChu(initialSchedule.ghi_chu ?? '');
      setTrangThai(initialSchedule.trang_thai || 'Đang chờ');
    } else {
      setNgay(getTodayLocalDate());
      setCongViec('');
      setGhiChu('');
      setTrangThai('Đang chờ');
    }
  }, [open, mode, initialSchedule]);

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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    if (!ngay) {
      setValidationError('Vui lòng chọn ngày thực hiện.');
      return;
    }

    const trimmedTask = congViec.trim();
    if (!trimmedTask) {
      setValidationError('Vui lòng nhập nội dung công việc.');
      return;
    }

    await onSubmit(
      {
        ngay,
        cong_viec: trimmedTask,
        ghi_chu: ghiChu.trim(),
        trang_thai: trangThai,
      },
      mode
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="schedule-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Thêm lịch trình mới' : 'Chỉnh sửa lịch trình'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
          {validationError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          ) : null}

          {mode === 'edit' && initialSchedule ? (
            <div>
              <label htmlFor="schedule-id" className="mb-1.5 block text-sm font-medium text-slate-700">
                Mã lịch trình (ID)
              </label>
              <input
                id="schedule-id"
                type="text"
                value={String(initialSchedule.id)}
                disabled
                className="w-full min-h-[42px] cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-500 tabular-nums"
              />
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="schedule-date" className="mb-1.5 block text-sm font-medium text-slate-700">
                Ngày <span className="text-rose-600">*</span>
              </label>
              <input
                id="schedule-date"
                type="date"
                value={ngay}
                onChange={(e) => setNgay(e.target.value)}
                disabled={submitting}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="schedule-status" className="mb-1.5 block text-sm font-medium text-slate-700">
                Trạng thái
              </label>
              <select
                id="schedule-status"
                value={trangThai}
                onChange={(e) => setTrangThai(e.target.value)}
                disabled={submitting}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              >
                <option value="Đang chờ">Đang chờ</option>
                <option value="Hoàn thành">Hoàn thành</option>
                <option value="Quá hạn/Hủy">Quá hạn/Hủy</option>
                {trangThai !== 'Đang chờ' &&
                trangThai !== 'Hoàn thành' &&
                trangThai !== 'Quá hạn/Hủy' ? (
                  <option value={trangThai}>{trangThai}</option>
                ) : null}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="schedule-task" className="mb-1.5 block text-sm font-medium text-slate-700">
              Công việc <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="schedule-task"
              rows={3}
              value={congViec}
              onChange={(e) => setCongViec(e.target.value)}
              disabled={submitting}
              placeholder="Nhập nội dung công việc cần thực hiện..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="schedule-note" className="mb-1.5 block text-sm font-medium text-slate-700">
              Ghi chú
            </label>
            <textarea
              id="schedule-note"
              rows={3}
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              disabled={submitting}
              placeholder="Thêm ghi chú chi tiết (nếu có)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>
                {submitting
                  ? 'Đang lưu...'
                  : mode === 'create'
                    ? 'Thêm lịch trình'
                    : 'Lưu thay đổi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
