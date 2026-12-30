import {
  AlertCircle,
  ArrowLeft,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Ruler,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createKhoiLuong,
  deleteKhoiLuong,
  fetchKhoiLuongByCongTac,
  updateKhoiLuong,
} from '../services/supabaseApi';
import type {
  CongTacItem,
  KhoiLuongChiTietItem,
  KhoiLuongChiTietPayload,
  ToastType,
} from '../types';
import { convertDriveLink, getDriveFallbackUrl, getOriginalDriveUrl } from '../utils/drive';
import { ConfirmModal } from './ConfirmModal';
import { QuantityModal } from './QuantityModal';
import { StatusBadge } from './StatusBadge';

interface TaskDetailViewProps {
  task: CongTacItem;
  onBack: () => void;
  onEditTask: (task: CongTacItem) => void;
  onDeleteTask: (task: CongTacItem) => void;
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

const KNOWN_QUANTITY_COLUMNS = new Set(['id', 'cong_tac_id', 'vi_tri', 'khoi_luong', 'ghi_chu']);

function formatQty(val?: number | null): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(Number(val).toFixed(4)).toLocaleString('vi-VN', {
    maximumFractionDigits: 4,
  });
}

function formatExtraValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function sanitizeFilename(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

export function TaskDetailView({
  task,
  onBack,
  onEditTask,
  onDeleteTask,
  onNotify,
}: TaskDetailViewProps) {
  const [rows, setRows] = useState<KhoiLuongChiTietItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [imgStage, setImgStage] = useState<'primary' | 'fallback' | 'failed'>('primary');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxStage, setLightboxStage] = useState<'primary' | 'fallback' | 'failed'>('primary');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingRow, setEditingRow] = useState<KhoiLuongChiTietItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<KhoiLuongChiTietItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const primaryImgUrl = convertDriveLink(task.link_ban_ve);
  const fallbackImgUrl = getDriveFallbackUrl(task.link_ban_ve);
  const originalDriveUrl = getOriginalDriveUrl(task.link_ban_ve);
  const activeImgSrc =
    imgStage === 'primary' ? primaryImgUrl : imgStage === 'fallback' ? fallbackImgUrl : '';
  const activeLightboxSrc =
    lightboxStage === 'primary'
      ? primaryImgUrl
      : lightboxStage === 'fallback'
        ? fallbackImgUrl
        : '';

  useEffect(() => {
    setImgStage('primary');
    setLightboxStage('primary');
  }, [task.id, task.link_ban_ve]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen]);

  const loadQuantities = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await fetchKhoiLuongByCongTac(task.id);
        setRows(Array.isArray(data) ? data : []);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải bảng khối lượng chi tiết.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [task.id]
  );

  useEffect(() => {
    void loadQuantities(false);
  }, [loadQuantities]);

  const extraColumns = useMemo(() => {
    const extras: string[] = [];
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!KNOWN_QUANTITY_COLUMNS.has(key) && !extras.includes(key)) {
          extras.push(key);
        }
      }
    }
    return extras;
  }, [rows]);

  const totalVolume = useMemo(() => {
    const sum = rows.reduce((acc, item) => {
      const val = Number(item.khoi_luong ?? 0);
      return acc + (Number.isFinite(val) ? val : 0);
    }, 0);
    return Math.round(sum * 10000) / 10000;
  }, [rows]);

  const handleModalSubmit = async (
    payload: KhoiLuongChiTietPayload,
    mode: 'create' | 'edit'
  ) => {
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createKhoiLuong(payload);
        onNotify(
          'success',
          'Thêm khối lượng thành công',
          `Đã lưu "${payload.vi_tri}" (${formatQty(payload.khoi_luong)} ${task.don_vi ?? ''}).`
        );
      } else if (editingRow) {
        const updatedRows = await updateKhoiLuong(editingRow.id, {
          cong_tac_id: task.id,
          vi_tri: payload.vi_tri,
          khoi_luong: payload.khoi_luong,
          ghi_chu: payload.ghi_chu,
        });
        const updated = updatedRows[0];
        if (updated) {
          setRows((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
        }
        onNotify('success', 'Cập nhật khối lượng thành công', `Đã lưu "${payload.vi_tri}".`);
      }
      setModalOpen(false);
      await loadQuantities(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm khối lượng thất bại' : 'Cập nhật khối lượng thất bại',
        msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteKhoiLuong(deleteTarget.id);
      onNotify(
        'success',
        'Xóa dòng khối lượng thành công',
        `Đã xóa "${deleteTarget.vi_tri || deleteTarget.id}".`
      );
      setDeleteTarget(null);
      await loadQuantities(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa dòng khối lượng.';
      onNotify('error', 'Xóa thất bại', msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (rows.length === 0) {
      onNotify('info', 'Chưa có dữ liệu', 'Bảng khối lượng đang trống, không có gì để xuất.');
      return;
    }

    const headers = [
      'STT',
      'Mã',
      'Vị trí',
      `Khối lượng (${task.don_vi || 'đơn vị'})`,
      'Ghi chú',
      ...extraColumns,
    ];

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((item, idx) =>
        [
          idx + 1,
          item.id,
          item.vi_tri ?? '',
          item.khoi_luong ?? 0,
          item.ghi_chu ?? '',
          ...extraColumns.map((col) => formatExtraValue(item[col])),
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
      [
        '',
        '',
        'TỔNG KHỐI LƯỢNG',
        totalVolume,
        task.don_vi ?? '',
        ...extraColumns.map(() => ''),
      ]
        .map(escapeCsvCell)
        .join(','),
    ];

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = sanitizeFilename(task.ten_cong_tac || task.id) || 'khoi_luong';
    link.download = `KhoiLuong_${safeName}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onNotify('success', 'Xuất file CSV thành công', `Đã tải bảng khối lượng (${rows.length} dòng).`);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 border-b border-white/12 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quay lại danh sách Công tác</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onEditTask(task)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white whitespace-nowrap"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sửa thông tin công tác</span>
            </button>
            <button
              type="button"
              onClick={() => onDeleteTask(task)}
              aria-label={`Xóa công tác ${task.ten_cong_tac}`}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-1.5 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Xóa</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100/75">
              <span className="font-mono font-medium tabular-nums">{task.id}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-white/90">
                <Layers className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                {task.tang_khu_vuc || 'Chưa phân tầng'}
              </span>
              {task.don_vi ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Ruler className="h-3.5 w-3.5 text-sky-200/80" aria-hidden="true" />
                    Đơn vị: <strong className="font-semibold text-white">{task.don_vi}</strong>
                  </span>
                </>
              ) : null}
            </div>
            <h3 className="mt-1 break-words text-lg font-bold tracking-tight text-white sm:text-xl">
              {task.ten_cong_tac}
            </h3>
            {task.ghi_chu ? (
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-sky-100/85">
                {task.ghi_chu}
              </p>
            ) : null}
          </div>

          <div className="self-start">
            <StatusBadge status={task.trang_thai} tone="dark" />
          </div>
        </div>
      </div>

      {/* Main Layout: Drawing (Top / Left on xl) + Quantity Table (Bottom / Right on xl) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Drawing Preview Card */}
        <div className="xl:col-span-5">
          <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.04]">
            <div className="flex items-center justify-between gap-2 border-b border-white/12 bg-white/[0.04] px-4 py-2.5">
              <h4 className="text-xs font-semibold text-white">Bản vẽ mặt bằng</h4>
              {originalDriveUrl ? (
                <a
                  href={originalDriveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 hover:text-white hover:underline whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mở file gốc trên Drive</span>
                </a>
              ) : null}
            </div>

            {activeImgSrc && imgStage !== 'failed' ? (
              <button
                type="button"
                onClick={() => {
                  setLightboxStage('primary');
                  setLightboxOpen(true);
                }}
                aria-label="Phóng to bản vẽ mặt bằng"
                className="group relative block w-full overflow-hidden bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-200/70"
              >
                <img
                  src={activeImgSrc}
                  alt={`Bản vẽ mặt bằng - ${task.ten_cong_tac}`}
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (imgStage === 'primary' && fallbackImgUrl) {
                      setImgStage('fallback');
                    } else {
                      setImgStage('failed');
                    }
                  }}
                  className="aspect-[16/10] w-full bg-black/60 object-contain transition-transform duration-200 group-hover:scale-[1.02] xl:aspect-[4/3]"
                />
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-opacity group-hover:bg-slate-950">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Phóng to</span>
                </span>
              </button>
            ) : (
              <div className="flex flex-col items-center justify-center bg-black/60 px-5 py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-400/15 text-sky-100/80">
                  <ImageIcon className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-2.5 text-sm font-medium text-white">
                  {task.link_ban_ve
                    ? 'Không thể hiển thị ảnh xem trước'
                    : 'Chưa gắn bản vẽ mặt bằng'}
                </p>
                <p className="mt-1 max-w-xs text-xs text-sky-100/75">
                  {task.link_ban_ve
                    ? 'File có thể là PDF hoặc chưa mở quyền xem công khai. Bạn có thể mở trực tiếp trên Drive.'
                    : 'Bấm "Sửa thông tin công tác" để thêm đường dẫn Google Drive của bản vẽ.'}
                </p>
                {originalDriveUrl ? (
                  <a
                    href={originalDriveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0990c7]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mở file gốc trên Drive</span>
                  </a>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {/* Quantity Detail Table (exact database columns) */}
        <div className="xl:col-span-7">
          <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.04]">
            {/* Table Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/12 bg-white/[0.04] px-4 py-3">
              <div>
                <h4 className="text-sm font-semibold text-white">
                  Bảng khối lượng chi tiết
                </h4>
                <p className="font-mono text-xs text-sky-100/80 tabular-nums">
                  {rows.length} dòng · Tổng: {formatQty(totalVolume)} {task.don_vi ?? ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadQuantities(true)}
                  disabled={loading || refreshing}
                  aria-label="Làm mới bảng khối lượng"
                  className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={rows.length === 0}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-300/30 bg-emerald-400/18 px-3 py-1.5 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-400/28 disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xuất Excel (.csv)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setModalMode('create');
                    setEditingRow(null);
                    setModalOpen(true);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0990c7] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thêm dòng khối lượng</span>
                </button>
              </div>
            </div>

            {/* Table Content */}
            {loading ? (
              <div className="divide-y divide-white/10 p-4">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="flex animate-pulse items-center gap-3 py-3">
                    <div className="h-4 w-16 rounded bg-white/15" />
                    <div className="h-4 flex-1 rounded bg-white/10" />
                    <div className="h-4 w-16 rounded bg-white/15" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-2.5 text-sm font-semibold text-white">
                  Không thể tải bảng khối lượng
                </p>
                <p className="mt-1 max-w-md text-xs text-sky-100/80">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadQuantities(false)}
                  className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-400/15 text-sky-100/80">
                  <Ruler className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-2.5 text-sm font-semibold text-white">
                  Chưa có dòng khối lượng nào
                </p>
                <p className="mt-1 max-w-sm text-xs text-sky-100/75">
                  Thêm vị trí và khối lượng đầu tiên để cộng tổng khối lượng cho công tác này.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setModalMode('create');
                    setEditingRow(null);
                    setModalOpen(true);
                  }}
                  className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0990c7]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thêm dòng khối lượng</span>
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-white/12 bg-white/[0.04] text-xs font-semibold text-white/90">
                        <th className="px-4 py-2.5 whitespace-nowrap">Mã</th>
                        <th className="px-4 py-2.5">Vị trí</th>
                        <th className="px-4 py-2.5 text-right whitespace-nowrap">
                          Khối lượng{task.don_vi ? ` (${task.don_vi})` : ''}
                        </th>
                        <th className="px-4 py-2.5">Ghi chú</th>
                        {extraColumns.map((col) => (
                          <th key={col} className="px-4 py-2.5 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                        <th className="px-4 py-2.5 text-right whitespace-nowrap">Hành động</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 text-sm">
                      {rows.map((item) => (
                        <tr key={item.id} className="transition-colors hover:bg-white/[0.10]">
                          <td className="px-4 py-3 font-mono text-xs font-medium text-sky-100/75 tabular-nums whitespace-nowrap align-top">
                            {item.id}
                          </td>
                          <td className="px-4 py-3 font-medium text-white align-top">
                            {item.vi_tri || '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-sky-300 whitespace-nowrap align-top">
                            {formatQty(item.khoi_luong)}
                          </td>
                          <td className="px-4 py-3 text-sky-100/85 align-top">
                            <p className="whitespace-pre-line break-words">
                              {item.ghi_chu || '—'}
                            </p>
                          </td>
                          {extraColumns.map((col) => (
                            <td key={col} className="px-4 py-3 text-sky-100/85 align-top">
                              {formatExtraValue(item[col])}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-right whitespace-nowrap align-top">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setModalMode('edit');
                                  setEditingRow(item);
                                  setModalOpen(true);
                                }}
                                aria-label={`Sửa ${item.vi_tri || item.id}`}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white/95 hover:bg-white/[0.16] hover:text-white"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                aria-label={`Xóa ${item.vi_tri || item.id}`}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-300/30 bg-rose-400/15 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-400/25 hover:text-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-white/20 bg-white/[0.04] text-sm">
                        <td
                          colSpan={2}
                          className="px-4 py-3 text-right font-semibold text-white"
                        >
                          Tổng khối lượng
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-base font-bold tabular-nums text-sky-300 whitespace-nowrap">
                          {formatQty(totalVolume)}
                        </td>
                        <td
                          colSpan={2 + extraColumns.length}
                          className="px-4 py-3 text-xs font-semibold text-white/90 whitespace-nowrap"
                        >
                          {task.don_vi || ''}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-white/10 md:hidden">
                  {rows.map((item) => (
                    <div key={item.id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs text-sky-100/75 tabular-nums">{item.id}</p>
                          <p className="mt-0.5 text-sm font-semibold text-white">
                            {item.vi_tri || '—'}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-sky-300">
                          {formatQty(item.khoi_luong)} {task.don_vi ?? ''}
                        </span>
                      </div>
                      {item.ghi_chu ? (
                        <p className="whitespace-pre-line text-xs text-sky-100/85">{item.ghi_chu}</p>
                      ) : null}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setModalMode('edit');
                            setEditingRow(item);
                            setModalOpen(true);
                          }}
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1 text-xs font-medium text-white/95 hover:bg-white/[0.16]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-1 text-xs font-medium text-rose-100 hover:bg-rose-400/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* Mobile Total Footer */}
                  <div className="flex items-center justify-between bg-white/[0.04] px-4 py-3">
                    <span className="text-xs font-semibold text-white">Tổng khối lượng</span>
                    <span className="font-mono text-base font-bold tabular-nums text-sky-300">
                      {formatQty(totalVolume)} {task.don_vi ?? ''}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Drawing Fullscreen Lightbox */}
      {lightboxOpen ? (
        <div
          className="fixed inset-0 z-[70] flex flex-col bg-slate-950/92 p-4 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Bản vẽ - ${task.ten_cong_tac}`}
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="flex items-center justify-between gap-3 pb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold sm:text-base">
                {task.ten_cong_tac}
              </h3>
              <p className="text-xs text-slate-300">
                {task.tang_khu_vuc || 'Bản vẽ mặt bằng'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {originalDriveUrl ? (
                <a
                  href={originalDriveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mở file gốc trên Drive</span>
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Đóng xem bản vẽ"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div
            className="flex min-h-0 flex-1 items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {activeLightboxSrc && lightboxStage !== 'failed' ? (
              <img
                src={activeLightboxSrc}
                alt={`Bản vẽ mặt bằng - ${task.ten_cong_tac}`}
                referrerPolicy="no-referrer"
                onError={() => {
                  if (lightboxStage === 'primary' && fallbackImgUrl) {
                    setLightboxStage('fallback');
                  } else {
                    setLightboxStage('failed');
                  }
                }}
                className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-8 text-center text-slate-200">
                <ImageIcon className="h-10 w-10 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-medium">Không thể hiển thị ảnh trực tiếp</p>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <QuantityModal
        open={modalOpen}
        mode={modalMode}
        taskId={task.id}
        unit={task.don_vi}
        initialItem={editingRow}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa dòng khối lượng"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa dòng "${deleteTarget.vi_tri || deleteTarget.id}"? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa dòng"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
