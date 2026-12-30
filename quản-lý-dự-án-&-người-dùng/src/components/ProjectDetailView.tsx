import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CalendarDays,
  Check,
  ClipboardList,
  Copy,
  ExternalLink,
  FileDown,
  FilePlus2,
  FileText,
  FolderOpen,
  Link2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createFileRecord,
  createHoSo,
  createThietBi,
  deleteFileRecord,
  deleteHoSo,
  deleteThietBi,
  fetchCongTacByProject,
  fetchCongViecByProject,
  fetchFilesByProject,
  fetchHoSoByProject,
  fetchKhoiLuongByCongTac,
  fetchProjectPermissionsByProject,
  fetchThietBiByProject,
  isMissingPermissionsTableError,
  replaceProjectMemberPermissions,
  updateFileRecord,
  updateHoSo,
  updateThietBi,
} from '../services/supabaseApi';
import type {
  AuthUser,
  FileManagerItem,
  FileManagerPayload,
  HoSoItem,
  HoSoPayload,
  ProjectItem,
  ThietBiItem,
  ThietBiPayload,
  ToastType,
} from '../types';
import { canModifyOwnedRecord, resolveCreatorDisplay } from '../utils/creator';
import { isSafeHttpUrl } from '../utils/drive';
import {
  exportCongViecToPdf,
  exportFilesToPdf,
  exportHoSoToPdf,
  exportTasksToPdf,
  exportThietBiToPdf,
} from '../utils/exportProjectPdf';
import { ConfirmModal } from './ConfirmModal';
import { CongViecTabPanel } from './CongViecTabPanel';
import { FileManagerModal } from './FileManagerModal';
import { HoSoModal } from './HoSoModal';
import { ProjectMembersSection } from './ProjectMembersSection';
import { ProjectPermissionsModal } from './ProjectPermissionsModal';
import { StatusBadge } from './StatusBadge';
import { TasksTabPanel } from './TasksTabPanel';
import { ThietBiModal } from './ThietBiModal';

interface ProjectDetailViewProps {
  project: ProjectItem;
  assigneeDisplay: string;
  currentUser?: AuthUser | null;
  canManageProjects?: boolean;
  members?: AuthUser[];
  onBack: () => void;
  onEditProject: (project: ProjectItem) => void;
  onDeleteProject: (project: ProjectItem) => void;
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

const KNOWN_PROJECT_FIELDS = new Set([
  'id',
  'ten_du_an',
  'nguoi_phu_trach',
  'trang_thai',
  'ngay_tao',
  'dia_chi',
  'thong_tin',
]);

const KNOWN_THIET_BI_FIELDS = new Set([
  'id',
  'stt',
  'du_an_id',
  'ten_thiet_bi',
  'so_luong',
  'don_vi',
  'ghi_chu',
  'ngay_tao',
]);

function formatQuantity(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 4 });
}

function formatDisplayDate(rawDate?: string): string {
  if (!rawDate) return '—';
  const match = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return rawDate;
}

function formatDisplayDateTime(raw?: string | null): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

function formatExtraValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function ProjectDetailView({
  project,
  assigneeDisplay,
  currentUser = null,
  canManageProjects = false,
  members = [],
  onBack,
  onEditProject,
  onDeleteProject,
  onNotify,
}: ProjectDetailViewProps) {
  const [relatedTab, setRelatedTab] = useState<'hoso' | 'files' | 'congviec' | 'tasks' | 'thietbi'>('congviec');
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [permSelectedUserIds, setPermSelectedUserIds] = useState<string[]>([]);
  const [permSaving, setPermSaving] = useState(false);
  const [permMissingTable, setPermMissingTable] = useState(false);
  const [membersRefreshTrigger, setMembersRefreshTrigger] = useState(0);
  const [congViecCount, setCongViecCount] = useState(0);
  const [congViecCreateTrigger, setCongViecCreateTrigger] = useState(0);
  const [congViecRefreshTrigger, setCongViecRefreshTrigger] = useState(0);
  const [taskCount, setTaskCount] = useState(0);
  const [taskCreateTrigger, setTaskCreateTrigger] = useState(0);
  const [taskRefreshTrigger, setTaskRefreshTrigger] = useState(0);
  const [hasSelectedTask, setHasSelectedTask] = useState(false);
  const [exportingPdfTab, setExportingPdfTab] = useState<
    'congviec' | 'tasks' | 'thietbi' | 'hoso' | 'files' | null
  >(null);

  // Related Hồ sơ (ho_so)
  const [hoSoList, setHoSoList] = useState<HoSoItem[]>([]);
  const [loadingHoSo, setLoadingHoSo] = useState(true);
  const [refreshingHoSo, setRefreshingHoSo] = useState(false);
  const [hoSoError, setHoSoError] = useState<string | null>(null);
  const [copiedHoSoId, setCopiedHoSoId] = useState<string | null>(null);

  const [hoSoModalOpen, setHoSoModalOpen] = useState(false);
  const [hoSoModalMode, setHoSoModalMode] = useState<'create' | 'edit'>('create');
  const [editingHoSo, setEditingHoSo] = useState<HoSoItem | null>(null);
  const [submittingHoSo, setSubmittingHoSo] = useState(false);

  const [deleteHoSoTarget, setDeleteHoSoTarget] = useState<HoSoItem | null>(null);
  const [deletingHoSo, setDeletingHoSo] = useState(false);

  // Related File (file_manager)
  const [files, setFiles] = useState<FileManagerItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [refreshingFiles, setRefreshingFiles] = useState(false);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [copiedFileId, setCopiedFileId] = useState<number | null>(null);

  const [fileModalOpen, setFileModalOpen] = useState(false);
  const [fileModalMode, setFileModalMode] = useState<'create' | 'edit'>('create');
  const [editingFile, setEditingFile] = useState<FileManagerItem | null>(null);
  const [submittingFile, setSubmittingFile] = useState(false);

  const [deleteFileTarget, setDeleteFileTarget] = useState<FileManagerItem | null>(null);
  const [deletingFile, setDeletingFile] = useState(false);

  // Related Thiết bị (thiet_bi)
  const [thietBiList, setThietBiList] = useState<ThietBiItem[]>([]);
  const [loadingThietBi, setLoadingThietBi] = useState(true);
  const [refreshingThietBi, setRefreshingThietBi] = useState(false);
  const [thietBiError, setThietBiError] = useState<string | null>(null);

  const [thietBiModalOpen, setThietBiModalOpen] = useState(false);
  const [thietBiModalMode, setThietBiModalMode] = useState<'create' | 'edit'>('create');
  const [editingThietBi, setEditingThietBi] = useState<ThietBiItem | null>(null);
  const [submittingThietBi, setSubmittingThietBi] = useState(false);

  const [deleteThietBiTarget, setDeleteThietBiTarget] = useState<ThietBiItem | null>(null);
  const [deletingThietBi, setDeletingThietBi] = useState(false);

  const loadHoSo = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshingHoSo(true);
      } else {
        setLoadingHoSo(true);
      }
      setHoSoError(null);

      try {
        const list = await fetchHoSoByProject(project.id);
        setHoSoList(Array.isArray(list) ? list : []);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể tải danh sách hồ sơ.';
        setHoSoError(msg);
      } finally {
        setLoadingHoSo(false);
        setRefreshingHoSo(false);
      }
    },
    [project.id]
  );

  const loadFiles = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshingFiles(true);
      } else {
        setLoadingFiles(true);
      }
      setFilesError(null);

      try {
        const list = await fetchFilesByProject(project.id);
        setFiles(Array.isArray(list) ? list : []);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể tải danh sách file.';
        setFilesError(msg);
      } finally {
        setLoadingFiles(false);
        setRefreshingFiles(false);
      }
    },
    [project.id]
  );

  const loadThietBi = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshingThietBi(true);
      } else {
        setLoadingThietBi(true);
      }
      setThietBiError(null);

      try {
        const list = await fetchThietBiByProject(project.id);
        setThietBiList(Array.isArray(list) ? list : []);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể tải danh sách thiết bị.';
        setThietBiError(msg);
      } finally {
        setLoadingThietBi(false);
        setRefreshingThietBi(false);
      }
    },
    [project.id]
  );

  useEffect(() => {
    void loadHoSo(false);
    void loadFiles(false);
    void loadThietBi(false);
    fetchCongTacByProject(project.id)
      .then((list) => setTaskCount(Array.isArray(list) ? list.length : 0))
      .catch(() => setTaskCount(0));
    fetchCongViecByProject(project.id)
      .then((list) => setCongViecCount(Array.isArray(list) ? list.length : 0))
      .catch(() => setCongViecCount(0));
  }, [loadHoSo, loadFiles, loadThietBi, project.id]);

  const extraFields = useMemo(() => {
    return Object.entries(project).filter(([key]) => !KNOWN_PROJECT_FIELDS.has(key));
  }, [project]);

  const sortedThietBiList = useMemo(() => {
    return [...thietBiList].sort((a, b) => {
      const aHas = a.stt !== null && a.stt !== undefined && Number.isFinite(Number(a.stt));
      const bHas = b.stt !== null && b.stt !== undefined && Number.isFinite(Number(b.stt));
      if (aHas && bHas) {
        const diff = Number(a.stt) - Number(b.stt);
        if (diff !== 0) return diff;
      } else if (aHas !== bHas) {
        return aHas ? -1 : 1;
      }
      return (a.id ?? '').localeCompare(b.id ?? '', 'vi', { numeric: true });
    });
  }, [thietBiList]);

  const nextThietBiStt = useMemo(() => {
    let maxStt = 0;
    for (const item of thietBiList) {
      const n = Number(item.stt);
      if (item.stt !== null && item.stt !== undefined && Number.isFinite(n) && n > maxStt) {
        maxStt = n;
      }
    }
    return maxStt > 0 ? maxStt + 1 : thietBiList.length + 1;
  }, [thietBiList]);

  const extraThietBiKeys = useMemo(() => {
    const keys = new Set<string>();
    thietBiList.forEach((item) => {
      Object.keys(item).forEach((key) => {
        if (!KNOWN_THIET_BI_FIELDS.has(key)) {
          keys.add(key);
        }
      });
    });
    return Array.from(keys);
  }, [thietBiList]);

  const handleCopyHoSoUrl = async (item: HoSoItem) => {
    if (!item.url_ho_so) return;
    try {
      await navigator.clipboard.writeText(item.url_ho_so);
      setCopiedHoSoId(item.id);
      onNotify('success', 'Đã sao chép đường dẫn', item.ten_ho_so);
      window.setTimeout(() => {
        setCopiedHoSoId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      onNotify('error', 'Không thể sao chép', 'Trình duyệt không cho phép truy cập bộ nhớ tạm.');
    }
  };

  const handleHoSoModalSubmit = async (payload: HoSoPayload, mode: 'create' | 'edit') => {
    if (
      mode === 'edit' &&
      editingHoSo &&
      !canModifyOwnedRecord(editingHoSo.nguoi_tao, currentUser, canManageProjects)
    ) {
      onNotify(
        'error',
        'Không có quyền chỉnh sửa',
        'Bạn chỉ có thể chỉnh sửa hồ sơ do chính tài khoản của mình tạo ra.'
      );
      return;
    }

    setSubmittingHoSo(true);
    try {
      if (mode === 'create') {
        await createHoSo({
          ...payload,
          du_an_id: project.id,
          nguoi_tao: currentUser?.id ?? null,
        });
        onNotify('success', 'Thêm hồ sơ thành công', `Đã gắn "${payload.ten_ho_so}" vào ${project.id}.`);
      } else if (editingHoSo) {
        await updateHoSo(editingHoSo.id, {
          du_an_id: project.id,
          ten_ho_so: payload.ten_ho_so,
          url_ho_so: payload.url_ho_so,
          file_pdf: payload.file_pdf,
          ngay_tai: payload.ngay_tai,
        });
        onNotify('success', 'Cập nhật hồ sơ thành công', `Đã lưu thay đổi cho ${editingHoSo.id}.`);
      }
      setHoSoModalOpen(false);
      await loadHoSo(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm hồ sơ thất bại' : 'Cập nhật hồ sơ thất bại',
        msg
      );
    } finally {
      setSubmittingHoSo(false);
    }
  };

  const handleConfirmDeleteHoSo = async () => {
    if (!deleteHoSoTarget) return;
    if (!canModifyOwnedRecord(deleteHoSoTarget.nguoi_tao, currentUser, canManageProjects)) {
      onNotify(
        'error',
        'Không có quyền xóa',
        'Bạn chỉ có thể xóa hồ sơ do chính tài khoản của mình tạo ra.'
      );
      setDeleteHoSoTarget(null);
      return;
    }
    setDeletingHoSo(true);
    try {
      await deleteHoSo(deleteHoSoTarget.id);
      onNotify(
        'success',
        'Xóa hồ sơ thành công',
        `Đã xóa hồ sơ "${deleteHoSoTarget.ten_ho_so}" (${deleteHoSoTarget.id}).`
      );
      setDeleteHoSoTarget(null);
      await loadHoSo(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa hồ sơ.';
      onNotify('error', 'Xóa hồ sơ thất bại', msg);
    } finally {
      setDeletingHoSo(false);
    }
  };

  const handleCopyFilePath = async (item: FileManagerItem) => {
    if (!item.duong_dan) return;
    try {
      await navigator.clipboard.writeText(item.duong_dan);
      setCopiedFileId(item.id);
      onNotify('success', 'Đã sao chép đường dẫn', item.ten_file);
      window.setTimeout(() => {
        setCopiedFileId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch {
      onNotify('error', 'Không thể sao chép', 'Trình duyệt không cho phép truy cập bộ nhớ tạm.');
    }
  };

  const handleFileModalSubmit = async (payload: FileManagerPayload, mode: 'create' | 'edit') => {
    if (
      mode === 'edit' &&
      editingFile &&
      !canModifyOwnedRecord(editingFile.nguoi_tao, currentUser, canManageProjects)
    ) {
      onNotify(
        'error',
        'Không có quyền chỉnh sửa',
        'Bạn chỉ có thể chỉnh sửa file do chính tài khoản của mình tạo ra.'
      );
      return;
    }

    setSubmittingFile(true);
    try {
      if (mode === 'create') {
        await createFileRecord({
          ...payload,
          du_an_id: project.id,
          nguoi_tao: currentUser?.id ?? null,
        });
        onNotify(
          'success',
          'Thêm file thành công',
          `Đã gắn "${payload.ten_file}" vào ${project.id}.`
        );
      } else if (editingFile) {
        const updatePayload: FileManagerPayload = {
          du_an_id: project.id,
          ten_file: payload.ten_file,
          duong_dan: payload.duong_dan,
          ghi_chu: payload.ghi_chu,
          ngay_tao: payload.ngay_tao,
        };
        await updateFileRecord(editingFile.id, updatePayload);
        onNotify(
          'success',
          'Cập nhật file thành công',
          `Đã lưu thay đổi cho "${payload.ten_file}".`
        );
      }
      setFileModalOpen(false);
      await loadFiles(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm file thất bại' : 'Cập nhật file thất bại',
        msg
      );
    } finally {
      setSubmittingFile(false);
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!deleteFileTarget) return;
    if (!canModifyOwnedRecord(deleteFileTarget.nguoi_tao, currentUser, canManageProjects)) {
      onNotify(
        'error',
        'Không có quyền xóa',
        'Bạn chỉ có thể xóa file do chính tài khoản của mình tạo ra.'
      );
      setDeleteFileTarget(null);
      return;
    }
    setDeletingFile(true);
    try {
      await deleteFileRecord(deleteFileTarget.id);
      onNotify(
        'success',
        'Xóa file thành công',
        `Đã xóa bản ghi "${deleteFileTarget.ten_file}" (#${deleteFileTarget.id}).`
      );
      setDeleteFileTarget(null);
      await loadFiles(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa file.';
      onNotify('error', 'Xóa file thất bại', msg);
    } finally {
      setDeletingFile(false);
    }
  };

  const handleThietBiModalSubmit = async (payload: ThietBiPayload, mode: 'create' | 'edit') => {
    setSubmittingThietBi(true);
    try {
      if (mode === 'create') {
        await createThietBi({ ...payload, du_an_id: project.id });
        onNotify(
          'success',
          'Thêm thiết bị thành công',
          `Đã gắn "${payload.ten_thiet_bi}" vào ${project.id}.`
        );
      } else if (editingThietBi) {
        await updateThietBi(editingThietBi.id, {
          stt: payload.stt ?? null,
          du_an_id: project.id,
          ten_thiet_bi: payload.ten_thiet_bi,
          so_luong: payload.so_luong,
          don_vi: payload.don_vi,
          ghi_chu: payload.ghi_chu,
        });
        onNotify(
          'success',
          'Cập nhật thiết bị thành công',
          `Đã lưu thay đổi cho ${editingThietBi.id}.`
        );
      }
      setThietBiModalOpen(false);
      await loadThietBi(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm thiết bị thất bại' : 'Cập nhật thiết bị thất bại',
        msg
      );
    } finally {
      setSubmittingThietBi(false);
    }
  };

  const handleConfirmDeleteThietBi = async () => {
    if (!deleteThietBiTarget) return;
    setDeletingThietBi(true);
    try {
      await deleteThietBi(deleteThietBiTarget.id);
      onNotify(
        'success',
        'Xóa thiết bị thành công',
        `Đã xóa thiết bị "${deleteThietBiTarget.ten_thiet_bi}" (${deleteThietBiTarget.id}).`
      );
      setDeleteThietBiTarget(null);
      await loadThietBi(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa thiết bị.';
      onNotify('error', 'Xóa thiết bị thất bại', msg);
    } finally {
      setDeletingThietBi(false);
    }
  };

  const handleExportPdf = async (tab: 'congviec' | 'tasks' | 'thietbi' | 'hoso' | 'files') => {
    if (exportingPdfTab) return;
    setExportingPdfTab(tab);
    try {
      if (tab === 'tasks') {
        const taskList = await fetchCongTacByProject(project.id);
        const safeTasks = Array.isArray(taskList) ? taskList : [];

        // Fetch detailed quantities lazily in small batches so export stays reliable
        const quantitiesByTaskId = new Map<string, number>();
        const batchSize = 6;
        for (let i = 0; i < safeTasks.length; i += batchSize) {
          const batch = safeTasks.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            batch.map((t) => fetchKhoiLuongByCongTac(t.id))
          );
          results.forEach((result, idx) => {
            if (result.status !== 'fulfilled' || !Array.isArray(result.value)) return;
            const rows = result.value;
            if (rows.length === 0) return;
            const total = rows.reduce((sum, r) => {
              const val = Number(r.khoi_luong);
              return Number.isFinite(val) ? sum + val : sum;
            }, 0);
            quantitiesByTaskId.set(batch[idx].id, total);
          });
        }

        await exportTasksToPdf({
          project,
          tasks: safeTasks,
          quantitiesByTaskId,
        });
        onNotify(
          'success',
          'Xuất PDF thành công',
          `Đã tải xuống bảng danh sách công tác của dự án "${project.ten_du_an}".`
        );
      } else if (tab === 'congviec') {
        const list = await fetchCongViecByProject(project.id);
        await exportCongViecToPdf({
          project,
          items: Array.isArray(list) ? list : [],
          users: members,
        });
        onNotify(
          'success',
          'Xuất PDF thành công',
          `Đã tải xuống bảng danh sách công việc của dự án "${project.ten_du_an}".`
        );
      } else if (tab === 'thietbi') {
        const list = await fetchThietBiByProject(project.id);
        await exportThietBiToPdf({
          project,
          items: Array.isArray(list) ? list : [],
        });
        onNotify(
          'success',
          'Xuất PDF thành công',
          `Đã tải xuống danh sách mua sắm của dự án "${project.ten_du_an}".`
        );
      } else if (tab === 'hoso') {
        const list = await fetchHoSoByProject(project.id);
        await exportHoSoToPdf({
          project,
          items: Array.isArray(list) ? list : [],
        });
        onNotify(
          'success',
          'Xuất PDF thành công',
          `Đã tải xuống danh sách hồ sơ của dự án "${project.ten_du_an}".`
        );
      } else {
        const list = await fetchFilesByProject(project.id);
        await exportFilesToPdf({
          project,
          items: Array.isArray(list) ? list : [],
        });
        onNotify(
          'success',
          'Xuất PDF thành công',
          `Đã tải xuống danh sách file của dự án "${project.ten_du_an}".`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất file PDF.';
      onNotify('error', 'Xuất PDF thất bại', msg);
    } finally {
      setExportingPdfTab(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar (AppSheet DU_AN_Detail Header) */}
      <div className="flex flex-col gap-4 border-b border-white/12 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-1.5 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Quay lại danh sách</span>
          </button>

          {canManageProjects ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  setPermMissingTable(false);
                  try {
                    const rows = await fetchProjectPermissionsByProject(project.id);
                    setPermSelectedUserIds(Array.isArray(rows) ? rows.map((r) => r.user_id) : []);
                  } catch (err) {
                    if (isMissingPermissionsTableError(err)) {
                      setPermMissingTable(true);
                      setPermSelectedUserIds([]);
                    } else {
                      const msg = err instanceof Error ? err.message : 'Không thể tải phân quyền dự án.';
                      onNotify('error', 'Lỗi tải phân quyền', msg);
                      return;
                    }
                  }
                  setPermModalOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3.5 py-1.5 text-sm font-medium text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Phân quyền</span>
              </button>
              <button
                type="button"
                onClick={() => onEditProject(project)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-1.5 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Sửa dự án</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteProject(project)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3.5 py-1.5 text-sm font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Xóa dự án</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-xs font-medium text-sky-100/75 tabular-nums">
              {project.id}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {project.ten_du_an}
            </h1>
          </div>
          <div className="self-start sm:self-center">
            <StatusBadge status={project.trang_thai} tone="dark" />
          </div>
        </div>
      </div>

      {/* Khu vực 1 — Thông tin chung (Card 2 cột) */}
      <section aria-labelledby="project-general-info-heading">
        <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
          <div className="border-b border-white/12 bg-white/[0.04] px-5 py-3.5">
            <h2
              id="project-general-info-heading"
              className="text-sm font-semibold text-white"
            >
              Thông tin chung
            </h2>
          </div>

          <dl className="grid grid-cols-1 divide-y divide-white/10 md:grid-cols-2 md:divide-y-0">
            <div className="px-5 py-4 md:border-b md:border-r md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Mã dự án</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                {project.id}
              </dd>
            </div>

            <div className="px-5 py-4 md:border-b md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Trạng thái</dt>
              <dd className="mt-1.5">
                <StatusBadge status={project.trang_thai} tone="dark" />
              </dd>
            </div>

            <div className="px-5 py-4 md:border-r md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Người phụ trách</dt>
              <dd className="mt-1 flex items-center gap-2 text-sm font-medium text-white">
                <UserIcon className="h-4 w-4 shrink-0 text-sky-200/80" aria-hidden="true" />
                <span>{assigneeDisplay}</span>
              </dd>
            </div>

            <div className="px-5 py-4">
              <dt className="text-xs font-medium text-sky-100/75">Ngày tạo</dt>
              <dd className="mt-1 flex items-center gap-2 font-mono text-sm font-medium text-white tabular-nums">
                <Calendar className="h-4 w-4 shrink-0 text-sky-200/80" aria-hidden="true" />
                <span>{formatDisplayDate(project.ngay_tao)}</span>
              </dd>
            </div>

            <div className="px-5 py-4 md:col-span-2 md:border-t md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Địa chỉ</dt>
              <dd className="mt-1 flex items-start gap-2 text-sm font-medium text-white">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-200/80" aria-hidden="true" />
                <span>
                  {typeof project.dia_chi === 'string' && project.dia_chi.trim()
                    ? project.dia_chi.trim()
                    : '—'}
                </span>
              </dd>
            </div>

            <div className="px-5 py-4 md:col-span-2 md:border-t md:border-white/12">
              <dt className="text-xs font-medium text-sky-100/75">Thông tin dự án</dt>
              <dd className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/95">
                {project.thong_tin?.trim() || '—'}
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
                <dd className="mt-1 text-sm font-medium text-white">
                  {formatExtraValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Thành viên được phép xem (chỉ hiển thị cho Admin) */}
      {canManageProjects ? (
        <ProjectMembersSection
          projectId={project.id}
          initialProfiles={members}
          refreshTrigger={membersRefreshTrigger}
          onNotify={onNotify}
        />
      ) : null}

      {/* Khu vực 2 — Dữ liệu liên quan (Inline View - Related Records) */}
      <section aria-labelledby="project-related-heading">
        <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
          {/* Sub-tabs bar (full-width wrap so all tabs stay visible) */}
          <div className="border-b border-white/12 bg-white/[0.04] px-4 py-3 sm:px-5">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Dữ liệu liên quan"
            >
              <button
                id="project-related-heading"
                type="button"
                role="tab"
                aria-selected={relatedTab === 'congviec'}
                onClick={() => setRelatedTab('congviec')}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  relatedTab === 'congviec'
                    ? 'bg-white/[0.16] text-white ring-1 ring-sky-300/40'
                    : 'text-sky-100/85 hover:bg-white/[0.10] hover:text-white'
                }`}
              >
                <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Công việc</span>
                <span className="font-mono text-xs tabular-nums opacity-75">
                  ({congViecCount})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={relatedTab === 'tasks'}
                onClick={() => setRelatedTab('tasks')}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  relatedTab === 'tasks'
                    ? 'bg-white/[0.16] text-white ring-1 ring-sky-300/40'
                    : 'text-sky-100/85 hover:bg-white/[0.10] hover:text-white'
                }`}
              >
                <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Công tác & Khối lượng</span>
                <span className="font-mono text-xs tabular-nums opacity-75">
                  ({taskCount})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={relatedTab === 'thietbi'}
                onClick={() => setRelatedTab('thietbi')}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  relatedTab === 'thietbi'
                    ? 'bg-white/[0.16] text-white ring-1 ring-sky-300/40'
                    : 'text-sky-100/85 hover:bg-white/[0.10] hover:text-white'
                }`}
              >
                <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Danh sách mua sắm</span>
                <span className="font-mono text-xs tabular-nums opacity-75">
                  ({thietBiList.length})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={relatedTab === 'hoso'}
                onClick={() => setRelatedTab('hoso')}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  relatedTab === 'hoso'
                    ? 'bg-white/[0.16] text-white ring-1 ring-sky-300/40'
                    : 'text-sky-100/85 hover:bg-white/[0.10] hover:text-white'
                }`}
              >
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Hồ sơ</span>
                <span className="font-mono text-xs tabular-nums opacity-75">
                  ({hoSoList.length})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={relatedTab === 'files'}
                onClick={() => setRelatedTab('files')}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  relatedTab === 'files'
                    ? 'bg-white/[0.16] text-white ring-1 ring-sky-300/40'
                    : 'text-sky-100/85 hover:bg-white/[0.10] hover:text-white'
                }`}
              >
                <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>File</span>
                <span className="font-mono text-xs tabular-nums opacity-75">
                  ({files.length})
                </span>
              </button>
            </div>
          </div>

          {/* Active Tab Action Bar */}
          {!(relatedTab === 'tasks' && hasSelectedTask) ? (
            <div className="flex flex-wrap items-center justify-end gap-2 border-b border-white/12 bg-white/[0.03] px-4 py-2.5 sm:px-5">
              {relatedTab === 'hoso' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExportPdf('hoso')}
                    disabled={exportingPdfTab !== null}
                    aria-label="Xuất file PDF danh sách hồ sơ"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {exportingPdfTab === 'hoso' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{exportingPdfTab === 'hoso' ? 'Đang xuất PDF...' : 'Xuất PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void loadHoSo(true)}
                    disabled={loadingHoSo || refreshingHoSo}
                    aria-label="Làm mới hồ sơ dự án"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${refreshingHoSo ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
                      aria-hidden="true"
                    />
                    <span>Làm mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setHoSoModalMode('create');
                      setEditingHoSo(null);
                      setHoSoModalOpen(true);
                    }}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap shrink-0"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>+ Thêm hồ sơ</span>
                  </button>
                </>
              ) : relatedTab === 'files' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExportPdf('files')}
                    disabled={exportingPdfTab !== null}
                    aria-label="Xuất file PDF danh sách file"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {exportingPdfTab === 'files' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{exportingPdfTab === 'files' ? 'Đang xuất PDF...' : 'Xuất PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void loadFiles(true)}
                    disabled={loadingFiles || refreshingFiles}
                    aria-label="Làm mới file dự án"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${refreshingFiles ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
                      aria-hidden="true"
                    />
                    <span>Làm mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFileModalMode('create');
                      setEditingFile(null);
                      setFileModalOpen(true);
                    }}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap shrink-0"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>+ Thêm file</span>
                  </button>
                </>
              ) : relatedTab === 'congviec' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExportPdf('congviec')}
                    disabled={exportingPdfTab !== null}
                    aria-label="Xuất file PDF danh sách công việc"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {exportingPdfTab === 'congviec' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{exportingPdfTab === 'congviec' ? 'Đang xuất PDF...' : 'Xuất PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCongViecRefreshTrigger((n) => n + 1)}
                    aria-label="Làm mới công việc dự án"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-sky-100/80" aria-hidden="true" />
                    <span>Làm mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCongViecCreateTrigger((n) => n + 1)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>+ Thêm công việc</span>
                  </button>
                </>
              ) : relatedTab === 'tasks' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExportPdf('tasks')}
                    disabled={exportingPdfTab !== null}
                    aria-label="Xuất file PDF danh sách công tác"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {exportingPdfTab === 'tasks' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{exportingPdfTab === 'tasks' ? 'Đang xuất PDF...' : 'Xuất PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTaskRefreshTrigger((n) => n + 1)}
                    aria-label="Làm mới công tác dự án"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-sky-100/80" aria-hidden="true" />
                    <span>Làm mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTaskCreateTrigger((n) => n + 1)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>+ Thêm công tác mới</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExportPdf('thietbi')}
                    disabled={exportingPdfTab !== null}
                    aria-label="Xuất file PDF danh sách mua sắm"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {exportingPdfTab === 'thietbi' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{exportingPdfTab === 'thietbi' ? 'Đang xuất PDF...' : 'Xuất PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void loadThietBi(true)}
                    disabled={loadingThietBi || refreshingThietBi}
                    aria-label="Làm mới thiết bị dự án"
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${refreshingThietBi ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
                      aria-hidden="true"
                    />
                    <span>Làm mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setThietBiModalMode('create');
                      setEditingThietBi(null);
                      setThietBiModalOpen(true);
                    }}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>+ Thêm thiết bị</span>
                  </button>
                </>
              )}
            </div>
          ) : null}

          {/* Inline Content */}
          <div className="p-4 sm:p-5">
            {relatedTab === 'hoso' ? (
              loadingHoSo ? (
              <div className="divide-y divide-white/10">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex animate-pulse items-center gap-4 py-3.5">
                    <div className="h-4 w-20 rounded bg-white/15" />
                    <div className="h-4 flex-1 rounded bg-white/10" />
                    <div className="h-8 w-24 rounded bg-white/15" />
                  </div>
                ))}
              </div>
            ) : hoSoError ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Không thể tải danh sách hồ sơ
                </p>
                <p className="mt-1 max-w-md text-sm text-sky-100/80">{hoSoError}</p>
                <button
                  type="button"
                  onClick={() => void loadHoSo(false)}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 hover:bg-white/[0.16] hover:text-white"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : hoSoList.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-400/15 text-sky-100/80">
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Chưa có hồ sơ nào cho dự án này
                </p>
                <p className="mt-1 max-w-sm text-sm text-sky-100/75">
                  Thêm hồ sơ để tự động gắn với mã dự án{' '}
                  <span className="font-mono font-medium text-white">{project.id}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setHoSoModalMode('create');
                    setEditingHoSo(null);
                    setHoSoModalOpen(true);
                  }}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0990c7]"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  <span>+ Thêm hồ sơ</span>
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-lg border border-white/20 bg-white/[0.04] md:block">
                  <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead className="border-b border-white/12 bg-white/[0.04] text-xs font-semibold text-white/90">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          Mã
                        </th>
                        <th scope="col" className="px-3.5 py-2.5">
                          Tên hồ sơ
                        </th>
                        <th scope="col" className="px-3.5 py-2.5">
                          Đường dẫn
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          File PDF
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          Ngày tải
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          Người tạo
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {hoSoList.map((doc) => {
                        const isWeb = isSafeHttpUrl(doc.url_ho_so);
                        const isCopied = copiedHoSoId === doc.id;
                        const canEditRow = canModifyOwnedRecord(
                          doc.nguoi_tao,
                          currentUser,
                          canManageProjects
                        );
                        const creatorLabel = resolveCreatorDisplay(
                          doc.nguoi_tao,
                          members,
                          currentUser
                        );
                        return (
                          <tr key={doc.id} className="transition-colors hover:bg-white/[0.10]">
                            <td className="px-3.5 py-2.5 font-mono text-xs font-medium tabular-nums text-sky-200/75 whitespace-nowrap align-top">
                              {doc.id}
                            </td>
                            <td className="px-3.5 py-2.5 font-semibold text-white align-top">
                              <div className="flex items-start gap-2">
                                <FileText
                                  className="mt-0.5 h-4 w-4 shrink-0 text-sky-300"
                                  aria-hidden="true"
                                />
                                <span className="break-words">{doc.ten_ho_so || '—'}</span>
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 align-top">
                              <div className="flex max-w-[230px] items-center gap-1.5">
                                {isWeb ? (
                                  <a
                                    href={doc.url_ho_so.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="truncate font-mono text-xs text-sky-300 hover:text-white hover:underline"
                                    title={doc.url_ho_so}
                                  >
                                    {doc.url_ho_so}
                                  </a>
                                ) : (
                                  <span
                                    className="truncate font-mono text-xs text-sky-100/85"
                                    title={doc.url_ho_so}
                                  >
                                    {doc.url_ho_so || '—'}
                                  </span>
                                )}
                                {doc.url_ho_so ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyHoSoUrl(doc)}
                                    aria-label={`Sao chép đường dẫn của ${doc.ten_ho_so}`}
                                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-sky-200/75 hover:bg-white/[0.10] hover:text-white"
                                  >
                                    {isCopied ? (
                                      <Check
                                        className="h-3.5 w-3.5 text-emerald-200"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                              {doc.file_pdf ? (
                                isSafeHttpUrl(doc.file_pdf) ? (
                                  <a
                                    href={doc.file_pdf.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={doc.file_pdf}
                                    className="inline-flex items-center gap-1 rounded-md border border-rose-300/25 bg-rose-400/15 px-2 py-1 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
                                  >
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                    <span>Mở PDF</span>
                                  </a>
                                ) : (
                                  <span
                                    className="block max-w-[160px] truncate font-mono text-xs text-sky-100/85"
                                    title={doc.file_pdf}
                                  >
                                    {doc.file_pdf}
                                  </span>
                                )
                              ) : (
                                <span className="text-xs text-sky-200/75">—</span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-sky-100/75 whitespace-nowrap align-top">
                              {formatDisplayDateTime(doc.ngay_tai)}
                            </td>
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90">
                                <UserIcon
                                  className="h-3.5 w-3.5 shrink-0 text-sky-200/80"
                                  aria-hidden="true"
                                />
                                <span>{creatorLabel}</span>
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right whitespace-nowrap align-top">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {isWeb ? (
                                  <a
                                    href={doc.url_ho_so.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-sky-300/35 bg-sky-400/15 px-2.5 py-1 text-xs font-medium text-white/90 hover:bg-sky-400/25 hover:text-white whitespace-nowrap"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Mở</span>
                                  </a>
                                ) : null}
                                {canEditRow ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setHoSoModalMode('edit');
                                        setEditingHoSo(doc);
                                        setHoSoModalOpen(true);
                                      }}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Sửa</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteHoSoTarget(doc)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-300/30 bg-rose-400/15 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Xóa</span>
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile List */}
                <div className="divide-y divide-white/10 md:hidden">
                  {hoSoList.map((doc) => {
                    const isWeb = isSafeHttpUrl(doc.url_ho_so);
                    const isCopied = copiedHoSoId === doc.id;
                    const canEditRow = canModifyOwnedRecord(
                      doc.nguoi_tao,
                      currentUser,
                      canManageProjects
                    );
                    const creatorLabel = resolveCreatorDisplay(
                      doc.nguoi_tao,
                      members,
                      currentUser
                    );
                    return (
                      <div key={doc.id} className="space-y-2 py-3.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100/75">
                          <span className="font-mono font-medium tabular-nums">{doc.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDisplayDateTime(doc.ngay_tai)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-white/90">
                            <UserIcon className="h-3 w-3 shrink-0 text-sky-200/80" aria-hidden="true" />
                            <span>Người tạo: {creatorLabel}</span>
                          </span>
                        </div>
                        <p className="break-words text-sm font-semibold text-white">
                          {doc.ten_ho_so}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="truncate font-mono text-xs text-sky-100/85"
                            title={doc.url_ho_so}
                          >
                            {doc.url_ho_so || '—'}
                          </span>
                          {doc.url_ho_so ? (
                            <button
                              type="button"
                              onClick={() => void handleCopyHoSoUrl(doc)}
                              aria-label={`Sao chép đường dẫn của ${doc.ten_ho_so}`}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-sky-200/75 hover:bg-white/[0.10] hover:text-white"
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-200" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          ) : null}
                        </div>
                        {doc.file_pdf ? (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-medium text-rose-200">PDF:</span>
                            {isSafeHttpUrl(doc.file_pdf) ? (
                              <a
                                href={doc.file_pdf.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={doc.file_pdf}
                                className="inline-flex items-center gap-1 font-medium text-rose-200 hover:text-rose-100 hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                <span>Mở file PDF</span>
                              </a>
                            ) : (
                              <span
                                className="truncate font-mono text-sky-100/85"
                                title={doc.file_pdf}
                              >
                                {doc.file_pdf}
                              </span>
                            )}
                          </div>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {isWeb ? (
                            <a
                              href={doc.url_ho_so.trim()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-medium text-white/90 hover:bg-sky-400/25 hover:text-white whitespace-nowrap"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Mở</span>
                            </a>
                          ) : null}
                          {canEditRow ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setHoSoModalMode('edit');
                                  setEditingHoSo(doc);
                                  setHoSoModalOpen(true);
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteHoSoTarget(doc)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Xóa</span>
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )
            ) : relatedTab === 'files' ? (
              loadingFiles ? (
              <div className="divide-y divide-white/10">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex animate-pulse items-center gap-4 py-3.5">
                    <div className="h-4 w-16 rounded bg-white/15" />
                    <div className="h-4 flex-1 rounded bg-white/10" />
                    <div className="h-8 w-24 rounded bg-white/15" />
                  </div>
                ))}
              </div>
            ) : filesError ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Không thể tải danh sách file
                </p>
                <p className="mt-1 max-w-md text-sm text-sky-100/80">{filesError}</p>
                <button
                  type="button"
                  onClick={() => void loadFiles(false)}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 hover:bg-white/[0.16] hover:text-white"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : files.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-400/15 text-sky-100/80">
                  <FolderOpen className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Chưa có file nào cho dự án này
                </p>
                <p className="mt-1 max-w-sm text-sm text-sky-100/75">
                  Thêm file để tự động gắn với mã dự án{' '}
                  <span className="font-mono font-medium text-white">{project.id}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFileModalMode('create');
                    setEditingFile(null);
                    setFileModalOpen(true);
                  }}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0990c7]"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  <span>+ Thêm file</span>
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-lg border border-white/20 bg-white/[0.04] md:block">
                  <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead className="border-b border-white/12 bg-white/[0.04] text-xs font-semibold text-white/90">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          ID
                        </th>
                        <th scope="col" className="px-3.5 py-2.5">
                          Tên file
                        </th>
                        <th scope="col" className="px-3.5 py-2.5">
                          Đường dẫn
                        </th>
                        <th scope="col" className="px-3.5 py-2.5">
                          Ghi chú
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          Ngày tạo
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          Người tạo
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {files.map((item) => {
                        const isWeb = isSafeHttpUrl(item.duong_dan);
                        const isCopied = copiedFileId === item.id;
                        const canEditRow = canModifyOwnedRecord(
                          item.nguoi_tao,
                          currentUser,
                          canManageProjects
                        );
                        const creatorLabel = resolveCreatorDisplay(
                          item.nguoi_tao,
                          members,
                          currentUser
                        );
                        return (
                          <tr key={item.id} className="transition-colors hover:bg-white/[0.10]">
                            <td className="px-3.5 py-2.5 font-mono text-xs font-medium tabular-nums text-sky-200/75 whitespace-nowrap align-top">
                              #{item.id}
                            </td>
                            <td className="px-3.5 py-2.5 font-semibold text-white align-top">
                              <div className="flex items-start gap-2">
                                {isWeb ? (
                                  <Link2
                                    className="mt-0.5 h-4 w-4 shrink-0 text-sky-300"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <FolderOpen
                                    className="mt-0.5 h-4 w-4 shrink-0 text-sky-200/80"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="break-words">{item.ten_file || '—'}</span>
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 align-top">
                              <div className="flex max-w-[230px] items-center gap-1.5">
                                {isWeb ? (
                                  <a
                                    href={item.duong_dan.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="truncate font-mono text-xs text-sky-300 hover:text-white hover:underline"
                                    title={item.duong_dan}
                                  >
                                    {item.duong_dan}
                                  </a>
                                ) : (
                                  <span
                                    className="truncate font-mono text-xs text-sky-100/85"
                                    title={item.duong_dan}
                                  >
                                    {item.duong_dan || '—'}
                                  </span>
                                )}
                                {item.duong_dan ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyFilePath(item)}
                                    aria-label={`Sao chép đường dẫn của ${item.ten_file}`}
                                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-sky-200/75 hover:bg-white/[0.10] hover:text-white"
                                  >
                                    {isCopied ? (
                                      <Check
                                        className="h-3.5 w-3.5 text-emerald-200"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                ) : null}
                              </div>
                            </td>
                            <td className="max-w-[200px] px-3.5 py-2.5 text-xs text-sky-100/85 whitespace-pre-line align-top">
                              {item.ghi_chu?.trim() || '—'}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-sky-100/75 whitespace-nowrap align-top">
                              {formatDisplayDateTime(item.ngay_tao)}
                            </td>
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90">
                                <UserIcon
                                  className="h-3.5 w-3.5 shrink-0 text-sky-200/80"
                                  aria-hidden="true"
                                />
                                <span>{creatorLabel}</span>
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right whitespace-nowrap align-top">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {isWeb ? (
                                  <a
                                    href={item.duong_dan.trim()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-sky-300/35 bg-sky-400/15 px-2.5 py-1 text-xs font-medium text-white/90 hover:bg-sky-400/25 hover:text-white whitespace-nowrap"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Mở</span>
                                  </a>
                                ) : null}
                                {canEditRow ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFileModalMode('edit');
                                        setEditingFile(item);
                                        setFileModalOpen(true);
                                      }}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Sửa</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteFileTarget(item)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-300/30 bg-rose-400/15 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Xóa</span>
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile List */}
                <div className="divide-y divide-white/10 md:hidden">
                  {files.map((item) => {
                    const isWeb = isSafeHttpUrl(item.duong_dan);
                    const isCopied = copiedFileId === item.id;
                    const canEditRow = canModifyOwnedRecord(
                      item.nguoi_tao,
                      currentUser,
                      canManageProjects
                    );
                    const creatorLabel = resolveCreatorDisplay(
                      item.nguoi_tao,
                      members,
                      currentUser
                    );
                    return (
                      <div key={item.id} className="space-y-2 py-3.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100/75">
                          <span className="font-mono font-medium tabular-nums">#{item.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{isWeb ? 'Liên kết web' : 'Nội bộ'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDisplayDateTime(item.ngay_tao)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-white/90">
                            <UserIcon className="h-3 w-3 shrink-0 text-sky-200/80" aria-hidden="true" />
                            <span>Người tạo: {creatorLabel}</span>
                          </span>
                        </div>
                        <p className="flex items-center gap-2 break-words text-sm font-semibold text-white">
                          {isWeb ? (
                            <Link2 className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                          ) : (
                            <FolderOpen
                              className="h-4 w-4 shrink-0 text-sky-200/80"
                              aria-hidden="true"
                            />
                          )}
                          <span>{item.ten_file}</span>
                        </p>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="truncate font-mono text-xs text-sky-100/85"
                            title={item.duong_dan}
                          >
                            {item.duong_dan || '—'}
                          </span>
                          {item.duong_dan ? (
                            <button
                              type="button"
                              onClick={() => void handleCopyFilePath(item)}
                              aria-label={`Sao chép đường dẫn của ${item.ten_file}`}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-sky-200/75 hover:bg-white/[0.10] hover:text-white"
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-200" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          ) : null}
                        </div>
                        {item.ghi_chu ? (
                          <p className="whitespace-pre-line text-xs text-sky-100/85">
                            {item.ghi_chu}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {isWeb ? (
                            <a
                              href={item.duong_dan.trim()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-medium text-white/90 hover:bg-sky-400/25 hover:text-white whitespace-nowrap"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Mở</span>
                            </a>
                          ) : null}
                          {canEditRow ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setFileModalMode('edit');
                                  setEditingFile(item);
                                  setFileModalOpen(true);
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteFileTarget(item)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Xóa</span>
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )
            ) : relatedTab === 'congviec' ? (
              <CongViecTabPanel
                projectId={project.id}
                isAdmin={canManageProjects}
                onNotify={onNotify}
                onCountChange={setCongViecCount}
                createTrigger={congViecCreateTrigger}
                refreshTrigger={congViecRefreshTrigger}
              />
            ) : relatedTab === 'tasks' ? (
              <TasksTabPanel
                projectId={project.id}
                onNotify={onNotify}
                onCountChange={setTaskCount}
                createTrigger={taskCreateTrigger}
                refreshTrigger={taskRefreshTrigger}
                onSelectedTaskChange={setHasSelectedTask}
              />
            ) : loadingThietBi ? (
              <div className="divide-y divide-white/10">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex animate-pulse items-center gap-4 py-3.5">
                    <div className="h-4 w-20 rounded bg-white/15" />
                    <div className="h-4 flex-1 rounded bg-white/10" />
                    <div className="h-8 w-24 rounded bg-white/15" />
                  </div>
                ))}
              </div>
            ) : thietBiError ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Không thể tải danh sách thiết bị
                </p>
                <p className="mt-1 max-w-md text-sm text-sky-100/80">{thietBiError}</p>
                <button
                  type="button"
                  onClick={() => void loadThietBi(false)}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 hover:bg-white/[0.16] hover:text-white"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : thietBiList.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-400/15 text-sky-100/80">
                  <ShoppingCart className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Chưa có thiết bị nào cho dự án này
                </p>
                <p className="mt-1 max-w-sm text-sm text-sky-100/75">
                  Thêm thiết bị để tự động gắn với mã dự án{' '}
                  <span className="font-mono font-medium text-white">{project.id}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setThietBiModalMode('create');
                    setEditingThietBi(null);
                    setThietBiModalOpen(true);
                  }}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0990c7]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>+ Thêm thiết bị</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-white/20 bg-white/[0.04]">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead className="border-b border-white/12 bg-white/[0.04] text-xs font-semibold text-white/90">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                        STT
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                        Mã
                      </th>
                      <th scope="col" className="px-3.5 py-2.5">
                        Tên thiết bị
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                        Đơn vị
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        Số lượng
                      </th>
                      <th scope="col" className="px-3.5 py-2.5">
                        Ghi chú
                      </th>
                      {extraThietBiKeys.map((key) => (
                        <th key={key} scope="col" className="px-3.5 py-2.5 whitespace-nowrap">
                          {key}
                        </th>
                      ))}
                      <th scope="col" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {sortedThietBiList.map((item, idx) => (
                      <tr key={item.id} className="transition-colors hover:bg-white/[0.10]">
                        <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-sky-100/75 whitespace-nowrap">
                          {item.stt !== null && item.stt !== undefined ? item.stt : idx + 1}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-xs font-medium tabular-nums text-sky-200/75 whitespace-nowrap">
                          {item.id}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-white">
                          {item.ten_thiet_bi}
                        </td>
                        <td className="px-3.5 py-2.5 text-white/90 whitespace-nowrap">
                          {item.don_vi || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-sm font-semibold tabular-nums text-sky-300 whitespace-nowrap">
                          {formatQuantity(item.so_luong)}
                        </td>
                        <td className="max-w-[260px] px-3.5 py-2.5 text-xs text-sky-100/85 whitespace-pre-line">
                          {item.ghi_chu || '—'}
                        </td>
                        {extraThietBiKeys.map((key) => (
                          <td
                            key={key}
                            className="px-3.5 py-2.5 text-xs text-sky-100/85 whitespace-nowrap"
                          >
                            {formatExtraValue(item[key])}
                          </td>
                        ))}
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setThietBiModalMode('edit');
                                setEditingThietBi(item);
                                setThietBiModalOpen(true);
                              }}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteThietBiTarget(item)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-300/30 bg-rose-400/15 px-2.5 py-1 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-white/20 bg-white/[0.04] text-xs font-medium text-white/90">
                    <tr>
                      <td colSpan={7 + extraThietBiKeys.length} className="px-3.5 py-2.5">
                        Tổng số mục:{' '}
                        <span className="font-mono font-semibold tabular-nums text-white">
                          {thietBiList.length}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      <HoSoModal
        open={hoSoModalOpen}
        mode={hoSoModalMode}
        initialHoSo={editingHoSo}
        projects={[project]}
        fixedProjectId={project.id}
        submitting={submittingHoSo}
        onClose={() => {
          if (!submittingHoSo) setHoSoModalOpen(false);
        }}
        onSubmit={handleHoSoModalSubmit}
      />

      <FileManagerModal
        open={fileModalOpen}
        mode={fileModalMode}
        initialFile={editingFile}
        projects={[project]}
        fixedProjectId={project.id}
        submitting={submittingFile}
        onClose={() => {
          if (!submittingFile) setFileModalOpen(false);
        }}
        onSubmit={handleFileModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteHoSoTarget)}
        title="Xác nhận xóa hồ sơ"
        description={
          deleteHoSoTarget
            ? `Bạn có chắc chắn muốn xóa hồ sơ "${deleteHoSoTarget.ten_ho_so}" (${deleteHoSoTarget.id})? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa hồ sơ"
        loading={deletingHoSo}
        onConfirm={() => void handleConfirmDeleteHoSo()}
        onCancel={() => {
          if (!deletingHoSo) setDeleteHoSoTarget(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteFileTarget)}
        title="Xác nhận xóa file"
        description={
          deleteFileTarget
            ? `Bạn có chắc chắn muốn xóa file "${deleteFileTarget.ten_file}" (#${deleteFileTarget.id})? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa file"
        loading={deletingFile}
        onConfirm={() => void handleConfirmDeleteFile()}
        onCancel={() => {
          if (!deletingFile) setDeleteFileTarget(null);
        }}
      />

      <ThietBiModal
        open={thietBiModalOpen}
        mode={thietBiModalMode}
        initialItem={editingThietBi}
        projects={[project]}
        fixedProjectId={project.id}
        suggestedStt={nextThietBiStt}
        submitting={submittingThietBi}
        onClose={() => {
          if (!submittingThietBi) setThietBiModalOpen(false);
        }}
        onSubmit={handleThietBiModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteThietBiTarget)}
        title="Xác nhận xóa thiết bị"
        description={
          deleteThietBiTarget
            ? `Bạn có chắc chắn muốn xóa thiết bị "${deleteThietBiTarget.ten_thiet_bi}" (${deleteThietBiTarget.id})? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa thiết bị"
        loading={deletingThietBi}
        onConfirm={() => void handleConfirmDeleteThietBi()}
        onCancel={() => {
          if (!deletingThietBi) setDeleteThietBiTarget(null);
        }}
      />

      <ProjectPermissionsModal
        open={permModalOpen}
        mode="project"
        targetProject={project}
        members={members}
        initialSelectedIds={permSelectedUserIds}
        saving={permSaving}
        missingTable={permMissingTable}
        onClose={() => {
          if (!permSaving) setPermModalOpen(false);
        }}
        onSave={async (selectedUserIds) => {
          setPermSaving(true);
          try {
            await replaceProjectMemberPermissions(project.id, selectedUserIds);
            setPermSelectedUserIds(selectedUserIds);
            setMembersRefreshTrigger((n) => n + 1);
            setPermModalOpen(false);
            onNotify(
              'success',
              'Cập nhật phân quyền thành công',
              `Đã cấp quyền xem dự án "${project.ten_du_an}" cho ${selectedUserIds.length} thành viên.`
            );
          } catch (err) {
            if (isMissingPermissionsTableError(err)) {
              setPermMissingTable(true);
            } else {
              const msg = err instanceof Error ? err.message : 'Không thể lưu phân quyền.';
              onNotify('error', 'Lưu phân quyền thất bại', msg);
            }
          } finally {
            setPermSaving(false);
          }
        }}
      />
    </div>
  );
}
