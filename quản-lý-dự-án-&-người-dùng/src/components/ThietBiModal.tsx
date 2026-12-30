import { Loader2, RefreshCw, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import type { ProjectItem, ThietBiItem, ThietBiPayload } from '../types';

interface ThietBiModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialItem: ThietBiItem | null;
  projects: ProjectItem[];
  fixedProjectId?: string;
  suggestedStt?: number;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: ThietBiPayload, mode: 'create' | 'edit') => Promise<void>;
}

const UNIT_SUGGESTIONS = ['cái', 'bộ', 'chiếc', 'máy', 'hệ', 'tủ', 'cuộn', 'm', 'm²', 'm³'];

function generateThietBiId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `TB-${num}`;
}

export function ThietBiModal({
  open,
  mode,
  initialItem,
  projects,
  fixedProjectId,
  suggestedStt,
  submitting,
  onClose,
  onSubmit,
}: ThietBiModalProps) {
  const [id, setId] = useState('');
  const [stt, setStt] = useState('');
  const [duAnId, setDuAnId] = useState('');
  const [tenThietBi, setTenThietBi] = useState('');
  const [soLuong, setSoLuong] = useState('');
  const [donVi, setDonVi] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    if (mode === 'edit' && initialItem) {
      setId(initialItem.id);
      setStt(initialItem.stt != null ? String(initialItem.stt) : '');
      setDuAnId(fixedProjectId ?? initialItem.du_an_id ?? '');
      setTenThietBi(initialItem.ten_thiet_bi ?? '');
      setSoLuong(initialItem.so_luong != null ? String(initialItem.so_luong) : '');
      setDonVi(initialItem.don_vi ?? '');
      setGhiChu(initialItem.ghi_chu ?? '');
    } else {
      setId('');
      setStt(suggestedStt != null ? String(suggestedStt) : '');
      setDuAnId(fixedProjectId ?? '');
      setTenThietBi('');
      setSoLuong('1');
      setDonVi('');
      setGhiChu('');
    }
    setError(null);
  }, [open, mode, initialItem, fixedProjectId, suggestedStt]);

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
    const cleanName = tenThietBi.trim();
    if (!cleanName) {
      setError('Vui lòng nhập tên thiết bị.');
      return;
    }

    const sttRaw = stt.trim();
    let parsedStt: number | null = null;
    if (sttRaw) {
      const n = Number(sttRaw);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
        setError('STT phải là số nguyên không âm (VD: 1, 2, 3...).');
        return;
      }
      parsedStt = n;
    }

    const qtyRaw = soLuong.trim().replace(',', '.');
    let parsedQty: number | null = null;
    if (qtyRaw) {
      const n = Number(qtyRaw);
      if (!Number.isFinite(n) || n < 0) {
        setError('Số lượng phải là số hợp lệ (>= 0).');
        return;
      }
      parsedQty = Math.round(n * 10000) / 10000;
    }

    setError(null);
    const finalId = mode === 'create' ? id.trim() || generateThietBiId() : id;

    const payload: ThietBiPayload = {
      ...(mode === 'create' ? { id: finalId, ngay_tao: new Date().toISOString() } : {}),
      stt: parsedStt,
      du_an_id: fixedProjectId ?? (duAnId.trim() || null),
      ten_thiet_bi: cleanName,
      so_luong: parsedQty,
      don_vi: donVi.trim() || null,
      ghi_chu: ghiChu.trim() || null,
    };

    await onSubmit(payload, mode);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="thiet-bi-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="thiet-bi-modal-title" className="text-base font-semibold text-slate-900">
              {mode === 'create' ? 'Thêm thiết bị mới' : 'Chỉnh sửa thiết bị'}
            </h2>
            {fixedProjectId ? (
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                Dự án: {fixedProjectId}
                {mode === 'edit' && initialItem ? ` · Mã: ${initialItem.id}` : ''}
              </p>
            ) : null}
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

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="tb-stt" className="block text-xs font-semibold text-slate-700">
                  STT
                </label>
                <input
                  id="tb-stt"
                  type="number"
                  step="1"
                  min="0"
                  value={stt}
                  onChange={(e) => setStt(e.target.value)}
                  disabled={submitting}
                  placeholder="VD: 1"
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="tb-id" className="block text-xs font-semibold text-slate-700">
                  Mã thiết bị (ID)
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="tb-id"
                    type="text"
                    value={id}
                    onChange={(e) => setId(e.target.value)}
                    disabled={mode === 'edit' || submitting}
                    placeholder="Để trống để tự sinh (VD: TB-4821)"
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  {mode === 'create' ? (
                    <button
                      type="button"
                      onClick={() => setId(generateThietBiId())}
                      disabled={submitting}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tạo mã</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {!fixedProjectId ? (
              <div>
                <label htmlFor="tb-project" className="block text-xs font-semibold text-slate-700">
                  Thuộc dự án
                </label>
                <select
                  id="tb-project"
                  value={duAnId}
                  onChange={(e) => setDuAnId(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                >
                  <option value="">-- Không gắn dự án --</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.ten_du_an} ({p.id})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label htmlFor="tb-name" className="block text-xs font-semibold text-slate-700">
                Tên thiết bị <span className="text-rose-500">*</span>
              </label>
              <input
                id="tb-name"
                type="text"
                value={tenThietBi}
                onChange={(e) => setTenThietBi(e.target.value)}
                placeholder="VD: Máy lạnh inverter 2HP, Đèn LED âm trần..."
                disabled={submitting}
                className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tb-qty" className="block text-xs font-semibold text-slate-700">
                  Số lượng
                </label>
                <input
                  id="tb-qty"
                  type="number"
                  step="any"
                  min="0"
                  value={soLuong}
                  onChange={(e) => setSoLuong(e.target.value)}
                  placeholder="1"
                  disabled={submitting}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="tb-unit" className="block text-xs font-semibold text-slate-700">
                  Đơn vị
                </label>
                <input
                  id="tb-unit"
                  type="text"
                  list="tb-unit-suggestions"
                  value={donVi}
                  onChange={(e) => setDonVi(e.target.value)}
                  placeholder="VD: cái, bộ, chiếc..."
                  disabled={submitting}
                  className="mt-1.5 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
                <datalist id="tb-unit-suggestions">
                  {UNIT_SUGGESTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label htmlFor="tb-note" className="block text-xs font-semibold text-slate-700">
                Ghi chú
              </label>
              <textarea
                id="tb-note"
                rows={3}
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Thông số kỹ thuật, vị trí lắp đặt, bảo hành..."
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
              <span>{mode === 'create' ? 'Thêm thiết bị' : 'Lưu thay đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
