import {
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Images,
  Maximize2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CompletedProjectImageItem, CompletedProjectItem } from '../types';
import {
  getDriveThumbnailFallback,
  getOriginalDriveUrl,
  normalizeCompanyImageUrl,
} from '../utils/drive';

interface CompletedProjectModalProps {
  project: CompletedProjectItem | null;
  images: CompletedProjectImageItem[];
  onClose: () => void;
}

function ProjectGalleryImage({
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
        <Building2 className="h-9 w-9 text-slate-400/70" aria-hidden="true" />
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

export function CompletedProjectModal({
  project,
  images,
  onClose,
}: CompletedProjectModalProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    setLightboxIndex(null);
  }, [project?.id]);

  // Lock body scroll and handle Escape / Arrow keys (Lightbox consumes Escape before modal)
  useEffect(() => {
    if (!project) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (lightboxIndex !== null) {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setLightboxIndex(null);
        } else if (event.key === 'ArrowLeft' && images.length > 1) {
          setLightboxIndex((prev) =>
            prev === null ? null : (prev - 1 + images.length) % images.length
          );
        } else if (event.key === 'ArrowRight' && images.length > 1) {
          setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % images.length));
        }
        return;
      }
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [project, lightboxIndex, images.length, onClose]);

  if (!project) return null;

  const activeLightboxItem = lightboxIndex !== null ? images[lightboxIndex] ?? null : null;
  const description = project.thong_tin_du_an?.trim() || '';

  return (
    <>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="completed-project-modal-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            onClose();
          }
        }}
      >
        <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7 sm:py-5">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.18em] text-blue-700 uppercase">
                Dự án đã làm
              </p>
              <h2
                id="completed-project-modal-title"
                className="mt-1 text-xl font-bold tracking-tight text-slate-900 [text-wrap:balance] sm:text-2xl"
              >
                {project.ten_du_an}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết dự án"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-7 sm:py-7">
            {/* Giới thiệu dự án */}
            <section aria-labelledby="project-detail-intro-heading">
              <h3
                id="project-detail-intro-heading"
                className="text-sm font-semibold tracking-wide text-slate-900 uppercase"
              >
                Giới thiệu dự án
              </h3>
              {description ? (
                <p className="mt-3 max-w-[70ch] whitespace-pre-line text-sm leading-[1.8] text-slate-700 sm:text-base">
                  {description}
                </p>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  Thông tin chi tiết về dự án này đang được cập nhật.
                </p>
              )}
            </section>

            {/* Hình ảnh dự án */}
            <section
              aria-labelledby="project-detail-gallery-heading"
              className="mt-8 border-t border-slate-200 pt-7"
            >
              <div className="flex items-center justify-between gap-3">
                <h3
                  id="project-detail-gallery-heading"
                  className="text-sm font-semibold tracking-wide text-slate-900 uppercase"
                >
                  Hình ảnh dự án
                </h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {images.length} ảnh
                </span>
              </div>

              {images.length === 0 ? (
                <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
                  <Images className="h-9 w-9 text-slate-400" aria-hidden="true" />
                  <p className="mt-2.5 text-sm font-medium text-slate-700">
                    Chưa có hình ảnh cho dự án này
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Hình ảnh thực tế sẽ được cập nhật trong thời gian tới.
                  </p>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      aria-label={`Phóng to ảnh ${idx + 1} của ${project.ten_du_an}`}
                      className="group relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <ProjectGalleryImage
                        imageUrl={img.hinh_anh_url}
                        alt={`${project.ten_du_an} - hình ảnh ${idx + 1}`}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                      />
                      <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/75 text-white opacity-0 backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-100">
                        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-7">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>

      {/* Full-Screen Project Image Lightbox */}
      {activeLightboxItem && lightboxIndex !== null ? (
        <div
          className="fixed inset-0 z-[75] flex flex-col bg-slate-950/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to hình ảnh dự án"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setLightboxIndex(null);
            }
          }}
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4 px-4 py-3 text-white sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="font-mono text-sm tabular-nums text-slate-300 shrink-0">
                {lightboxIndex + 1} / {images.length}
              </span>
              <span className="truncate text-sm font-medium text-slate-200">
                {project.ten_du_an}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {getOriginalDriveUrl(activeLightboxItem.hinh_anh_url) ? (
                <a
                  href={getOriginalDriveUrl(activeLightboxItem.hinh_anh_url)}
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
            className="relative flex flex-1 items-center justify-center overflow-hidden px-4 pb-6 sm:px-14"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setLightboxIndex(null);
              }
            }}
          >
            {images.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex - 1 + images.length) % images.length)
                }
                aria-label="Ảnh trước"
                className="absolute left-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-slate-900/75 text-white transition-colors hover:bg-slate-800 sm:left-5 sm:h-12 sm:w-12"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </button>
            ) : null}

            <ProjectGalleryImage
              imageUrl={activeLightboxItem.hinh_anh_url}
              alt={`${project.ten_du_an} - ảnh ${lightboxIndex + 1}`}
              loading="eager"
              className="max-h-[82vh] max-w-full rounded-lg object-contain shadow-2xl"
            />

            {images.length > 1 ? (
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % images.length)}
                aria-label="Ảnh tiếp theo"
                className="absolute right-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-slate-900/75 text-white transition-colors hover:bg-slate-800 sm:right-5 sm:h-12 sm:w-12"
              >
                <ChevronRight className="h-6 w-6" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
