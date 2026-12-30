import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Pencil,
  StickyNote,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo } from 'react';
import type { ScheduleItem, ScheduleStatus } from '../types';
import { StatusBadge } from './StatusBadge';

interface ScheduleDetailViewProps {
  schedule: ScheduleItem;
  dateTag: { text: string; className: string } | null;
  togglingStatus: boolean;
  embedded?: boolean;
  onBack: () => void;
  onEdit: (item: ScheduleItem) => void;
  onDelete: (item: ScheduleItem) => void;
  onChangeStatus: (item: ScheduleItem, nextStatus: ScheduleStatus) => void;
}

const KNOWN_SCHEDULE_FIELDS = new Set([
  'id',
  'ngay',
  'cong_viec',
  'thong_tin',
  'ghi_chu',
  'trang_thai',
]);

const STATUS_OPTIONS: {
  value: ScheduleStatus;
  label: string;
  activeClass: string;
  idleClass: string;
}[] = [
  {
    value: 'Đang chờ',
    label: 'Đang chờ',
    activeClass: 'border-amber-300/35 bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/30',
    idleClass: 'border-white/20 bg-white/[0.04] text-sky-100/85 hover:bg-amber-400/24 hover:text-amber-100',
  },
  {
    value: 'Hoàn thành',
    label: 'Hoàn thành',
    activeClass: 'border-emerald-300/35 bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-300/30',
    idleClass:
      'border-white/20 bg-white/[0.04] text-sky-100/85 hover:bg-emerald-400/22 hover:text-emerald-100',
  },
  {
    value: 'Quá hạn/Hủy',
    label: 'Quá hạn/Hủy',
    activeClass: 'border-rose-300/35 bg-rose-400/22 text-rose-100 ring-1 ring-rose-300/30',
    idleClass: 'border-white/20 bg-white/[0.04] text-sky-100/85 hover:bg-rose-400/22 hover:text-rose-100',
  },
];

function formatDisplayDate(rawDate?: string): string {
  if (!rawDate) return '—';
  const match = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return rawDate;
}

function formatExtraValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function ScheduleDetailView({
  schedule,
  dateTag,
  togglingStatus,
  embedded = false,
  onBack,
  onEdit,
  onDelete,
  onChangeStatus,
}: ScheduleDetailViewProps) {
  const currentStatus = String(schedule.trang_thai || 'Đang chờ');
  const thongTin =
    schedule.thong_tin !== null && schedule.thong_tin !== undefined && schedule.thong_tin !== ''
      ? String(schedule.thong_tin)
      : '';

  const extraFields = useMemo(() => {
    return Object.entries(schedule).filter(([key]) => !KNOWN_SCHEDULE_FIELDS.has(key));
  }, [schedule]);

  return (
    <div
      className={
        embedded
          ? 'space-y-5 rounded-xl border border-white/20 bg-white/[0.06] p-5 shadow-lg shadow-slate-950/25 backdrop-blur-md sm:p-6'
          : 'space-y-6'
      }
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-4 border-b border-white/12 pb-5">
        <div
          className={`flex flex-wrap items-center gap-3 ${
            embedded ? 'justify-between lg:justify-end' : 'justify-between'
          }`}
        >
          <button
            type="button"
            onClick={onBack}
            className={`${
              embedded ? 'lg:hidden ' : ''
            }inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-1.5 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại danh sách</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(schedule)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-1.5 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Sửa lịch trình</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(schedule)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3.5 py-1.5 text-sm font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Xóa lịch trình</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100/75">
              <span className="font-mono font-medium tabular-nums">#{schedule.id}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono font-medium text-white/90 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-sky-200/80" aria-hidden="true" />
                <span>{formatDisplayDate(schedule.ngay)}</span>
              </span>
              {dateTag ? <span className={dateTag.className}>({dateTag.text})</span> : null}
            </div>
            {embedded ? (
              <h2 className="mt-1 whitespace-pre-line text-xl font-bold tracking-tight text-white sm:text-2xl">
                {schedule.cong_viec || '—'}
              </h2>
            ) : (
              <h1 className="mt-1 whitespace-pre-line text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {schedule.cong_viec || '—'}
              </h1>
            )}
          </div>
          <div className="self-start sm:self-center">
            <StatusBadge status={currentStatus} tone="dark" />
          </div>
        </div>
      </div>

      {/* Quick Status Switcher */}
      <section aria-labelledby="schedule-status-switch-heading">
        <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.04] p-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <h2
                id="schedule-status-switch-heading"
                className="text-sm font-semibold text-white"
              >
                Chuyển đổi trạng thái
              </h2>
              {togglingStatus ? (
                <Loader2 className="h-4 w-4 animate-spin text-sky-300" aria-hidden="true" />
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const isActive = currentStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={togglingStatus || isActive}
                    onClick={() => onChangeStatus(schedule, opt.value)}
                    aria-pressed={isActive}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:cursor-default whitespace-nowrap ${
                      isActive ? opt.activeClass : `${opt.idleClass} disabled:opacity-60`
                    }`}
                  >
                    {opt.value === 'Đang chờ' ? (
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : opt.value === 'Hoàn thành' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Thông tin chi tiết (Card 2 cột) */}
      <section aria-labelledby="schedule-detail-info-heading">
        <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.04]">
          <div className="border-b border-white/12 bg-white/[0.04] px-5 py-3.5">
            <h2
              id="schedule-detail-info-heading"
              className="text-sm font-semibold text-white"
            >
              Thông tin chi tiết
            </h2>
          </div>

          <dl className="grid grid-cols-1 divide-y divide-white/10 md:grid-cols-2 md:divide-y-0">
            <div className="px-5 py-4 md:border-b md:border-r md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Mã lịch trình (ID)</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                #{schedule.id}
              </dd>
            </div>

            <div className="px-5 py-4 md:border-b md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Trạng thái</dt>
              <dd className="mt-1.5">
                <StatusBadge status={currentStatus} tone="dark" />
              </dd>
            </div>

            <div className="px-5 py-4 md:col-span-2 md:border-b md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Ngày thực hiện</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2 font-mono text-sm font-medium text-white tabular-nums">
                <Calendar className="h-4 w-4 shrink-0 text-sky-200/80" aria-hidden="true" />
                <span>{formatDisplayDate(schedule.ngay)}</span>
                {dateTag ? (
                  <span className={`font-sans text-xs ${dateTag.className}`}>({dateTag.text})</span>
                ) : null}
              </dd>
            </div>

            <div className="px-5 py-4 md:col-span-2 md:border-b md:border-white/12">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-sky-100/75">
                <FileText className="h-3.5 w-3.5 text-sky-200/80" aria-hidden="true" />
                <span>Nội dung công việc</span>
              </dt>
              <dd className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-white/95">
                {schedule.cong_viec || '—'}
              </dd>
            </div>

            <div className="px-5 py-4 md:col-span-2 md:border-b md:border-white/12">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-sky-100/75">
                <FileText className="h-3.5 w-3.5 text-sky-200/80" aria-hidden="true" />
                <span>Thông tin chi tiết (thong_tin)</span>
              </dt>
              <dd className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-white/95">
                {thongTin || '—'}
              </dd>
            </div>

            <div className="px-5 py-4 md:col-span-2">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-sky-100/75">
                <StickyNote className="h-3.5 w-3.5 text-sky-200/80" aria-hidden="true" />
                <span>Ghi chú</span>
              </dt>
              <dd className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-white/90">
                {schedule.ghi_chu?.trim() || '—'}
              </dd>
            </div>

            {extraFields.map(([key, value], index) => (
              <div
                key={key}
                className={`px-5 py-4 md:border-t md:border-white/12 ${
                  index % 2 === 0 ? 'md:border-r' : ''
                }`}
              >
                <dt className="text-xs font-medium text-sky-100/75">{key}</dt>
                <dd className="mt-1 whitespace-pre-line text-sm font-medium text-white">
                  {formatExtraValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </div>
  );
}
