import { AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { AuthUser, ProjectItem, ProjectPayload, ProjectStatus } from '../types';

interface ProjectModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialProject?: ProjectItem | null;
  users: AuthUser[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: ProjectPayload, mode: 'create' | 'edit') => Promise<void>;
}

const PROJECT_STATUSES: ProjectStatus[] = [
  'Chưa triển khai',
  'Đang triển khai',
  'Hoàn thành',
];

function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function generateProjectId(): string {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `DA-${randomDigits}`;
}

function normalizeDateForInput(rawDate?: string): string {
  if (!rawDate) return getTodayLocalDate();
  const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : getTodayLocalDate();
}

export function ProjectModal({
  open,
  mode,
  initialProject,
  users,
  submitting,
  onClose,
  onSubmit,
}: ProjectModalProps) {
  const [id, setId] = useState('');
  const [tenDuAn, setTenDuAn] = useState('');
  const [nguoiPhuTrach, setNguoiPhuTrach] = useState('');
  const [trangThai, setTrangThai] = useState<string>('Chưa triển khai');
  const [ngayTao, setNgayTao] = useState(getTodayLocalDate());
  const [diaChi, setDiaChi] = useState('');
  const [thongTin, setThongTin] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);

    if (mode === 'edit' && initialProject) {
      setId(initialProject.id);
      setTenDuAn(initialProject.ten_du_an ?? '');
      // Resolve if existing value matches a user's ID, otherwise keep value
      const matchedById = users.find((u) => u.id === initialProject.nguoi_phu_trach);
      setNguoiPhuTrach(
        matchedById ? matchedById.ho_va_ten : (initialProject.nguoi_phu_trach ?? '')
      );
      setTrangThai(initialProject.trang_thai || 'Chưa triển khai');
      setNgayTao(normalizeDateForInput(initialProject.ngay_tao));
      setDiaChi(typeof initialProject.dia_chi === 'string' ? initialProject.dia_chi : '');
      setThongTin(initialProject.thong_tin ?? '');
    } else {
      setId('');
      setTenDuAn('');
      const firstActiveUser = users.find((u) => u.trang_thai !== 'Khóa') ?? users[0];
      setNguoiPhuTrach(firstActiveUser ? firstActiveUser.ho_va_ten : '');
      setTrangThai('Chưa triển khai');
      setNgayTao(getTodayLocalDate());
      setDiaChi('');
      setThongTin('');
    }
  }, [open, mode, initialProject, users]);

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
    !nguoiPhuTrach || users.some((u) => u.ho_va_ten === nguoiPhuTrach);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const trimmedName = tenDuAn.trim();
    if (!trimmedName) {
      setValidationError('Vui lòng nhập tên dự án.');
      return;
    }

    if (!nguoiPhuTrach.trim()) {
      setValidationError('Vui lòng chọn người phụ trách.');
      return;
    }

    if (!ngayTao) {
      setValidationError('Vui lòng chọn ngày tạo.');
      return;
    }

    const finalId = mode === 'create' ? id.trim() || generateProjectId() : id;

    await onSubmit(
      {
        id: finalId,
        ten_du_an: trimmedName,
        nguoi_phu_trach: nguoiPhuTrach.trim(),
        trang_thai: trangThai,
        ngay_tao: ngayTao,
        dia_chi: diaChi.trim() || null,
        thong_tin: thongTin.trim() || null,
      },
      mode
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="project-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Thêm dự án mới' : 'Chỉnh sửa thông tin dự án'}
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

          <div>
            <label htmlFor="project-id" className="mb-1.5 block text-sm font-medium text-slate-700">
              Mã dự án (ID)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="project-id"
                type="text"
                value={id}
                onChange={(e) => setId(e.target.value)}
                disabled={mode === 'edit' || submitting}
                placeholder="Để trống để tự sinh (VD: DA-4821)"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              />
              {mode === 'create' ? (
                <button
                  type="button"
                  onClick={() => setId(generateProjectId())}
                  disabled={submitting}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tạo mã</span>
                </button>
              ) : null}
            </div>
            {mode === 'create' ? (
              <p className="mt-1 text-xs text-slate-500">
                Nếu bỏ trống, hệ thống tự động tạo mã dạng <span className="font-mono">DA-XXXX</span>.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="project-name" className="mb-1.5 block text-sm font-medium text-slate-700">
              Tên dự án <span className="text-rose-600">*</span>
            </label>
            <input
              id="project-name"
              type="text"
              value={tenDuAn}
              onChange={(e) => setTenDuAn(e.target.value)}
              disabled={submitting}
              placeholder="Nhập tên dự án"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="project-owner" className="mb-1.5 block text-sm font-medium text-slate-700">
              Người phụ trách <span className="text-rose-600">*</span>
            </label>
            <select
              id="project-owner"
              value={nguoiPhuTrach}
              onChange={(e) => setNguoiPhuTrach(e.target.value)}
              disabled={submitting}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            >
              <option value="" disabled>
                -- Chọn người phụ trách --
              </option>
              {!hasCurrentAssigneeInUsers ? (
                <option value={nguoiPhuTrach}>{nguoiPhuTrach}</option>
              ) : null}
              {users.map((user) => (
                <option key={user.id} value={user.ho_va_ten}>
                  {user.ho_va_ten} ({user.id}){user.trang_thai === 'Khóa' ? ' — Đã khóa' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="project-status" className="mb-1.5 block text-sm font-medium text-slate-700">
                Trạng thái
              </label>
              <select
                id="project-status"
                value={trangThai}
                onChange={(e) => setTrangThai(e.target.value)}
                disabled={submitting}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              >
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="project-date" className="mb-1.5 block text-sm font-medium text-slate-700">
                Ngày tạo
              </label>
              <input
                id="project-date"
                type="date"
                value={ngayTao}
                onChange={(e) => setNgayTao(e.target.value)}
                disabled={submitting}
                className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label htmlFor="project-address" className="mb-1.5 block text-sm font-medium text-slate-700">
              Địa chỉ
            </label>
            <input
              id="project-address"
              type="text"
              value={diaChi}
              onChange={(e) => setDiaChi(e.target.value)}
              disabled={submitting}
              placeholder="Nhập địa chỉ dự án..."
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="project-info" className="mb-1.5 block text-sm font-medium text-slate-700">
              Thông tin dự án
            </label>
            <textarea
              id="project-info"
              rows={3}
              value={thongTin}
              onChange={(e) => setThongTin(e.target.value)}
              disabled={submitting}
              placeholder="VD: Quy mô, chủ đầu tư hoặc ghi chú chung..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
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
                    ? 'Thêm dự án'
                    : 'Lưu thay đổi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
