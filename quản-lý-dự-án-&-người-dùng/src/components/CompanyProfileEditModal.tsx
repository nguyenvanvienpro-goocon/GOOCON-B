import {
  AlertCircle,
  Building2,
  Check,
  Image as ImageIcon,
  Images,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  addCompanyGalleryItem,
  createCompanyInfo,
  deleteCompanyGalleryItem,
  updateCompanyInfo,
} from '../services/supabaseApi';
import type {
  CompanyGalleryItem,
  CompanyInfoItem,
  CompanyInfoPayload,
  ToastType,
} from '../types';
import {
  getDriveThumbnailFallback,
  isSafeHttpUrl,
  normalizeCompanyImageUrl,
} from '../utils/drive';

interface CompanyProfileEditModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  initialTab?: 'info' | 'gallery';
  companyInfo: CompanyInfoItem | null;
  gallery: CompanyGalleryItem[];
  onClose: () => void;
  onCompanyInfoSaved: (item: CompanyInfoItem) => void;
  onGalleryItemAdded: (item: CompanyGalleryItem) => void;
  onGalleryItemDeleted: (id: string) => void;
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

function ModalThumbnail({
  imageUrl,
  alt,
}: {
  imageUrl: string;
  alt: string;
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
      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
        <ImageIcon className="h-5 w-5" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (fallbackSrc && src !== fallbackSrc) {
          setSrc(fallbackSrc);
        } else {
          setFailed(true);
        }
      }}
      className="h-full w-full object-cover"
    />
  );
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function CompanyProfileEditModal({
  isOpen,
  isAdmin,
  initialTab = 'info',
  companyInfo,
  gallery,
  onClose,
  onCompanyInfoSaved,
  onGalleryItemAdded,
  onGalleryItemDeleted,
  onNotify,
}: CompanyProfileEditModalProps) {
  const [activeSection, setActiveSection] = useState<'info' | 'gallery'>(initialTab);

  // Company info form state
  const [tenCty, setTenCty] = useState('');
  const [nguoiDaiDien, setNguoiDaiDien] = useState('');
  const [diaChi, setDiaChi] = useState('');
  const [sdt, setSdt] = useState('');
  const [email, setEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [gioiThieu, setGioiThieu] = useState('');
  const [infoError, setInfoError] = useState('');
  const [isSavingInfo, setIsSavingInfo] = useState(false);

  // Gallery add/delete state
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newMoTa, setNewMoTa] = useState('');
  const [galleryError, setGalleryError] = useState('');
  const [isAddingImage, setIsAddingImage] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isBusy = isSavingInfo || isAddingImage || deletingId !== null;

  useEffect(() => {
    if (!isOpen) return;
    setActiveSection(initialTab);
    setTenCty(companyInfo?.ten_cty ?? '');
    setNguoiDaiDien(companyInfo?.nguoi_dai_dien ?? '');
    setDiaChi(companyInfo?.dia_chi ?? '');
    setSdt(companyInfo?.sdt ?? '');
    setEmail(companyInfo?.email ?? '');
    setLogoUrl(companyInfo?.logo_url ?? '');
    setGioiThieu(companyInfo?.gioi_thieu ?? '');
    setInfoError('');
    setNewImageUrl('');
    setNewMoTa('');
    setGalleryError('');
    setConfirmDeleteId(null);
  }, [isOpen, initialTab, companyInfo]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  const previewNormalizedUrl = useMemo(
    () => (isSafeHttpUrl(newImageUrl) ? normalizeCompanyImageUrl(newImageUrl) : ''),
    [newImageUrl]
  );

  const isDriveInput = useMemo(() => {
    const trimmed = newImageUrl.trim();
    return (
      trimmed.includes('drive.google.com') &&
      Boolean(previewNormalizedUrl) &&
      previewNormalizedUrl.includes('lh3.googleusercontent.com/d/')
    );
  }, [newImageUrl, previewNormalizedUrl]);

  if (!isOpen || !isAdmin) return null;

  const handleSaveInfo = async (event: FormEvent) => {
    event.preventDefault();
    if (!isAdmin) return;

    const cleanTenCty = tenCty.trim();
    const cleanEmail = email.trim();
    const cleanLogoUrl = logoUrl.trim();
    if (!cleanTenCty) {
      setInfoError('Vui lòng nhập tên công ty.');
      return;
    }
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      setInfoError('Địa chỉ email không đúng định dạng.');
      return;
    }
    if (cleanLogoUrl && !isSafeHttpUrl(cleanLogoUrl)) {
      setInfoError('Đường dẫn logo phải bắt đầu bằng http:// hoặc https://.');
      return;
    }

    const payload: CompanyInfoPayload = {
      ten_cty: cleanTenCty,
      gioi_thieu: gioiThieu.trim() || null,
      nguoi_dai_dien: nguoiDaiDien.trim() || null,
      dia_chi: diaChi.trim() || null,
      sdt: sdt.trim() || null,
      email: cleanEmail || null,
      logo_url: cleanLogoUrl || null,
    };

    setInfoError('');
    setIsSavingInfo(true);
    try {
      const rows = companyInfo?.id
        ? await updateCompanyInfo(companyInfo.id, payload)
        : await createCompanyInfo(payload);
      const saved: CompanyInfoItem = rows[0] ?? {
        id: companyInfo?.id ?? '',
        ...payload,
      };
      onCompanyInfoSaved(saved);
      onNotify('success', 'Đã lưu thông tin công ty', 'Dữ liệu hồ sơ công ty đã được cập nhật.');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể lưu thông tin công ty.';
      setInfoError(message);
      onNotify('error', 'Lưu thông tin thất bại', message);
    } finally {
      setIsSavingInfo(false);
    }
  };

  const handleAddImage = async (event: FormEvent) => {
    event.preventDefault();
    if (!isAdmin) return;

    const rawUrl = newImageUrl.trim();
    if (!rawUrl) {
      setGalleryError('Vui lòng dán đường dẫn hình ảnh hoặc link Google Drive.');
      return;
    }
    if (!isSafeHttpUrl(rawUrl)) {
      setGalleryError('Đường dẫn phải bắt đầu bằng http:// hoặc https://.');
      return;
    }

    setGalleryError('');
    setIsAddingImage(true);
    try {
      const rows = await addCompanyGalleryItem({
        image_url: rawUrl,
        mo_ta: newMoTa.trim() || null,
      });
      const added = rows[0];
      if (added) {
        onGalleryItemAdded(added);
      }
      setNewImageUrl('');
      setNewMoTa('');
      onNotify('success', 'Đã thêm hình ảnh', 'Ảnh mới đã được thêm vào thư viện công ty.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể thêm hình ảnh mới.';
      setGalleryError(message);
      onNotify('error', 'Thêm ảnh thất bại', message);
    } finally {
      setIsAddingImage(false);
    }
  };

  const handleDeleteImage = async (id: string) => {
    if (!isAdmin) return;
    setGalleryError('');
    setDeletingId(id);
    try {
      await deleteCompanyGalleryItem(id);
      onGalleryItemDeleted(id);
      setConfirmDeleteId(null);
      onNotify('success', 'Đã xóa hình ảnh', 'Ảnh đã được gỡ khỏi thư viện công ty.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể xóa hình ảnh.';
      setGalleryError(message);
      onNotify('error', 'Xóa ảnh thất bại', message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-edit-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2
              id="company-edit-modal-title"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              Chỉnh sửa hồ sơ công ty
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Cập nhật thông tin giới thiệu và quản lý thư viện ảnh hiển thị trên trang chủ.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Section Switcher */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-2 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveSection('info')}
            className={`inline-flex min-h-[42px] items-center gap-2 border-b-2 px-3 pb-2.5 pt-1 text-sm font-semibold transition-colors ${
              activeSection === 'info'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>Thông tin công ty</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('gallery')}
            className={`ml-4 inline-flex min-h-[42px] items-center gap-2 border-b-2 px-3 pb-2.5 pt-1 text-sm font-semibold transition-colors ${
              activeSection === 'gallery'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Images className="h-4 w-4" aria-hidden="true" />
            <span>Thư viện ảnh ({gallery.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {activeSection === 'info' ? (
            <form id="company-info-form" onSubmit={handleSaveInfo} className="space-y-4">
              {infoError ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{infoError}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="company-ten-cty"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Tên công ty <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="company-ten-cty"
                    type="text"
                    required
                    value={tenCty}
                    onChange={(event) => setTenCty(event.target.value)}
                    placeholder="Ví dụ: Công ty Cổ phần VINHGROUP"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="company-nguoi-dai-dien"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Người đại diện
                  </label>
                  <input
                    id="company-nguoi-dai-dien"
                    type="text"
                    value={nguoiDaiDien}
                    onChange={(event) => setNguoiDaiDien(event.target.value)}
                    placeholder="Họ và tên người đại diện"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="company-sdt"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Số điện thoại
                  </label>
                  <input
                    id="company-sdt"
                    type="tel"
                    value={sdt}
                    onChange={(event) => setSdt(event.target.value)}
                    placeholder="0901 234 567"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="company-email"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Email liên hệ
                  </label>
                  <input
                    id="company-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="contact@congty.vn"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="company-dia-chi"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Địa chỉ
                  </label>
                  <input
                    id="company-dia-chi"
                    type="text"
                    value={diaChi}
                    onChange={(event) => setDiaChi(event.target.value)}
                    placeholder="Số nhà, đường, quận/huyện, tỉnh/thành"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="company-logo-url"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Đường dẫn logo công ty (hỗ trợ link Google Drive)
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {logoUrl.trim() && isSafeHttpUrl(logoUrl) ? (
                        <ModalThumbnail imageUrl={logoUrl} alt="Xem trước logo công ty" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-slate-50 text-slate-400">
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <input
                      id="company-logo-url"
                      type="url"
                      value={logoUrl}
                      onChange={(event) => setLogoUrl(event.target.value)}
                      placeholder="https://drive.google.com/file/d/... hoặc https://..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="company-gioi-thieu"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Giới thiệu công ty
                  </label>
                  <textarea
                    id="company-gioi-thieu"
                    rows={6}
                    value={gioiThieu}
                    onChange={(event) => setGioiThieu(event.target.value)}
                    placeholder="Nhập lịch sử hình thành, lĩnh vực hoạt động, tầm nhìn và năng lực cốt lõi..."
                    className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              {galleryError ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{galleryError}</span>
                </div>
              ) : null}

              {/* Add Image Form */}
              <form
                onSubmit={handleAddImage}
                className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <h3 className="text-sm font-semibold text-slate-900">Thêm ảnh mới</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px]">
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="gallery-image-url"
                        className="mb-1 block text-xs font-medium text-slate-700"
                      >
                        Đường dẫn ảnh (hỗ trợ link Google Drive)
                      </label>
                      <input
                        id="gallery-image-url"
                        type="url"
                        value={newImageUrl}
                        onChange={(event) => setNewImageUrl(event.target.value)}
                        placeholder="https://drive.google.com/file/d/... hoặc https://..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                      {isDriveInput ? (
                        <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700">
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Đã nhận diện link Google Drive và tự động tối ưu hiển thị.</span>
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <label
                        htmlFor="gallery-mo-ta"
                        className="mb-1 block text-xs font-medium text-slate-700"
                      >
                        Chú thích ảnh (tùy chọn)
                      </label>
                      <input
                        id="gallery-mo-ta"
                        type="text"
                        value={newMoTa}
                        onChange={(event) => setNewMoTa(event.target.value)}
                        placeholder="Ví dụ: Công trình tòa nhà trung tâm"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>

                  {/* Live Preview */}
                  <div className="flex flex-col">
                    <span className="mb-1 text-xs font-medium text-slate-700">Xem trước</span>
                    <div className="relative h-28 w-full overflow-hidden rounded-lg border border-slate-200 bg-white sm:h-full">
                      {previewNormalizedUrl ? (
                        <ModalThumbnail
                          imageUrl={newImageUrl}
                          alt={newMoTa.trim() || 'Xem trước ảnh mới'}
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-slate-400">
                          <ImageIcon className="h-5 w-5" aria-hidden="true" />
                          <span>Chưa có ảnh</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isAddingImage}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isAddingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{isAddingImage ? 'Đang thêm...' : 'Thêm ảnh'}</span>
                  </button>
                </div>
              </form>

              {/* Existing Gallery List */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Danh sách ảnh hiện có ({gallery.length})
                </h3>
                {gallery.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
                    Thư viện chưa có hình ảnh nào. Hãy thêm đường dẫn ảnh ở biểu mẫu phía trên.
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {gallery.map((item) => {
                      const isDeleting = deletingId === item.id;
                      const isConfirming = confirmDeleteId === item.id;
                      return (
                        <li
                          key={item.id}
                          className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center"
                        >
                          <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                            <ModalThumbnail
                              imageUrl={item.image_url}
                              alt={item.mo_ta?.trim() || 'Ảnh công ty'}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {item.mo_ta?.trim() || 'Không có chú thích'}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {item.image_url}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                            {isConfirming ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => handleDeleteImage(item.id)}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span>{isDeleting ? 'Đang xóa...' : 'Xác nhận xóa'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  Hủy
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={isDeleting || deletingId !== null}
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Xóa</span>
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            Đóng
          </button>
          {activeSection === 'info' ? (
            <button
              type="submit"
              form="company-info-form"
              disabled={isSavingInfo}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSavingInfo ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{isSavingInfo ? 'Đang lưu...' : 'Lưu thông tin'}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
