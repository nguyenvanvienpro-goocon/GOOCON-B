import { AlertCircle, Loader2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { FileManagerItem, FileManagerPayload, ProjectItem } from '../types';

interface FileManagerModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialFile?: FileManagerItem | null;
  projects: ProjectItem[];
  fixedProjectId?: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: FileManagerPayload, mode: 'create' | 'edit') => Promise<void>;
}

function toDateTimeLocalValue(raw?: string): string {
  const date = raw ? new Date(raw) : new Date();
  const target = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  const hours = String(target.getHours()).padStart(2, '0');
  const minutes = String(target.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function FileManagerModal({
  open,
  mode,
  initialFile,
  projects,
  fixedProjectId,
  submitting,
  onClose,
  onSubmit,
}: FileManagerModalProps) {
  const [duAnId, setDuAnId] = useState('');
  const [tenFile, setTenFile] = useState('');
  const [duongDan, setDuongDan] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [ngayTaoLocal, setNgayTaoLocal] = useState(toDateTimeLocalValue());
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);

    if (mode === 'edit' && initialFile) {
      setDuAnId(fixedProjectId ?? initialFile.du_an_id ?? '');
      setTenFile(initialFile.ten_file ?? '');
      setDuongDan(initialFile.duong_dan ?? '');
      setGhiChu(initialFile.ghi_chu ?? '');
      setNgayTaoLocal(toDateTimeLocalValue(initialFile.ngay_tao));
    } else {
      setDuAnId(fixedProjectId ?? '');
      setTenFile('');
      setDuongDan('');
      setGhiChu('');
      setNgayTaoLocal(toDateTimeLocalValue());
    }
  }, [open, mode, initialFile, fixedProjectId]);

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

    const trimmedName = tenFile.trim();
    if (!trimmedName) {
      setValidationError('Vui lòng nhập tên file hoặc tài liệu.');
      return;
    }

    const trimmedPath = duongDan.trim();
    if (!trimmedPath) {
      setValidationError('Vui lòng nhập đường dẫn (URL hoặc đường dẫn lưu trữ).');
      return;
    }

    const payload: FileManagerPayload = {
      du_an_id: duAnId.trim() ? duAnId.trim() : null,
      ten_file: trimmedName,
      duong_dan: trimmedPath,
      ghi_chu: ghiChu.trim(),
    };

    if (ngayTaoLocal) {
      const parsed = new Date(ngayTaoLocal);
      if (!Number.isNaN(parsed.getTime())) {
        payload.ngay_tao = parsed.toISOString();
      }
    }

    await onSubmit(payload, mode);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="file-modal-title" className="text-base font-semibold text-slate-900">
            {mode === 'create' ? 'Thêm file mới' : 'Chỉnh sửa thông tin file'}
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

          {mode === 'edit' && initialFile ? (
            <div>
              <label htmlFor="file-id" className="mb-1.5 block text-sm font-medium text-slate-700">
                Mã file (ID)
              </label>
              <input
                id="file-id"
                type="text"
                value={String(initialFile.id)}
                disabled
                className="w-full min-h-[42px] cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-500 tabular-nums"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="file-project" className="mb-1.5 block text-sm font-medium text-slate-700">
              Thuộc dự án
            </label>
            <select
              id="file-project"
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
            <label htmlFor="file-name" className="mb-1.5 block text-sm font-medium text-slate-700">
              Tên file <span className="text-rose-600">*</span>
            </label>
            <input
              id="file-name"
              type="text"
              value={tenFile}
              onChange={(e) => setTenFile(e.target.value)}
              disabled={submitting}
              placeholder="Ví dụ: Bao_cao_tien_do_T12.pdf"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="file-path" className="mb-1.5 block text-sm font-medium text-slate-700">
              Đường dẫn <span className="text-rose-600">*</span>
            </label>
            <input
              id="file-path"
              type="text"
              value={duongDan}
              onChange={(e) => setDuongDan(e.target.value)}
              disabled={submitting}
              placeholder="https://drive.google.com/... hoặc D:\\TaiLieu\\file.pdf"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
            <p className="mt-1 text-xs text-slate-500">
              Hỗ trợ liên kết web (<span className="font-mono">http://</span>,{' '}
              <span className="font-mono">https://</span>) hoặc đường dẫn thư mục nội bộ.
            </p>
          </div>

          <div>
            <label htmlFor="file-created-at" className="mb-1.5 block text-sm font-medium text-slate-700">
              Ngày tạo
            </label>
            <input
              id="file-created-at"
              type="datetime-local"
              value={ngayTaoLocal}
              onChange={(e) => setNgayTaoLocal(e.target.value)}
              disabled={submitting}
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="file-note" className="mb-1.5 block text-sm font-medium text-slate-700">
              Ghi chú
            </label>
            <textarea
              id="file-note"
              rows={3}
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              disabled={submitting}
              placeholder="Thêm mô tả hoặc ghi chú về file (nếu có)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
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
                    ? 'Thêm file'
                    : 'Lưu thay đổi'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
