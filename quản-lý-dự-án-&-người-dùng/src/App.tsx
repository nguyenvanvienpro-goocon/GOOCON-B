import { CalendarDays, FolderKanban, LayoutDashboard, LogOut, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CompanyProfileTab } from './components/CompanyProfileTab';
import { DashboardTab } from './components/DashboardTab';
import { LoginScreen } from './components/LoginScreen';
import { ProjectsTab } from './components/ProjectsTab';
import { ScheduleTab } from './components/ScheduleTab';
import { ToastContainer } from './components/ToastContainer';
import { UsersTab } from './components/UsersTab';
import {
  clearAuthSession,
  fetchCompanyInfo,
  fetchCurrentProfile,
  getAccessToken,
  logoutSupabaseAuth,
  setUnauthorizedHandler,
  STORAGE_ACCESS_TOKEN_KEY,
} from './services/supabaseApi';
import type { AuthUser, ToastMessage, ToastType } from './types';
import { extractShortCompanyName } from './utils/company';
import { getDriveThumbnailFallback, normalizeCompanyImageUrl } from './utils/drive';

const DEFAULT_LOGO_PATH = '/assets/aistudio/logo_VG_6383fd03.jpg';

function BrandLogo({
  logoUrl,
  alt,
  className,
}: {
  logoUrl?: string | null;
  alt: string;
  className?: string;
}) {
  const primarySrc = useMemo(() => normalizeCompanyImageUrl(logoUrl), [logoUrl]);
  const fallbackDriveSrc = useMemo(() => getDriveThumbnailFallback(logoUrl), [logoUrl]);
  const [src, setSrc] = useState(primarySrc || DEFAULT_LOGO_PATH);

  useEffect(() => {
    setSrc(primarySrc || DEFAULT_LOGO_PATH);
  }, [primarySrc]);

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (fallbackDriveSrc && src !== fallbackDriveSrc) {
          setSrc(fallbackDriveSrc);
        } else if (src !== DEFAULT_LOGO_PATH) {
          setSrc(DEFAULT_LOGO_PATH);
        }
      }}
      className={className}
    />
  );
}

const STORAGE_USER_KEY = 'pm_supabase_user';

type ActiveTab = 'dashboard' | 'projects' | 'schedule' | 'users';

