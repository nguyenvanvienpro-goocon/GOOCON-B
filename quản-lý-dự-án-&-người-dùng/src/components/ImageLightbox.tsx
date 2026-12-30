import { ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ProjectImageItem } from '../types';
import { convertDriveLink, getDriveFallbackUrl, getOriginalDriveUrl } from '../utils/drive';

interface ImageLightboxProps {
  images: ProjectImageItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
  onDelete: (item: ProjectImageItem) => void;
}

export function ImageLightbox({
  images,
  activeIndex,
  onClose,
  onChangeIndex,
  onDelete,
}: ImageLightboxProps) {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'failed'>('primary');

  const item =
    activeIndex !== null && activeIndex >= 0 && activeIndex < images.length
      ? images[activeIndex]
      : null;

  useEffect(() => {
    setStage('primary');
  }, [item?.id, item?.url_anh]);

  useEffect(() => {
    if (activeIndex === null || !item) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && images.length > 1) {
        onChangeIndex((activeIndex - 1 + images.length) % images.length);
      } else if (event.key === 'ArrowRight' && images.length > 1) {
        onChangeIndex((activeIndex + 1) % images.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, images.length, item, onClose, onChangeIndex]);

  if (activeIndex === null || !item) return null;

  const primaryUrl = convertDriveLink(item.url_anh);
  const fallbackUrl = getDriveFallbackUrl(item.url_anh);
  const originalUrl = getOriginalDriveUrl(item.url_anh);
  const imgSrc =
    stage === 'primary' ? primaryUrl : stage === 'fallback' ? fallbackUrl : '';

  const caption =
    (item.ten_anh && item.ten_anh.trim()) ||
    (typeof item.tieu_de === 'string' && item.tieu_de.trim()) ||
    `Hình ảnh #${item.id}`;
  const note =
    (item.ghi_chu && item.ghi_chu.trim()) ||
    (typeof item.mo_ta === 'string' && item.mo_ta.trim()) ||
    '';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/92 p-4 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={caption}
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="flex items-center justify-between gap-4 pb-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold sm:text-base">{caption}</h3>
          <p className="font-mono text-xs text-slate-300 tabular-nums">
            {activeIndex + 1} / {images.length}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {originalUrl ? (
            <a
              href={originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Mở file gốc trên Drive</span>
              <span className="sm:hidden">Mở Drive</span>
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => onDelete(item)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-rose-600/90 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-600 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Xóa</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {images.length > 1 ? (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex - 1 + images.length) % images.length)}
            aria-label="Ảnh trước"
            className="absolute left-0 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-slate-900/70 text-white transition-colors hover:bg-slate-800 sm:left-2"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        ) : null}

        {imgSrc && stage !== 'failed' ? (
          <img
            src={imgSrc}
            alt={caption}
            referrerPolicy="no-referrer"
            onError={() => {
              if (stage === 'primary' && fallbackUrl) {
                setStage('fallback');
              } else {
                setStage('failed');
              }
            }}
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-8 text-center text-slate-200">
            <ImageIcon className="h-10 w-10 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-medium">Không thể hiển thị ảnh trực tiếp</p>
            {originalUrl ? (
              <a
                href={originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mở file gốc trên Drive</span>
              </a>
            ) : null}
          </div>
        )}

        {images.length > 1 ? (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex + 1) % images.length)}
            aria-label="Ảnh tiếp theo"
            className="absolute right-0 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-slate-900/70 text-white transition-colors hover:bg-slate-800 sm:right-2"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        ) : null}
      </div>

      {/* Caption Footer */}
      {note ? (
        <div
          className="mx-auto mt-3 max-w-2xl text-center text-xs leading-relaxed text-slate-300 sm:text-sm"
          onClick={(e) => e.stopPropagation()}
        >
          {note}
        </div>
      ) : null}
    </div>
  );
}
