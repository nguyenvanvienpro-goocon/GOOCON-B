import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, LogIn, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { loginWithEmailPassword } from '../services/supabaseApi';
import type { AuthUser } from '../types';
import { getDriveThumbnailFallback, normalizeCompanyImageUrl } from '../utils/drive';

interface LoginScreenProps {
  onLoginSuccess: (user: AuthUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
  onClose?: () => void;
  brandName?: string;
  logoUrl?: string | null;
}

const DEFAULT_LOGO_PATH = '/assets/aistudio/logo_VG_6383fd03.jpg';

export function LoginScreen({
  onLoginSuccess,
  onNotify,
  onClose,
  brandName = 'Hệ thống quản lý',
  logoUrl,
}: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const normalizedLogo = useMemo(() => normalizeCompanyImageUrl(logoUrl), [logoUrl]);
  const fallbackDriveLogo = useMemo(() => getDriveThumbnailFallback(logoUrl), [logoUrl]);
  const [logoSrc, setLogoSrc] = useState(normalizedLogo || DEFAULT_LOGO_PATH);

  useEffect(() => {
    setLogoSrc(normalizedLogo || DEFAULT_LOGO_PATH);
  }, [normalizedLogo]);

  useEffect(() => {
    if (!onClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, loading]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      const msg = 'Vui lòng nhập đầy đủ Email và mật khẩu.';
      setErrorMessage(msg);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      const msg = 'Địa chỉ Email không hợp lệ.';
      setErrorMessage(msg);
      return;
    }

    setLoading(true);
    try {
      const user = await loginWithEmailPassword(trimmedEmail, password);
      onNotify('success', 'Đăng nhập thành công', `Chào mừng ${user.ho_va_ten} quay trở lại.`);
      onLoginSuccess(user);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Không thể kết nối tới máy chủ. Vui lòng thử lại.';
      setErrorMessage(msg);
      onNotify('error', 'Đăng nhập thất bại', msg);
    } finally {
      setLoading(false);
    }
  };

  const containerClass = onClose
    ? 'fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 px-4 py-8 backdrop-blur-xs'
    : 'flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10';

  return (
    <div
      className={containerClass}
      role={onClose ? 'dialog' : undefined}
      aria-modal={onClose ? 'true' : undefined}
      aria-labelledby="login-screen-title"
      onClick={
        onClose
          ? (event) => {
              if (event.target === event.currentTarget && !loading) {
                onClose();
              }
            }
          : undefined
      }
    >
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Đóng cửa sổ đăng nhập"
            className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}

        <div className="mb-7 flex flex-col items-start">
          <div className="mb-4 flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1">
            <img
              src={logoSrc}
              alt={brandName}
              referrerPolicy="no-referrer"
              onError={() => {
                if (fallbackDriveLogo && logoSrc !== fallbackDriveLogo) {
                  setLogoSrc(fallbackDriveLogo);
                } else if (logoSrc !== DEFAULT_LOGO_PATH) {
                  setLogoSrc(DEFAULT_LOGO_PATH);
                }
              }}
              className="h-full w-full object-contain"
            />
          </div>
          <h1
            id="login-screen-title"
            className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
          >
            {brandName}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Đăng nhập bằng Email và mật khẩu được cấp để truy cập hệ thống quản lý nội bộ.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              placeholder="Ví dụ: ten@congty.com"
              className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="login-pass" className="mb-1.5 block text-sm font-medium text-slate-700">
              Mật khẩu
            </label>
            <div className="relative">
              <input
                id="login-pass"
                name="pass"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                placeholder="Nhập mật khẩu"
                className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50 disabled:text-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={loading}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Đang kiểm tra thông tin...</span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập</span>
              </>
            )}
          </button>

          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại Hồ sơ công ty</span>
            </button>
          ) : null}
        </form>
      </div>
    </div>
  );
}
