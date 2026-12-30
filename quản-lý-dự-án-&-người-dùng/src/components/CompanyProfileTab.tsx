import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LogIn,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchCompanyGallery,
  fetchCompanyInfo,
  fetchCompletedProjectImages,
  fetchCompletedProjects,
} from '../services/supabaseApi';
import type {
  CompanyGalleryItem,
  CompanyInfoItem,
  CompletedProjectImageItem,
  CompletedProjectItem,
  ToastType,
} from '../types';
import {
  getDriveThumbnailFallback,
  getOriginalDriveUrl,
  normalizeCompanyImageUrl,
} from '../utils/drive';
import { extractShortCompanyName } from '../utils/company';
import { CompanyProfileEditModal } from './CompanyProfileEditModal';
import { CompletedProjectModal } from './CompletedProjectModal';

interface CompanyProfileTabProps {
  isAdmin: boolean;
  onNotify: (type: ToastType, title: string, description?: string) => void;
  onOpenLogin?: () => void;
  onCompanyNameLoaded?: (name: string) => void;
  onCompanyLogoLoaded?: (logoUrl: string | null) => void;
}

const DEFAULT_LOGO_PATH = '/assets/aistudio/logo_VG_6383fd03.jpg';
const SLIDESHOW_INTERVAL_MS = 4000;

function shuffleItems<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}



function createShortExcerpt(text?: string | null, maxLength = 190): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[.,;:\s]+$/, '')}...`;
}

function sanitizeTelHref(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.replace(/[^+\d]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

function isValidEmail(raw?: string | null): boolean {
  if (!raw) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}

function CompanyLogo({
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

function ResilientCompanyImage({
  imageUrl,
  alt,
  className,
  loading = 'lazy',
}: {
  imageUrl: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
}) {
  const primarySrc = useMemo(() => normalizeCompanyImageUrl(imageUrl), [imageUrl]);
  const fallbackSrc = useMemo(() => getDriveThumbnailFallback(imageUrl), [imageUrl]);
  const [src, setSrc] = useState(primarySrc);
  const [failed, setFailed] = useState(!primarySrc);

  useEffect(() => {
    setSrc(primarySrc);
    setFailed(!primarySrc);
  }, [primarySrc]);

  if (failed || !src) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-blue-950 text-slate-300 ${className ?? ''}`}
      >
        <Building2 className="h-10 w-10 text-slate-400/70" aria-hidden="true" />
        <span className="mt-2 text-xs font-medium text-slate-400">
          Không thể tải hình ảnh
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        if (fallbackSrc && src !== fallbackSrc) {
          setSrc(fallbackSrc);
        } else {
          setFailed(true);
        }
      }}
      className={className}
    />
  );
}

