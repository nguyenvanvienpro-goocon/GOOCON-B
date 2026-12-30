import { AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { HoSoItem, HoSoPayload, ProjectItem } from '../types';

interface HoSoModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialHoSo?: HoSoItem | null;
  projects: ProjectItem[];
  fixedProjectId?: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: HoSoPayload, mode: 'create' | 'edit') => Promise<void>;
}

function generateHoSoId(): string {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `HS-${randomDigits}`;
}

function toDateTimeLocalValue(raw?: string | null): string {
  const date = raw ? new Date(raw) : new Date();
  const target = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  const hours = String(target.getHours()).padStart(2, '0');
  const minutes = String(target.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function HoSoModal({
  open,
  mode,
  initialHoSo,
  projects,
  fixedProjectId,
  submitting,
  onClose,
  onSubmit,
}: HoSoModalProps) {
  const [id, setId] = useState('');
  const [duAnId, setDuAnId] = useState('');
  const [tenHoSo, setTenHoSo] = useState('');
  const [urlHoSo, setUrlHoSo] = useState('');
  const [filePdf, setFilePdf] = useState('');
  const [ngayTaiLocal, setNgayTaiLocal] = useState(toDateTimeLocalValue());
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);

    if (mode === 'edit' && initialHoSo) {
      setId(initialHoSo.id);
      setDuAnId(fixedProjectId ?? initialHoSo.du_an_id ?? '');
      setTenHoSo(initialHoSo.ten_ho_so ?? '');
      setUrlHoSo(initialHoSo.url_ho_so ?? '');
      setFilePdf(initialHoSo.file_pdf ?? '');
      setNgayTaiLocal(toDateTimeLocalValue(initialHoSo.ngay_tai));
    } else {
      setId('');
      setDuAnId(fixedProjectId ?? '');
      setTenHoSo('');
      setUrlHoSo('');
      setFilePdf('');
      setNgayTaiLocal(toDateTimeLocalValue());
    }
  }, [open, mode, initialHoSo, fixedProjectId]);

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

  const hasCurrentProjectInList = !duAnId || projects.some((p) => p.id === duAnId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const trimmedName = tenHoSo.trim();
    if (!trimmedName) {
      setValidationError('Vui lòng nhập tên hồ sơ.');
      return;
    }

    const trimmedUrl = urlHoSo.trim();
    if (!trimmedUrl) {
      setValidationError('Vui lòng nhập đường dẫn hồ sơ (URL hoặc đường dẫn lưu trữ).');
      return;
    }

    const finalId = mode === 'create' ? id.trim() || generateHoSoId() : id;

    const payload: HoSoPayload = {
      id: finalId,
      du_an_id: duAnId.trim() ? duAnId.trim() : null,
      ten_ho_so: trimmedName,
      url_ho_so: trimmedUrl,
      file_pdf: filePdf.trim() ? filePdf.trim() : null,
    };

    if (ngayTaiLocal) {
      const parsed = new Date(ngayTaiLocal);
      if (!Number.isNaN(parsed.getTime())) {
        payload.ngay_tai = parsed.toISOString();
      }
    }

    await onSubmit(payload, mode);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hoso-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="hoso-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Thêm hồ sơ mới' : 'Chỉnh sửa hồ sơ'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6" noValidate>
          {validationError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          ) : null}

          <div>
            <label htmlFor="hoso-id" className="mb-1.5 block text-sm font-medium text-slate-700">
              Mã hồ sơ (ID)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="hoso-id"
                type="text"
                value={id}
                onChange={(e) => setId(e.target.value)}
                disabled={mode === 'edit' || submitting}
                placeholder="Để trống để tự sinh (VD: HS-4821)"
                className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              />
              {mode === 'create' ? (
                <button
                  type="button"
                  onClick={() => setId(generateHoSoId())}
                  disabled={submitting}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tạo mã</span>
                </button>
              ) : null}
            </div>
            {mode === 'create' ? (
              <p className="mt-1 text-xs text-slate-500">
                Nếu bỏ trống, hệ thống tự động tạo mã dạng <span className="font-mono">HS-XXXX</span>.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="hoso-project" className="mb-1.5 block text-sm font-medium text-slate-700">
              Thuộc dự án
            </label>
            <select
              id="hoso-project"
              value={duAnId}
              onChange={(e) => setDuAnId(e.target.value)}
              disabled={Boolean(fixedProjectId) || submitting}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-600"
            >
              <option value="">-- Không gắn dự án --</option>
              {!hasCurrentProjectInList ? (
                <option value={duAnId}>{duAnId}</option>
              ) : null}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.ten_du_an} ({p.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="hoso-name" className="mb-1.5 block text-sm font-medium text-slate-700">
              Tên hồ sơ <span className="text-rose-600">*</span>
            </label>
            <input
              id="hoso-name"
              type="text"
              value={tenHoSo}
              onChange={(e) => setTenHoSo(e.target.value)}
              disabled={submitting}
              placeholder="Ví dụ: Hồ sơ nghiệm thu giai đoạn 1"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="hoso-url" className="mb-1.5 block text-sm font-medium text-slate-700">
              Đường dẫn hồ sơ (URL) <span className="text-rose-600">*</span>
            </label>
            <input
              id="hoso-url"
              type="text"
              value={urlHoSo}
              onChange={(e) => setUrlHoSo(e.target.value)}
              disabled={submitting}
              placeholder="https://drive.google.com/... hoặc đường dẫn tài liệu"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="hoso-pdf" className="mb-1.5 block text-sm font-medium text-slate-700">
              File PDF (URL / đường dẫn)
            </label>
            <input
              id="hoso-pdf"
              type="text"
              value={filePdf}
              onChange={(e) => setFilePdf(e.target.value)}
              disabled={submitting}
              placeholder="https://drive.google.com/... hoặc đường dẫn file PDF"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="hoso-date" className="mb-1.5 block text-sm font-medium text-slate-700">
              Ngày tải lên
            </label>
            <input
              id="hoso-date"
              type="datetime-local"
              value={ngayTaiLocal}
              onChange={(e) => setNgayTaiLocal(e.target.value)}
              disabled={submitting}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>
                {submitting
                  ? 'Đang lưu...'
                  : mode === 'create'
                    ? 'Thêm hồ sơ'
                    : 'Lưu thay đổi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
