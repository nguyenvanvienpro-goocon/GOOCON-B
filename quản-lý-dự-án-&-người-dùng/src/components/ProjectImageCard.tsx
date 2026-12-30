import { ExternalLink, Image as ImageIcon, Maximize2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ProjectImageItem } from '../types';
import { convertDriveLink, getDriveFallbackUrl, getOriginalDriveUrl } from '../utils/drive';

interface ProjectImageCardProps {
  item: ProjectImageItem;
  onPreview: (item: ProjectImageItem) => void;
  onDelete: (item: ProjectImageItem) => void;
}

function getCaption(item: ProjectImageItem): string {
  const candidate = item.ten_anh ?? (typeof item.tieu_de === 'string' ? item.tieu_de : '');
  if (candidate && candidate.trim()) return candidate.trim();
  return `Hình ảnh #${item.id}`;
}

function getNote(item: ProjectImageItem): string {
  const candidate = item.ghi_chu ?? (typeof item.mo_ta === 'string' ? item.mo_ta : '');
  return candidate ? candidate.trim() : '';
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function ProjectImageCard({ item, onPreview, onDelete }: ProjectImageCardProps) {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'failed'>('primary');

  const primaryUrl = convertDriveLink(item.url_anh);
  const fallbackUrl = getDriveFallbackUrl(item.url_anh);
  const originalUrl = getOriginalDriveUrl(item.url_anh);

  const imgSrc =
    stage === 'primary' ? primaryUrl : stage === 'fallback' ? fallbackUrl : '';

  const caption = getCaption(item);
  const note = getNote(item);
  const dateText = formatShortDate(
    (item.ngay_tao as string | null | undefined) ??
      (typeof item.created_at === 'string' ? item.created_at : null)
  );

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-white/20 bg-white/[0.04] transition-colors hover:border-white/45">
      <button
        type="button"
        onClick={() => onPreview(item)}
        aria-label={`Phóng to ${caption}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-white/[0.08] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70"
      >
        {imgSrc && stage !== 'failed' ? (
          <img
            src={imgSrc}
            alt={caption}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => {
              if (stage === 'primary' && fallbackUrl) {
                setStage('fallback');
              } else {
                setStage('failed');
              }
            }}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-white/[0.08] px-4 text-center text-sky-100/80">
            <ImageIcon className="h-7 w-7 text-sky-200/75" aria-hidden="true" />
            <span className="text-xs font-medium text-white/90">Không tải được ảnh xem trước</span>
            <span className="text-[11px] text-sky-200/75">
              Nhấn &quot;Mở file gốc&quot; để xem trực tiếp
            </span>
          </div>
        )}

        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950/65 text-white opacity-0 transition-opacity group-hover:opacity-100"
        >
          <Maximize2 className="h-4 w-4" />
        </span>
      </button>

      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h4 className="truncate text-sm font-semibold text-white" title={caption}>
              {caption}
            </h4>
            {dateText ? (
              <span className="shrink-0 font-mono text-[11px] text-sky-100/75 tabular-nums">
                {dateText}
              </span>
            ) : null}
          </div>
          {note ? (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-sky-100/75">{note}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 border-t border-white/12 pt-2.5">
          {originalUrl ? (
            <a
              href={originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-2.5 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Mở file gốc</span>
            </a>
          ) : (
            <span className="flex-1 text-xs text-sky-200/75">URL không hợp lệ</span>
          )}

          <button
            type="button"
            onClick={() => onDelete(item)}
            aria-label={`Xóa ${caption}`}
            className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border border-rose-300/30 bg-rose-400/15 px-2.5 py-1.5 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Xóa</span>
          </button>
        </div>
      </div>
    </div>
  );
}
