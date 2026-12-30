import { AlertCircle, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { ProjectImagePayload, ProjectItem } from '../types';
import { convertDriveLink, getDriveFallbackUrl, isSafeHttpUrl } from '../utils/drive';

interface ProjectImageModalProps {
  open: boolean;
  project: ProjectItem;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: ProjectImagePayload) => Promise<void>;
}

export function ProjectImageModal({
  open,
  project,
  submitting,
  onClose,
  onSubmit,
}: ProjectImageModalProps) {
  const [urlAnh, setUrlAnh] = useState('');
  const [tenAnh, setTenAnh] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [previewStage, setPreviewStage] = useState<'primary' | 'fallback' | 'failed'>('primary');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrlAnh('');
    setTenAnh('');
    setGhiChu('');
    setPreviewStage('primary');
    setValidationError(null);
  }, [open, project.id]);

  useEffect(() => {
    setPreviewStage('primary');
  }, [urlAnh]);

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

  const primaryPreview = convertDriveLink(urlAnh);
  const fallbackPreview = getDriveFallbackUrl(urlAnh);
  const activePreviewUrl =
    previewStage === 'primary'
      ? primaryPreview
      : previewStage === 'fallback'
        ? fallbackPreview
        : '';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const trimmedUrl = urlAnh.trim();
    if (!trimmedUrl) {
      setValidationError('Vui lòng nhập đường dẫn hình ảnh hoặc Google Drive.');
      return;
    }

    if (!isSafeHttpUrl(trimmedUrl)) {
      setValidationError('Đường dẫn phải bắt đầu bằng http:// hoặc https://.');
      return;
    }

    const payload: ProjectImagePayload = {
      du_an_id: project.id,
      url_anh: trimmedUrl,
    };

    const trimmedTitle = tenAnh.trim();
    const trimmedNote = ghiChu.trim();
    if (trimmedTitle) payload.ten_anh = trimmedTitle;
    if (trimmedNote) payload.ghi_chu = trimmedNote;

    await onSubmit(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-image-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="project-image-modal-title" className="text-base font-semibold text-slate-900">
            Thêm hình ảnh / bản vẽ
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
            <label
              htmlFor="image-project-id"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Thuộc dự án (tự động gán)
            </label>
            <input
              id="image-project-id"
              type="text"
              value={`${project.ten_du_an} (${project.id})`}
              disabled
              className="w-full min-h-[42px] cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-600"
            />
          </div>

          <div>
            <label htmlFor="image-url" className="mb-1.5 block text-sm font-medium text-slate-700">
              Link Google Drive hoặc URL ảnh <span className="text-rose-600">*</span>
            </label>
            <input
              id="image-url"
              type="text"
              value={urlAnh}
              onChange={(e) => setUrlAnh(e.target.value)}
              disabled={submitting}
              placeholder="https://drive.google.com/file/d/.../view"
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
            <p className="mt-1 text-xs text-slate-500">
              Đảm bảo file trên Drive đã bật quyền &quot;Bất kỳ ai có đường liên kết đều có thể xem&quot;.
            </p>
          </div>

          {/* Live Preview */}
          {urlAnh.trim() && isSafeHttpUrl(urlAnh) ? (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              <div className="flex aspect-video w-full items-center justify-center overflow-hidden">
                {activePreviewUrl && previewStage !== 'failed' ? (
                  <img
                    src={activePreviewUrl}
                    alt={tenAnh.trim() || 'Xem trước hình ảnh'}
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (previewStage === 'primary' && fallbackPreview) {
                        setPreviewStage('fallback');
                      } else {
                        setPreviewStage('failed');
                      }
                    }}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1.5 px-4 text-center text-slate-500">
                    <ImageIcon className="h-6 w-6 text-slate-400" aria-hidden="true" />
                    <span className="text-xs">
                      Chưa hiển thị được ảnh xem trước (có thể do quyền chia sẻ Drive).
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="image-title" className="mb-1.5 block text-sm font-medium text-slate-700">
              Tiêu đề / Tên bản vẽ
            </label>
            <input
              id="image-title"
              type="text"
              value={tenAnh}
              onChange={(e) => setTenAnh(e.target.value)}
              disabled={submitting}
              placeholder="Ví dụ: Mặt bằng tầng 1, Ảnh hiện trạng..."
              className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="image-note" className="mb-1.5 block text-sm font-medium text-slate-700">
              Ghi chú
            </label>
            <textarea
              id="image-note"
              rows={2}
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              disabled={submitting}
              placeholder="Ghi chú thêm (nếu có)..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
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
              <span>{submitting ? 'Đang lưu...' : 'Lưu hình ảnh'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
