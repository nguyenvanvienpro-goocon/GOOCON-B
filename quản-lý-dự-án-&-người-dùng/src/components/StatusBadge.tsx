import { CheckCircle2, CircleDashed, Clock, Lock, ShieldCheck, XCircle } from 'lucide-react';

interface StatusBadgeProps {
  status: string;
  tone?: 'light' | 'dark';
}

export function StatusBadge({ status, tone = 'light' }: StatusBadgeProps) {
  const isDark = tone === 'dark';

  switch (status) {
    case 'Hoàn thành':
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            isDark
              ? 'border-emerald-300/35 bg-emerald-400/20 text-emerald-100'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Đang triển khai':
    case 'Đang làm':
    case 'Đang chờ':
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            isDark
              ? 'border-amber-300/35 bg-amber-400/20 text-amber-100'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Chưa triển khai':
    case 'Chưa làm':
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            isDark
              ? 'border-white/25 bg-white/10 text-sky-100'
              : 'border-slate-200 bg-slate-100 text-slate-700'
          }`}
        >
          <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Hoạt động':
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            isDark
              ? 'border-emerald-300/35 bg-emerald-400/20 text-emerald-100'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Quá hạn/Hủy':
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            isDark
              ? 'border-rose-300/35 bg-rose-400/20 text-rose-100'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Khóa':
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            isDark
              ? 'border-rose-300/35 bg-rose-400/20 text-rose-100'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
            isDark
              ? 'border-white/25 bg-white/10 text-sky-100'
              : 'border-slate-200 bg-slate-100 text-slate-700'
          }`}
        >
          <span>{status || 'Không xác định'}</span>
        </span>
      );
  }
}