function readStoredUser(): AuthUser | null {
  try {
    const token = getAccessToken();
    const raw = localStorage.getItem(STORAGE_USER_KEY);
    if (!token || !raw) {
      if (raw) localStorage.removeItem(STORAGE_USER_KEY);
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.ho_va_ten === 'string') {
      if (parsed.trang_thai === 'Khóa') {
        localStorage.removeItem(STORAGE_USER_KEY);
        clearAuthSession();
        return null;
      }
      return {
        id: parsed.id,
        email: parsed.email,
        ho_va_ten: parsed.ho_va_ten,
        role:
          typeof parsed.role === 'string' && parsed.role.trim()
            ? parsed.role.trim().toLowerCase()
            : 'nhan_vien',
        trang_thai: parsed.trang_thai ?? 'Hoạt động',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => readStoredUser());
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [publicCompanyName, setPublicCompanyName] = useState('');
  const [publicCompanyLogoUrl, setPublicCompanyLogoUrl] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const normalizedRole =
    typeof currentUser?.role === 'string' ? currentUser.role.trim().toLowerCase() : '';
  const isAdmin = normalizedRole === 'admin';
  const canManageProjects = isAdmin;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastType, title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  const handleLoginSuccess = useCallback((user: AuthUser) => {
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
    setIsLoginOpen(false);
    setCurrentUser(user);
    setActiveTab('dashboard');
  }, []);

  const handleSyncCurrentUser = useCallback(
    (updatedUser: AuthUser) => {
      if (updatedUser.trang_thai === 'Khóa') {
        localStorage.removeItem(STORAGE_USER_KEY);
        clearAuthSession();
        setCurrentUser(null);
        notify('info', 'Phiên đăng nhập kết thúc', 'Tài khoản của bạn đã chuyển sang trạng thái khóa.');
        return;
      }
      setCurrentUser((prev) => {
        const merged: AuthUser = {
          ...prev,
          ...updatedUser,
          role: prev?.role ?? updatedUser.role ?? 'nhan_vien',
          email: prev?.email ?? updatedUser.email,
        };
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(merged));
        return merged;
      });
    },
    [notify]
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem(STORAGE_USER_KEY);
    void logoutSupabaseAuth();
    setIsLoginOpen(false);
    setCurrentUser(null);
    setActiveTab('dashboard');
    window.scrollTo({ top: 0, behavior: 'auto' });
    notify('info', 'Đã đăng xuất', 'Bạn đã đăng xuất khỏi hệ thống.');
  }, [notify]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      localStorage.removeItem(STORAGE_USER_KEY);
      clearAuthSession();
      setCurrentUser(null);
      setActiveTab('dashboard');
      notify('error', 'Phiên đăng nhập hết hạn', 'Vui lòng đăng nhập lại để tiếp tục.');
    });
    return () => setUnauthorizedHandler(null);
  }, [notify]);

  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_USER_KEY || event.key === STORAGE_ACCESS_TOKEN_KEY) {
        setCurrentUser(readStoredUser());
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    if (!isAdmin && activeTab === 'users') {
      setActiveTab('dashboard');
    }
  }, [isAdmin, activeTab]);

  // Load app brand name (short name from ten_cty) and logo (logo_url) from thong_tin_cty for both public and authenticated views.
  useEffect(() => {
    let cancelled = false;
    void fetchCompanyInfo()
      .then((info) => {
        if (cancelled || !info) return;
        const loadedName = extractShortCompanyName(info.ten_cty);
        if (loadedName) {
          setPublicCompanyName(loadedName);
        }
        setPublicCompanyLogoUrl(info.logo_url?.trim() || null);
      })
      .catch(() => {
        // Keep existing fallback values if branding cannot be fetched.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep browser tab title and favicon synced with thong_tin_cty.
  useEffect(() => {
    const trimmed = publicCompanyName.trim();
    if (trimmed) {
      document.title = trimmed;
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute('content', trimmed);
    }
  }, [publicCompanyName]);

  useEffect(() => {
    const iconHref = normalizeCompanyImageUrl(publicCompanyLogoUrl) || DEFAULT_LOGO_PATH;
    let iconLink = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.href = iconHref;
  }, [publicCompanyLogoUrl]);

  // Refresh the latest profile role & status from Supabase on app load so role changes apply immediately.
  const currentUserId = currentUser?.id ?? null;
  useEffect(() => {
    if (!currentUserId || !getAccessToken()) return;
    let cancelled = false;
    void fetchCurrentProfile(currentUserId)
      .then((freshProfile) => {
        if (cancelled || !freshProfile) return;
        if (freshProfile.trang_thai === 'Khóa') {
          localStorage.removeItem(STORAGE_USER_KEY);
          clearAuthSession();
          setCurrentUser(null);
          notify('info', 'Phiên đăng nhập kết thúc', 'Tài khoản của bạn đã chuyển sang trạng thái khóa.');
          return;
        }
        setCurrentUser((prev) => {
          if (!prev || prev.id !== freshProfile.id) return prev;
          const next: AuthUser = {
            ...prev,
            ho_va_ten: freshProfile.ho_va_ten,
            role: freshProfile.role,
            trang_thai: freshProfile.trang_thai,
          };
          localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {
        // Ignore transient profile refresh errors; 401 is handled globally.
      });
    return () => {
      cancelled = true;
    };
  }, [currentUserId, notify]);

  return (
    <>
      {!currentUser ? (
        <>
          <CompanyProfileTab
            isAdmin={false}
            onOpenLogin={() => setIsLoginOpen(true)}
            onCompanyNameLoaded={setPublicCompanyName}
            onCompanyLogoLoaded={setPublicCompanyLogoUrl}
            onNotify={notify}
          />
          {isLoginOpen ? (
            <LoginScreen
              onLoginSuccess={handleLoginSuccess}
              onNotify={notify}
              onClose={() => setIsLoginOpen(false)}
              brandName={publicCompanyName}
              logoUrl={publicCompanyLogoUrl}
            />
          ) : null}
        </>
      ) : (
        <div className="ocean-spotlight-canvas relative min-h-screen overflow-x-clip text-white">
          {/* Uniform Plane Area Light Illumination over Pure Black Canvas */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            {/* Broad flat softbox / Plane Area Light diffuser covering the entire viewport */}
            <div className="ocean-spotlight-beam absolute inset-0" />
            {/* Secondary full-width horizontal even fill layer (soft matte box falloff) */}
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.015)_0%,rgba(255,255,255,0.05)_22%,rgba(255,255,255,0.065)_50%,rgba(255,255,255,0.05)_78%,rgba(255,255,255,0.015)_100%)]" />
            {/* Subtle overhead plane emitter bar creating smooth soft studio glow */}
            <div className="absolute inset-x-0 top-0 h-[42vh] bg-[linear-gradient(180deg,rgba(255,255,255,0.085)_0%,rgba(255,255,255,0.035)_45%,transparent_100%)]" />
            {/* Delicate architectural grid matching cover-page fallback */}
            <div className="absolute inset-0 opacity-[0.045] [background-image:linear-gradient(to_right,rgba(255,255,255,0.45)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.45)_1px,transparent_1px)] [background-size:56px_56px]" />
          </div>

          <div className="relative z-10 min-h-screen">
            {/* Top Navigation Header (Transparent Cover-Page Glass) */}
            <header className="sticky top-0 z-40 border-b border-white/15 bg-black/60 shadow-lg shadow-black/40 backdrop-blur-xl">
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:gap-8 lg:px-8">
                {/* Zone 1: Brand Title */}
                <div className="flex min-w-0 items-center gap-2.5 shrink-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/40 bg-white/95 p-0.5 shadow-sm">
                    <BrandLogo
                      logoUrl={publicCompanyLogoUrl}
                      alt={publicCompanyName ? `Logo ${publicCompanyName}` : 'Logo công ty'}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <span
                    className="max-w-[180px] truncate text-base font-bold tracking-tight text-white drop-shadow-sm sm:max-w-[260px] sm:text-lg lg:max-w-[340px]"
                    title={publicCompanyName || undefined}
                  >
                    {publicCompanyName || 'Hệ thống quản lý'}
                  </span>
                </div>

                {/* Zone 2: Desktop Navigation Tabs */}
                <nav
                  aria-label="Điều hướng chính"
                  className="hidden md:flex items-center gap-1.5"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab('dashboard')}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 ${
                      activeTab === 'dashboard'
                        ? 'bg-white/18 text-white ring-1 ring-white/30 shadow-xs'
                        : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    <span>Tổng quan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('projects')}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 ${
                      activeTab === 'projects'
                        ? 'bg-white/18 text-white ring-1 ring-white/30 shadow-xs'
                        : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <FolderKanban className="h-4 w-4" aria-hidden="true" />
                    <span>Dự án</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('schedule')}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 ${
                      activeTab === 'schedule'
                        ? 'bg-white/18 text-white ring-1 ring-white/30 shadow-xs'
                        : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    <span>Lịch Trình</span>
                  </button>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 ${
                        activeTab === 'users'
                          ? 'bg-white/18 text-white ring-1 ring-white/30 shadow-xs'
                          : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Users className="h-4 w-4" aria-hidden="true" />
                      <span>Người dùng</span>
                    </button>
                  ) : null}
                </nav>

                {/* Zone 3: User Greeting & Logout */}
                <div className="flex items-center gap-3 shrink-0">
                  <p className="hidden text-sm text-sky-100/80 sm:block">
                    Xin chào,{' '}
                    <span className="font-semibold text-white">{currentUser.ho_va_ten}</span>
                  </p>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.07] px-3.5 py-1.5 text-sm font-medium text-white/95 transition-colors hover:border-rose-300/45 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>

              {/* Mobile Greeting + Tabs */}
              <div className="border-t border-white/12 bg-black/70 px-4 py-2.5 md:hidden">
                <p className="mb-2 text-xs text-sky-100/80 sm:hidden">
                  Xin chào,{' '}
                  <span className="font-semibold text-white">{currentUser.ho_va_ten}</span>
                </p>
                <nav
                  aria-label="Điều hướng di động"
                  className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab('dashboard')}
                    className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === 'dashboard'
                        ? 'bg-white/18 text-white shadow-sm ring-1 ring-white/30'
                        : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Tổng quan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('projects')}
                    className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === 'projects'
                        ? 'bg-white/18 text-white shadow-sm ring-1 ring-white/30'
                        : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <FolderKanban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Dự án</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('schedule')}
                    className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === 'schedule'
                        ? 'bg-white/18 text-white shadow-sm ring-1 ring-white/30'
                        : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Lịch trình</span>
                  </button>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        activeTab === 'users'
                          ? 'bg-white/18 text-white shadow-sm ring-1 ring-white/30'
                          : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Người dùng</span>
                    </button>
                  ) : null}
                </nav>
              </div>
            </header>

            {/* Main Workspace Content */}
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
              {activeTab === 'dashboard' ? (
                <DashboardTab
                  currentUser={currentUser}
                  canManageProjects={canManageProjects}
                  onNavigateToProjects={() => setActiveTab('projects')}
                  onNotify={notify}
                />
              ) : activeTab === 'schedule' ? (
                <ScheduleTab onNotify={notify} />
              ) : activeTab === 'users' && isAdmin ? (
                <UsersTab
                  currentUser={currentUser}
                  onSyncCurrentUser={handleSyncCurrentUser}
                  onNotify={notify}
                />
              ) : (
                <ProjectsTab
                  currentUser={currentUser}
                  onNotify={notify}
                  canManageProjects={canManageProjects}
                />
              )}
            </main>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
