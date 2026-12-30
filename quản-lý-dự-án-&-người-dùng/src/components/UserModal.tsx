import { AlertCircle, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { AuthUser, UserPayload, UserStatus } from '../types';

interface UserModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialUser?: AuthUser | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: UserPayload, mode: 'create' | 'edit') => Promise<void>;
}

const USER_STATUSES: UserStatus[] = ['Hoạt động', 'Khóa'];

export function UserModal({
  open,
  mode,
  initialUser,
  submitting,
  onClose,
  onSubmit,
}: UserModalProps) {
  const [id, setId] = useState('');
  const [hoVaTen, setHoVaTen] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [trangThai, setTrangThai] = useState<string>('Hoạt động');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);
    setShowPassword(false);

    if (mode === 'edit' && initialUser) {
      setId(initialUser.id);
      setHoVaTen(initialUser.ho_va_ten ?? '');
      setPassword('');
      setTrangThai(initialUser.trang_thai || 'Hoạt động');
    } else {
      setId('');
      setHoVaTen('');
      setPassword('');
      setTrangThai('Hoạt động');
    }
  }, [open, mode, initialUser]);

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

    const trimmedId = id.trim();
    const trimmedName = hoVaTen.trim();

    if (mode === 'create' && !trimmedId) {
      setValidationError('Vui lòng nhập mã người dùng (ID).');
      return;
    }

    if (!trimmedName) {
      setValidationError('Vui lòng nhập họ và tên.');
      return;
    }

    if (mode === 'create' && !password.trim()) {
      setValidationError('Vui lòng nhập mật khẩu cho tài khoản mới.');
      return;
    }

    const payload: UserPayload = {
      id: trimmedId,
      ho_va_ten: trimmedName,
      trang_thai: trangThai,
    };

    if (password.trim().length > 0) {
      payload.pass = password;
    }

    await onSubmit(payload, mode);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="user-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Thêm người dùng mới' : 'Cập nhật thông tin người dùng'}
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
            <label htmlFor="user-id" className="mb-1.5 block text-sm font-medium text-slate-700">
              Mã người dùng (ID) {mode === 'create' ? <span className="text-rose-600">*</span> : null}
            </label>
            <input
              id="user-id"
              type="text"
              value={id}
              onChange={(e) => setId(e.target.value)}
              disabled={mode === 'edit' || submitting}
              placeholder="Ví dụ: NV01"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="user-fullname" className="mb-1.5 block text-sm font-medium text-slate-700">
              Họ và tên <span className="text-rose-600">*</span>
            </label>
            <input
              id="user-fullname"
              type="text"
              value={hoVaTen}
              onChange={(e) => setHoVaTen(e.target.value)}
              disabled={submitting}
              placeholder="Nhập họ và tên"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="user-pass" className="mb-1.5 block text-sm font-medium text-slate-700">
              {mode === 'create' ? (
                <>
                  Mật khẩu <span className="text-rose-600">*</span>
                </>
              ) : (
                'Mật khẩu mới'
              )}
            </label>
            <div className="relative">
              <input
                id="user-pass"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                placeholder={
                  mode === 'create' ? 'Nhập mật khẩu' : 'Để trống nếu không đổi mật khẩu'
                }
                className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white py-2 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={submitting}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {mode === 'edit' ? (
              <p className="mt-1 text-xs text-slate-500">
                Nếu bỏ trống, hệ thống sẽ giữ nguyên mật khẩu hiện tại.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="user-status" className="mb-1.5 block text-sm font-medium text-slate-700">
              Trạng thái tài khoản
            </label>
            <select
              id="user-status"
              value={trangThai}
              onChange={(e) => setTrangThai(e.target.value)}
              disabled={submitting}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            >
              {USER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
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
                    ? 'Thêm người dùng'
                    : 'Lưu thay đổi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