export function CompanyProfileTab({
  isAdmin,
  onNotify,
  onOpenLogin,
  onCompanyNameLoaded,
  onCompanyLogoLoaded,
}: CompanyProfileTabProps) {
  const [companyInfo, setCompanyInfo] = useState<CompanyInfoItem | null>(null);
  const [gallery, setGallery] = useState<CompanyGalleryItem[]>([]);
  const [completedProjects, setCompletedProjects] = useState<CompletedProjectItem[]>([]);
  const [projectImages, setProjectImages] = useState<CompletedProjectImageItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [selectedProject, setSelectedProject] = useState<CompletedProjectItem | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editInitialTab, setEditInitialTab] = useState<'info' | 'gallery'>('info');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const [infoResult, galleryResult, projectsResult, projectImagesResult] =
      await Promise.allSettled([
        fetchCompanyInfo(),
        fetchCompanyGallery(),
        fetchCompletedProjects(),
        fetchCompletedProjectImages(),
      ]);

    const errorMessages: string[] = [];

    if (infoResult.status === 'fulfilled') {
      setCompanyInfo(infoResult.value);
      const loadedName = infoResult.value?.ten_cty?.trim();
      if (loadedName) {
        onCompanyNameLoaded?.(extractShortCompanyName(loadedName));
      }
      onCompanyLogoLoaded?.(infoResult.value?.logo_url?.trim() || null);
    } else {
      errorMessages.push(
        infoResult.reason instanceof Error
          ? infoResult.reason.message
          : 'Không thể tải thông tin công ty.'
      );
    }

    if (galleryResult.status === 'fulfilled') {
      const validImages = galleryResult.value.filter(
        (item) => typeof item.image_url === 'string' && item.image_url.trim().length > 0
      );
      setGallery(shuffleItems(validImages));
      setCurrentIndex(0);
    } else {
      errorMessages.push(
        galleryResult.reason instanceof Error
          ? galleryResult.reason.message
          : 'Không thể tải thư viện hình ảnh.'
      );
    }

    if (projectsResult.status === 'fulfilled') {
      setCompletedProjects(projectsResult.value);
    } else {
      errorMessages.push(
        projectsResult.reason instanceof Error
          ? projectsResult.reason.message
          : 'Không thể tải danh sách dự án đã làm.'
      );
    }

    if (projectImagesResult.status === 'fulfilled') {
      setProjectImages(
        projectImagesResult.value.filter(
          (item) =>
            typeof item.hinh_anh_url === 'string' && item.hinh_anh_url.trim().length > 0
        )
      );
    } else {
      errorMessages.push(
        projectImagesResult.reason instanceof Error
          ? projectImagesResult.reason.message
          : 'Không thể tải hình ảnh dự án đã làm.'
      );
    }

    if (errorMessages.length > 0) {
      setLoadError(errorMessages[0]);
    }
    setIsLoading(false);
  }, [onCompanyNameLoaded, onCompanyLogoLoaded]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Group project images by du_an_id for fast card lookup and modal display
  const imagesByProjectId = useMemo(() => {
    const map = new Map<string, CompletedProjectImageItem[]>();
    for (const img of projectImages) {
      if (!img.du_an_id) continue;
      const list = map.get(img.du_an_id);
      if (list) {
        list.push(img);
      } else {
        map.set(img.du_an_id, [img]);
      }
    }
    return map;
  }, [projectImages]);

  // Keep slide index within bounds when gallery changes
  useEffect(() => {
    if (gallery.length === 0) {
      setCurrentIndex(0);
      setLightboxIndex(null);
    } else if (currentIndex >= gallery.length) {
      setCurrentIndex(0);
    }
  }, [gallery.length, currentIndex]);

  // Auto-advance background slideshow every 4 seconds
  useEffect(() => {
    if (
      gallery.length <= 1 ||
      lightboxIndex !== null ||
      selectedProject !== null ||
      isEditOpen
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % gallery.length);
    }, SLIDESHOW_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [gallery.length, lightboxIndex, selectedProject, isEditOpen]);

  // Lightbox keyboard navigation (for Company Gallery Lightbox)
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
      } else if (event.key === 'ArrowLeft' && gallery.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + gallery.length) % gallery.length
        );
      } else if (event.key === 'ArrowRight' && gallery.length > 1) {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % gallery.length));
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxIndex, gallery.length]);

  const companyName = companyInfo?.ten_cty?.trim() || 'Hệ thống quản lý';
  const shortCompanyName = useMemo(
    () => extractShortCompanyName(companyInfo?.ten_cty) || 'Hệ thống quản lý',
    [companyInfo?.ten_cty]
  );
  const companyLogoUrl = companyInfo?.logo_url?.trim() || null;
  const fullIntro = companyInfo?.gioi_thieu?.trim() || '';
  const phoneHref = sanitizeTelHref(companyInfo?.sdt);
  const hasValidEmail = isValidEmail(companyInfo?.email);
  const activeLightboxItem = lightboxIndex !== null ? gallery[lightboxIndex] ?? null : null;
  const selectedProjectImages = useMemo(
    () => (selectedProject ? imagesByProjectId.get(selectedProject.id) ?? [] : []),
    [selectedProject, imagesByProjectId]
  );

  const openEditModal = (section: 'info' | 'gallery') => {
    if (!isAdmin) return;
    setEditInitialTab(section);
    setIsEditOpen(true);
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="relative min-h-screen text-slate-900">
      {/* Persistent Fixed Building Slideshow Backdrop (stays fixed while scrolling) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-slate-950"
      >
        {isLoading ? (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950">
            <div className="absolute inset-0 animate-pulse bg-[radial-gradient(circle_at_70%_35%,rgba(59,130,246,0.16),transparent_55%)]" />
          </div>
        ) : gallery.length > 0 ? (
          gallery.map((item, idx) => {
            const isActive = idx === currentIndex;
            return (
              <div
                key={item.id}
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                  isActive ? 'z-10 opacity-100' : 'z-0 opacity-0'
                }`}
              >
                <div
                  className={`h-full w-full ${
                    isActive && lightboxIndex === null && selectedProject === null
                      ? 'animate-hero-slow-zoom'
                      : ''
                  }`}
                >
                  <ResilientCompanyImage
                    imageUrl={item.image_url}
                    alt=""
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            );
          })
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950">
            <div className="absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,0.22)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.22)_1px,transparent_1px)] [background-size:56px_56px]" />
          </div>
        )}

        {/* Measured Gradient Scrim keeping building photos sharp and text crisp without tinted cards */}
        <div className="absolute inset-0 z-20 bg-gradient-to-b from-slate-950/48 via-slate-950/38 to-slate-950/62" />
      </div>

      {/* Scrollable Foreground Layer */}
      <div className="relative z-10 flex min-h-screen flex-col">
        {/* Public Top Header (scrolls naturally with page) */}
        {onOpenLogin ? (
          <header className="relative z-40 w-full border-b border-transparent bg-transparent">
            <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              {/* Left: Company Logo from logo_url + Company Name */}
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="flex min-w-0 items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/40 bg-white/95 p-0.5 shadow-xs">
                  <CompanyLogo
                    logoUrl={companyLogoUrl}
                    alt={`Logo ${companyName}`}
                    className="h-full w-full object-contain"
                  />
                </div>
                <span
                  className="truncate text-base font-bold tracking-tight text-white drop-shadow-sm sm:text-lg"
                  title={companyName}
                >
                  {shortCompanyName}
                </span>
              </button>

              {/* Center: Single-line Section Navigation (desktop) */}
              <nav
                aria-label="Điều hướng trang chủ"
                className="hidden md:flex items-center gap-1"
              >
                <button
                  type="button"
                  onClick={() => scrollToSection('company-about')}
                  className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg px-3.5 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/15 hover:text-white whitespace-nowrap"
                >
                  Giới thiệu
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('company-projects')}
                  className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg px-3.5 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/15 hover:text-white whitespace-nowrap"
                >
                  Dự án đã làm
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('company-contact')}
                  className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg px-3.5 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/15 hover:text-white whitespace-nowrap"
                >
                  Liên hệ
                </button>
              </nav>

              {/* Right: Prominent Login Button */}
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập</span>
              </button>
            </div>
          </header>
        ) : null}

        {/* Subtle error banner if one of the public tables failed to fetch */}
        {loadError && !isLoading ? (
          <div className="relative z-20 border-b border-amber-200 bg-amber-50/95 backdrop-blur-sm">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm text-amber-900 sm:px-6 lg:px-8">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Scrolling Content Sections */}
        <div className="relative z-20 mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-8 sm:gap-14 sm:px-6 sm:py-12 lg:px-8">
          {/* Giới thiệu chung */}
          <section
            id="company-about"
            aria-label="Giới thiệu công ty"
            className="scroll-mt-6 rounded-3xl border border-white/25 bg-transparent p-6 sm:p-10 lg:p-12"
          >
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-7">
                {isLoading ? (
                  <div className="space-y-3">
                    <div className="h-4 w-full animate-pulse rounded bg-white/20" />
                    <div className="h-4 w-11/12 animate-pulse rounded bg-white/20" />
                    <div className="h-4 w-4/5 animate-pulse rounded bg-white/15" />
                  </div>
                ) : fullIntro ? (
                  <p className="max-w-[68ch] whitespace-pre-line text-base font-medium leading-[1.8] text-white/95 drop-shadow-[0_1px_4px_rgba(15,23,42,0.85)] sm:text-[1.0625rem]">
                    {fullIntro}
                  </p>
                ) : (
                  <p className="max-w-[68ch] text-base leading-relaxed text-slate-200 drop-shadow-[0_1px_4px_rgba(15,23,42,0.85)]">
                    Thông tin giới thiệu công ty hiện đang được cập nhật.
                  </p>
                )}
              </div>

              <aside className="lg:col-span-5">
                <div className="rounded-2xl border border-white/25 bg-transparent p-6 sm:p-7">
                  <h3 className="text-sm font-bold tracking-wide text-white uppercase drop-shadow-sm">
                    Thông tin pháp nhân & liên hệ
                  </h3>
                  <dl className="mt-5 divide-y divide-white/15 text-sm">
                    <div className="flex items-start gap-3 py-3.5 first:pt-0">
                      <Building2
                        className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-200">Tên công ty</dt>
                        <dd className="mt-0.5 font-semibold text-white drop-shadow-sm">
                          {companyName}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3.5">
                      <UserCheck
                        className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-200">
                          Người đại diện
                        </dt>
                        <dd className="mt-0.5 font-semibold text-white drop-shadow-sm">
                          {companyInfo?.nguoi_dai_dien?.trim() || 'Đang cập nhật'}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3.5">
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-200">Địa chỉ</dt>
                        <dd className="mt-0.5 font-medium text-white/95 drop-shadow-sm">
                          {companyInfo?.dia_chi?.trim() || 'Đang cập nhật'}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3.5">
                      <Phone
                        className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-200">Điện thoại</dt>
                        <dd className="mt-0.5">
                          {phoneHref && companyInfo?.sdt ? (
                            <a
                              href={phoneHref}
                              className="font-semibold text-blue-200 underline-offset-4 transition-colors hover:text-white hover:underline"
                            >
                              {companyInfo.sdt.trim()}
                            </a>
                          ) : (
                            <span className="text-slate-300">Đang cập nhật</span>
                          )}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 py-3.5 last:pb-0">
                      <Mail
                        className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold text-slate-200">Email</dt>
                        <dd className="mt-0.5 break-all">
                          {hasValidEmail && companyInfo?.email ? (
                            <a
                              href={`mailto:${companyInfo.email.trim()}`}
                              className="font-semibold text-blue-200 underline-offset-4 transition-colors hover:text-white hover:underline"
                            >
                              {companyInfo.email.trim()}
                            </a>
                          ) : (
                            <span className="text-slate-300">Đang cập nhật</span>
                          )}
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>
              </aside>
            </div>
          </section>

          {/* Dự án đã làm */}
          <section
            id="company-projects"
            aria-label="Dự án đã làm"
            className="scroll-mt-6 rounded-3xl border border-white/25 bg-transparent p-6 sm:p-10 lg:p-12"
          >
            {!isLoading && completedProjects.length > 0 ? (
              <div className="mb-6">
                <p className="text-base font-semibold tracking-wide text-white drop-shadow-sm">
                  Dự án tiêu biểu
                </p>
              </div>
            ) : null}

            {isLoading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((slot) => (
                  <div
                    key={slot}
                    className="overflow-hidden rounded-2xl border border-white/20 bg-transparent"
                  >
                    <div className="aspect-[16/10] animate-pulse bg-white/15" />
                    <div className="space-y-2.5 p-5">
                      <div className="h-5 w-2/3 animate-pulse rounded bg-white/20" />
                      <div className="h-3.5 w-full animate-pulse rounded bg-white/15" />
                      <div className="h-3.5 w-4/5 animate-pulse rounded bg-white/15" />
                    </div>
                  </div>
                ))}
              </div>
            ) : completedProjects.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/30 bg-transparent px-6 py-16 text-center">
                <Building2 className="h-10 w-10 text-slate-200" aria-hidden="true" />
                <p className="mt-3 text-base font-semibold text-white">
                  Danh sách dự án đang được cập nhật
                </p>
                <p className="mt-1 max-w-md text-sm text-slate-200">
                  Các công trình và dự án tiêu biểu của chúng tôi sẽ sớm được giới thiệu tại
                  đây.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {completedProjects.map((project) => {
                  const matchedImages = imagesByProjectId.get(project.id) ?? [];
                  const coverImage = matchedImages[0] ?? null;
                  const snippet = createShortExcerpt(project.thong_tin_du_an, 120);

                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => setSelectedProject(project)}
                      className="group/project flex h-full flex-col overflow-hidden rounded-2xl border border-white/25 bg-transparent text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900/70">
                        {coverImage ? (
                          <ResilientCompanyImage
                            imageUrl={coverImage.hinh_anh_url}
                            alt={project.ten_du_an}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover/project:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800/80 via-slate-900/80 to-blue-950/80 text-slate-300">
                            <Building2
                              className="h-10 w-10 text-slate-300/75"
                              aria-hidden="true"
                            />
                            <span className="mt-2 text-xs font-medium tracking-wide text-slate-300">
                              Đang cập nhật hình ảnh
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col p-5">
                        <h3 className="text-lg font-bold tracking-tight text-white drop-shadow-sm transition-colors group-hover/project:text-blue-200">
                          {project.ten_du_an}
                        </h3>
                        <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-slate-100/90 drop-shadow-sm">
                          {snippet ||
                            'Nhấn để xem thông tin chi tiết và hình ảnh thực tế của dự án.'}
                        </p>

                        <div className="mt-5 flex items-center justify-end border-t border-white/15 pt-3.5 text-sm">
                          <span className="inline-flex items-center gap-1 font-semibold text-blue-200 transition-colors group-hover/project:text-white">
                            <span>Xem chi tiết</span>
                            <ArrowUpRight
                              className="h-4 w-4 transition-transform group-hover/project:translate-x-0.5 group-hover/project:-translate-y-0.5"
                              aria-hidden="true"
                            />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

        </div>

        {/* Footer / Liên hệ */}
        <footer
          id="company-contact"
          aria-labelledby="company-contact-heading"
          className="relative z-20 mt-auto scroll-mt-6 border-t border-white/20 bg-transparent text-slate-100 drop-shadow-[0_1px_3px_rgba(15,23,42,0.85)]"
        >
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
                    <CompanyLogo
                      logoUrl={companyLogoUrl}
                      alt={`Logo ${companyName}`}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <span className="text-lg font-bold tracking-tight text-white">
                    {companyName}
                  </span>
                </div>
                {companyInfo?.nguoi_dai_dien?.trim() ? (
                  <p className="mt-4 text-sm text-slate-400">
                    Người đại diện:{' '}
                    <span className="font-medium text-slate-200">
                      {companyInfo.nguoi_dai_dien.trim()}
                    </span>
                  </p>
                ) : null}
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-300">
                  Liên hệ trực tiếp với chúng tôi để trao đổi về dự án, hợp tác thi công
                  hoặc thông tin doanh nghiệp.
                </p>
              </div>

              <div className="md:col-span-5">
                <h2
                  id="company-contact-heading"
                  className="text-sm font-semibold tracking-wider text-white uppercase"
                >
                  Thông tin liên hệ
                </h2>
                <ul className="mt-4 space-y-3.5 text-sm">
                  <li className="flex items-start gap-3">
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0 text-blue-400"
                      aria-hidden="true"
                    />
                    <span className="text-slate-200">
                      {companyInfo?.dia_chi?.trim() || 'Đang cập nhật địa chỉ'}
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <Phone
                      className="mt-0.5 h-4 w-4 shrink-0 text-blue-400"
                      aria-hidden="true"
                    />
                    {phoneHref && companyInfo?.sdt ? (
                      <a
                        href={phoneHref}
                        className="text-slate-200 underline-offset-4 transition-colors hover:text-white hover:underline"
                      >
                        {companyInfo.sdt.trim()}
                      </a>
                    ) : (
                      <span className="text-slate-400">Đang cập nhật số điện thoại</span>
                    )}
                  </li>
                  <li className="flex items-start gap-3">
                    <Mail
                      className="mt-0.5 h-4 w-4 shrink-0 text-blue-400"
                      aria-hidden="true"
                    />
                    {hasValidEmail && companyInfo?.email ? (
                      <a
                        href={`mailto:${companyInfo.email.trim()}`}
                        className="break-all text-slate-200 underline-offset-4 transition-colors hover:text-white hover:underline"
                      >
                        {companyInfo.email.trim()}
                      </a>
                    ) : (
                      <span className="text-slate-400">Đang cập nhật email</span>
                    )}
                  </li>
                </ul>
              </div>

              <div className="md:col-span-2">
                <h3 className="text-sm font-semibold tracking-wider text-white uppercase">
                  Điều hướng
                </h3>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('company-about')}
                      className="transition-colors hover:text-white"
                    >
                      Giới thiệu chung
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('company-projects')}
                      className="transition-colors hover:text-white"
                    >
                      Dự án đã làm
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => scrollToSection('company-contact')}
                      className="transition-colors hover:text-white"
                    >
                      Liên hệ
                    </button>
                  </li>
                  {onOpenLogin ? (
                    <li>
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="transition-colors hover:text-white"
                      >
                        Đăng nhập nội bộ
                      </button>
                    </li>
                  ) : null}
                  {isAdmin ? (
                    <li>
                      <button
                        type="button"
                        onClick={() => openEditModal('info')}
                        className="transition-colors hover:text-white"
                      >
                        Chỉnh sửa hồ sơ
                      </button>
                    </li>
                  ) : null}
                </ul>
              </div>
            </div>

            <div className="mt-12 flex flex-col items-start justify-between gap-2 border-t border-white/15 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
              <p>
                © {new Date().getFullYear()} {companyName}. Bảo lưu mọi quyền.
              </p>
              {phoneHref && hasValidEmail && companyInfo?.sdt && companyInfo?.email ? (
                <div className="flex flex-wrap items-center gap-4">
                  <a href={phoneHref} className="hover:text-white">
                    Gọi ngay
                  </a>
                  <a href={`mailto:${companyInfo.email.trim()}`} className="hover:text-white">
                    Gửi email
                  </a>
                </div>
              ) : null}
            </div>
          </div>
        </footer>
      </div>

      {/* Completed Project Detail Modal */}
      <CompletedProjectModal
        project={selectedProject}
        images={selectedProjectImages}
        onClose={() => setSelectedProject(null)}
      />

      {/* Full-Screen Company Gallery Lightbox */}
      {activeLightboxItem && lightboxIndex !== null ? (
        <div
          className="fixed inset-0 z-[70] flex flex-col bg-slate-950/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh toàn màn hình"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setLightboxIndex(null);
            }
          }}
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4 px-4 py-3 text-white sm:px-6">
            <span className="font-mono text-sm tabular-nums text-slate-300">
              {lightboxIndex + 1} / {gallery.length}
            </span>
            <div className="flex items-center gap-2">
              {getOriginalDriveUrl(activeLightboxItem.image_url) ? (
                <a
                  href={getOriginalDriveUrl(activeLightboxItem.image_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Mở ảnh gốc</span>
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Đóng xem ảnh toàn màn hình"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Center Image */}
          <div
            className="relative flex flex-1 items-center justify-center overflow-hidden px-4 pb-4 sm:px-14"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setLightboxIndex(null);
              }
            }}
          >
            {gallery.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex - 1 + gallery.length) % gallery.length)
                }
                aria-label="Ảnh trước"
                className="absolute left-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-slate-900/75 text-white transition-colors hover:bg-slate-800 sm:left-5 sm:h-12 sm:w-12"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </button>
            ) : null}

            <ResilientCompanyImage
              imageUrl={activeLightboxItem.image_url}
              alt={activeLightboxItem.mo_ta?.trim() || `${companyName} - ảnh phóng to`}
              loading="eager"
              className="max-h-[78vh] max-w-full rounded-lg object-contain shadow-2xl"
            />

            {gallery.length > 1 ? (
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % gallery.length)}
                aria-label="Ảnh tiếp theo"
                className="absolute right-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-slate-900/75 text-white transition-colors hover:bg-slate-800 sm:right-5 sm:h-12 sm:w-12"
              >
                <ChevronRight className="h-6 w-6" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Caption */}
          {activeLightboxItem.mo_ta?.trim() ? (
            <div className="border-t border-white/10 px-4 py-3.5 text-center sm:px-6">
              <p className="mx-auto max-w-3xl text-sm text-slate-200">
                {activeLightboxItem.mo_ta.trim()}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Admin-only Edit Modal */}
      {isAdmin ? (
        <CompanyProfileEditModal
          isOpen={isEditOpen}
          isAdmin={isAdmin}
          initialTab={editInitialTab}
          companyInfo={companyInfo}
          gallery={gallery}
          onClose={() => setIsEditOpen(false)}
          onCompanyInfoSaved={(saved) => {
            setCompanyInfo(saved);
            onCompanyLogoLoaded?.(saved.logo_url?.trim() || null);
            if (saved.ten_cty?.trim()) {
              onCompanyNameLoaded?.(extractShortCompanyName(saved.ten_cty));
            }
          }}
          onGalleryItemAdded={(added) => {
            setGallery((prev) => [...prev, added]);
          }}
          onGalleryItemDeleted={(deletedId) => {
            setGallery((prev) => prev.filter((item) => item.id !== deletedId));
          }}
          onNotify={onNotify}
        />
      ) : null}
    </div>
  );
}
