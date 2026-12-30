import { Loader2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { KhoiLuongChiTietItem, KhoiLuongChiTietPayload } from '../types';

interface QuantityModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  taskId: string;
  unit?: string | null;
  initialItem: KhoiLuongChiTietItem | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: KhoiLuongChiTietPayload, mode: 'create' | 'edit') => Promise<void>;
}

function generateQuantityId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `KL-${num}`;
}

export function QuantityModal({
  open,
  mode,
  taskId,
  unit,
  initialItem,
  submitting,
  onClose,
  onSubmit,
}: QuantityModalProps) {
  const [viTri, setViTri] = useState('');
  const [khoiLuong, setKhoiLuong] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    if (mode === 'edit' && initialItem) {
      setViTri(initialItem.vi_tri ?? '');
      setKhoiLuong(initialItem.khoi_luong != null ? String(initialItem.khoi_luong) : '');
      setGhiChu(initialItem.ghi_chu ?? '');
    } else {
      setViTri('');
      setKhoiLuong('');
      setGhiChu('');
    }
    setError(null);
  }, [open, mode, initialItem]);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPos = viTri.trim();
    if (!cleanPos) {
      setError('Vui lòng nhập vị trí.');
      return;
    }

    const numStr = khoiLuong.trim().replace(',', '.');
    const parsedVolume = numStr ? Number(numStr) : NaN;
    if (!Number.isFinite(parsedVolume)) {
      setError('Vui lòng nhập khối lượng hợp lệ.');
      return;
    }

    setError(null);
    const payload: KhoiLuongChiTietPayload = {
      ...(mode === 'create' ? { id: generateQuantityId() } : {}),
      cong_tac_id: taskId,
      vi_tri: cleanPos,
      khoi_luong: Math.round(parsedVolume * 10000) / 10000,
      ghi_chu: ghiChu.trim() || null,
    };

    await onSubmit(payload, mode);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quantity-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="quantity-modal-title" className="text-base font-semibold text-slate-900">
              {mode === 'create' ? 'Thêm dòng khối lượng' : 'Sửa dòng khối lượng'}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              Công tác: {taskId}
              {unit ? ` · Đơn vị: ${unit}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="qty-position"
                className="block text-xs font-semibold text-slate-700"
              >
                Vị trí <span className="text-rose-500">*</span>
              </label>
              <input
                id="qty-position"
                type="text"
                value={viTri}
                onChange={(e) => setViTri(e.target.value)}
                placeholder="VD: Dầm D1 (trục A-B), Cột C1, Phòng khách..."
                disabled={submitting}
                className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                autoFocus
              />
            </div>

            <div>
              <label
                htmlFor="qty-volume"
                className="block text-xs font-semibold text-slate-700"
              >
                Khối lượng {unit ? `(${unit})` : ''} <span className="text-rose-500">*</span>
              </label>
              <input
                id="qty-volume"
                type="number"
                step="any"
                value={khoiLuong}
                onChange={(e) => setKhoiLuong(e.target.value)}
                placeholder="0"
                disabled={submitting}
                className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="qty-note"
                className="block text-xs font-semibold text-slate-700"
              >
                Ghi chú
              </label>
              <textarea
                id="qty-note"
                rows={3}
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Ghi chú thêm..."
                disabled={submitting}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{mode === 'create' ? 'Thêm dòng' : 'Lưu thay đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
