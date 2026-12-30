import { AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { AuthUser, CongViecItem, CongViecPayload } from '../types';

interface CongViecModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialItem?: CongViecItem | null;
  fixedProjectId: string;
  users: AuthUser[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CongViecPayload, mode: 'create' | 'edit') => Promise<void>;
}

function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeDateForInput(rawDate?: string | null, fallback = ''): string {
  if (!rawDate) return fallback;
  const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : fallback;
}

function generateCongViecId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `CV-${num}`;
}

export function CongViecModal({
  open,
  mode,
  initialItem,
  fixedProjectId,
  users,
  submitting,
  onClose,
  onSubmit,
}: CongViecModalProps) {
  const [id, setId] = useState('');
  const [ngay, setNgay] = useState(getTodayLocalDate());
  const [deadline, setDeadline] = useState('');
  const [nguoiDamNhan, setNguoiDamNhan] = useState('');
  const [trangThai, setTrangThai] = useState('Đang chờ');
  const [congViec, setCongViec] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);

    if (mode === 'edit' && initialItem) {
      setId(initialItem.id);
      setNgay(normalizeDateForInput(initialItem.ngay, getTodayLocalDate()));
      setDeadline(normalizeDateForInput(initialItem.deadline, ''));
      const rawAssignee = initialItem.nguoi_dam_nhan ?? '';
      const matchedById = users.find((u) => u.id === rawAssignee);
      setNguoiDamNhan(matchedById ? matchedById.ho_va_ten : rawAssignee);
      setTrangThai(initialItem.trang_thai || 'Đang chờ');
      setCongViec(initialItem.cong_viec ?? '');
      setGhiChu(initialItem.ghi_chu ?? '');
    } else {
      setId('');
      setNgay(getTodayLocalDate());
      setDeadline('');
      setNguoiDamNhan('');
      setTrangThai('Đang chờ');
      setCongViec('');
      setGhiChu('');
    }
  }, [open, mode, initialItem, users]);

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

  const hasCurrentAssigneeInUsers =
    !nguoiDamNhan || users.some((u) => u.ho_va_ten === nguoiDamNhan);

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

    const finalId = mode === 'create' ? id.trim() || generateCongViecId() : id;

    const payload: CongViecPayload = {
      ...(mode === 'create' ? { id: finalId } : {}),
      du_an_id: fixedProjectId,
      ngay,
      deadline: deadline.trim() || null,
      nguoi_dam_nhan: nguoiDamNhan.trim() || null,
      cong_viec: trimmedTask,
      ghi_chu: ghiChu.trim() || null,
      trang_thai: trangThai,
    };

    await onSubmit(payload, mode);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cong-viec-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="cong-viec-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Thêm công việc mới' : 'Chỉnh sửa công việc'}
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

        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-4 p-6" noValidate>
          {validationError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cong-viec-id"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Mã công việc (ID)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="cong-viec-id"
                  type="text"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  disabled={mode === 'edit' || submitting}
                  placeholder="Tự động tạo (CV-XXXX)"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
                />
                {mode === 'create' ? (
                  <button
                    type="button"
                    onClick={() => setId(generateCongViecId())}
                    disabled={submitting}
                    title="Tạo mã ngẫu nhiên"
                    aria-label="Tạo mã công việc ngẫu nhiên"
                    className="inline-flex min-h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="cong-viec-status"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Trạng thái
              </label>
              <select
                id="cong-viec-status"
                value={trangThai}
                onChange={(e) => setTrangThai(e.target.value)}
                disabled={submitting}
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cong-viec-date"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Ngày <span className="text-rose-600">*</span>
              </label>
              <input
                id="cong-viec-date"
                type="date"
                value={ngay}
                onChange={(e) => setNgay(e.target.value)}
                disabled={submitting}
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="cong-viec-deadline"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Hạn hoàn thành (Deadline)
              </label>
              <input
                id="cong-viec-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                disabled={submitting}
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cong-viec-assignee"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Người đảm nhận
            </label>
            <select
              id="cong-viec-assignee"
              value={nguoiDamNhan}
              onChange={(e) => setNguoiDamNhan(e.target.value)}
              disabled={submitting}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            >
              <option value="">-- Chưa phân công --</option>
              {!hasCurrentAssigneeInUsers ? (
                <option value={nguoiDamNhan}>{nguoiDamNhan}</option>
              ) : null}
              {users.map((user) => (
                <option key={user.id} value={user.ho_va_ten}>
                  {user.ho_va_ten} ({user.id}){user.trang_thai === 'Khóa' ? ' — Đã khóa' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="cong-viec-content"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Nội dung công việc <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="cong-viec-content"
              rows={3}
              value={congViec}
              onChange={(e) => setCongViec(e.target.value)}
              disabled={submitting}
              placeholder="Nhập nội dung công việc cần thực hiện..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="cong-viec-note"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Ghi chú
            </label>
            <textarea
              id="cong-viec-note"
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
                    ? 'Thêm công việc'
                    : 'Lưu thay đổi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
