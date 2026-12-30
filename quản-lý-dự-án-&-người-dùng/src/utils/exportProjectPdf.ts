import { jsPDF } from 'jspdf';
import {
  autoTable,
  type CellDef,
  type CellHookData,
  type RowInput,
  type Styles,
} from 'jspdf-autotable';
import { fetchCompanyInfo } from '../services/supabaseApi';
import type {
  AuthUser,
  CongTacItem,
  CongViecItem,
  FileManagerItem,
  HoSoItem,
  ProjectItem,
  ThietBiItem,
} from '../types';
import { extractShortCompanyName } from './company';
import { getDriveThumbnailFallback, normalizeCompanyImageUrl } from './drive';

const DEFAULT_LOGO_PATH = '/assets/aistudio/logo_VG_6383fd03.jpg';
const PDF_FONT_NAME = 'DejaVuSans';
const PDF_FONT_REGULAR_PATH = '/fonts/DejaVuSans.ttf';
const PDF_FONT_BOLD_PATH = '/fonts/DejaVuSans-Bold.ttf';

// A4 Portrait (mm)
const PAGE_WIDTH_MM = 210;
const MARGIN_LEFT_MM = 14;
const MARGIN_RIGHT_MM = 14;
const CONTENT_WIDTH_MM = PAGE_WIDTH_MM - MARGIN_LEFT_MM - MARGIN_RIGHT_MM; // 182mm
const CONTINUATION_TOP_MM = 22;
const MARGIN_BOTTOM_MM = 18;

const COLOR_BRAND_BLUE: [number, number, number] = [29, 78, 216]; // #1d4ed8
const COLOR_LINK_BLUE: [number, number, number] = [29, 78, 216]; // #1d4ed8
const COLOR_SLATE_900: [number, number, number] = [15, 23, 42];
const COLOR_SLATE_700: [number, number, number] = [51, 65, 85];
const COLOR_SLATE_600: [number, number, number] = [71, 85, 105];
const COLOR_SLATE_500: [number, number, number] = [100, 116, 139];
const COLOR_SLATE_400: [number, number, number] = [148, 163, 184];
const COLOR_BORDER: [number, number, number] = [226, 232, 240];
const COLOR_HEADER_BG: [number, number, number] = [241, 245, 249];
const COLOR_BANNER_BG: [number, number, number] = [239, 246, 255];
const COLOR_BANNER_TEXT: [number, number, number] = [30, 64, 175];
const COLOR_CARD_BG: [number, number, number] = [248, 250, 252];

interface PdfColumnSpec {
  label: string;
  widthPercent: number;
  align?: 'left' | 'center' | 'right';
}

interface PdfCellSpec {
  text: string;
  url?: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  color?: [number, number, number];
  fontSize?: number;
}

interface PdfRowGroup {
  banner?: string;
  rows: PdfCellSpec[][];
}

interface PdfReportConfig {
  project: ProjectItem;
  reportTitle: string;
  continuationLabel: string;
  sectionTitle: string;
  summaryText: string;
  filenamePrefix: string;
  emptyText: string;
  columns: PdfColumnSpec[];
  groups: PdfRowGroup[];
}

// --- Cached Font Loading (Full Vietnamese Unicode via DejaVuSans) ---

let cachedRegularFontBase64: string | null = null;
let cachedBoldFontBase64: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function fetchFontBase64(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Không thể tải phông chữ PDF (${path}): HTTP ${response.status}`);
  }
  const buffer = await response.arrayBuffer();
  return arrayBufferToBase64(buffer);
}

async function ensureVietnameseFont(doc: jsPDF): Promise<void> {
  if (!cachedRegularFontBase64 || !cachedBoldFontBase64) {
    const [reg, bold] = await Promise.all([
      fetchFontBase64(PDF_FONT_REGULAR_PATH),
      fetchFontBase64(PDF_FONT_BOLD_PATH),
    ]);
    cachedRegularFontBase64 = reg;
    cachedBoldFontBase64 = bold;
  }

  doc.addFileToVFS('DejaVuSans.ttf', cachedRegularFontBase64);
  doc.addFont('DejaVuSans.ttf', PDF_FONT_NAME, 'normal');

  doc.addFileToVFS('DejaVuSans-Bold.ttf', cachedBoldFontBase64);
  doc.addFont('DejaVuSans-Bold.ttf', PDF_FONT_NAME, 'bold');

  doc.setFont(PDF_FONT_NAME, 'normal');
}

// --- Safe Logo Loading ---

interface LoadedImageInfo {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  aspectRatio: number;
}

function loadImageAsDataUrl(url: string, timeoutMs = 3000): Promise<LoadedImageInfo | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    let settled = false;

    const finish = (value: LoadedImageInfo | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          finish(null);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        finish({ dataUrl, format: 'PNG', aspectRatio: w / h });
      } catch {
        // Cross-origin tainted canvas — skip gracefully without breaking export.
        finish(null);
      }
    };

    img.onerror = () => finish(null);
    img.src = url;
  });
}

async function resolveLogoImage(logoUrl: string | null): Promise<LoadedImageInfo | null> {
  const candidates: string[] = [];
  const primary = normalizeCompanyImageUrl(logoUrl);
  const fallbackDrive = getDriveThumbnailFallback(logoUrl);
  if (primary) candidates.push(primary);
  if (fallbackDrive && fallbackDrive !== primary) candidates.push(fallbackDrive);
  if (!candidates.includes(DEFAULT_LOGO_PATH)) candidates.push(DEFAULT_LOGO_PATH);

  for (const candidate of candidates) {
    const loaded = await loadImageAsDataUrl(candidate);
    if (loaded) return loaded;
  }
  return null;
}

// --- Formatting & URL Helpers ---

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractIsoDate(rawDate?: string | null): string {
  if (!rawDate) return '';
  const match = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function formatDisplayDate(rawDate?: string | null): string {
  const iso = extractIsoDate(rawDate);
  if (!iso) return rawDate?.trim() || '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function formatDisplayDateTime(raw?: string | null): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm}`;
}

function formatToday(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
}

function formatQuantity(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 4 });
}

function toSafeFilenameSlug(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'du-an'
  );
}

/**
 * Extracts a clickable absolute URL (preserving full https://... format).
 * Handles standalone URLs, www. domains, and URLs embedded inside text notes.
 */
function extractClickableUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (/^https?:\/\//i.test(trimmed)) {
    const firstToken = trimmed.split(/\s+/)[0];
    return firstToken.replace(/[),.;]+$/, '');
  }

  const embedded = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (embedded?.[0]) {
    return embedded[0].replace(/[),.;]+$/, '');
  }

  if (/^www\.[^\s"'<>]+/i.test(trimmed)) {
    const firstToken = trimmed.split(/\s+/)[0].replace(/[),.;]+$/, '');
    return `https://${firstToken}`;
  }

  return undefined;
}

/**
 * Builds a link cell preserving the exact full URL text (e.g. https://...).
 */
function createLinkCell(raw?: string | null, fontSize = 7): PdfCellSpec {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { text: '—', color: COLOR_SLATE_500, fontSize };
  }
  const url = extractClickableUrl(trimmed);
  if (url) {
    // Ensure displayed text retains full https://... format for both desktop & mobile viewers.
    const displayText = /^https?:\/\//i.test(trimmed) ? trimmed : url;
    return {
      text: displayText,
      url,
      color: COLOR_LINK_BLUE,
      fontSize,
    };
  }
  return {
    text: trimmed,
    color: COLOR_SLATE_600,
    fontSize,
  };
}

// --- Core Vector PDF Renderer (jsPDF + jspdf-autotable) ---

function drawPage1HeaderAndMeta(
  doc: jsPDF,
  config: PdfReportConfig,
  companyName: string,
  logo: LoadedImageInfo | null
): number {
  const { project, reportTitle, sectionTitle, summaryText } = config;
  let y = 13;

  // Header left: Company logo (or company short name)
  if (logo) {
    const logoH = 11;
    const logoW = Math.min(34, logoH * logo.aspectRatio);
    doc.addImage(logo.dataUrl, logo.format, MARGIN_LEFT_MM, y, logoW, logoH, undefined, 'FAST');
    if (companyName) {
      doc.setFont(PDF_FONT_NAME, 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(...COLOR_SLATE_900);
      doc.text(companyName, MARGIN_LEFT_MM + logoW + 3, y + 7);
    }
  } else if (companyName) {
    doc.setFont(PDF_FONT_NAME, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...COLOR_BRAND_BLUE);
    doc.text(companyName, MARGIN_LEFT_MM, y + 7.5);
  }

  // Header right: Report title & export date
  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(reportTitle, PAGE_WIDTH_MM - MARGIN_RIGHT_MM, y + 5, { align: 'right' });

  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text(`Ngày xuất: ${formatToday()}`, PAGE_WIDTH_MM - MARGIN_RIGHT_MM, y + 9.5, {
    align: 'right',
  });

  y += 14.5;

  // Accent divider rule
  doc.setDrawColor(...COLOR_BRAND_BLUE);
  doc.setLineWidth(0.7);
  doc.line(MARGIN_LEFT_MM, y, PAGE_WIDTH_MM - MARGIN_RIGHT_MM, y);
  y += 5;

  // Project Info Card
  const addressText =
    typeof project.dia_chi === 'string' && project.dia_chi.trim() ? project.dia_chi.trim() : '';

  const infoItems: Array<{ label: string; value: string; fullWidth?: boolean }> = [
    { label: 'Dự án', value: project.ten_du_an || '—', fullWidth: true },
    { label: 'Mã dự án', value: project.id || '—' },
    { label: 'Trạng thái', value: project.trang_thai || '—' },
    { label: 'Người phụ trách', value: project.nguoi_phu_trach || '—' },
    { label: 'Ngày tạo', value: formatDisplayDate(project.ngay_tao) },
  ];
  if (addressText) {
    infoItems.push({ label: 'Địa chỉ', value: addressText, fullWidth: true });
  }

  // Measure card height cleanly
  const cardPadX = 4;
  const cardPadY = 3.5;
  const innerWidth = CONTENT_WIDTH_MM - cardPadX * 2;
  const halfWidth = innerWidth / 2 - 2;

  doc.setFontSize(8.5);
  const titleLines = doc.splitTextToSize(project.ten_du_an || '—', innerWidth - 18);
  const addressLines = addressText
    ? doc.splitTextToSize(addressText, innerWidth - 18)
    : [];

  let cardHeight = cardPadY * 2 + titleLines.length * 4 + 10.5;
  if (addressLines.length > 0) {
    cardHeight += 1.5 + addressLines.length * 3.8;
  }

  doc.setFillColor(...COLOR_CARD_BG);
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_LEFT_MM, y, CONTENT_WIDTH_MM, cardHeight, 1.8, 1.8, 'FD');

  let cy = y + cardPadY + 2.8;

  // Row 1: Project Name
  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text('DỰ ÁN:', MARGIN_LEFT_MM + cardPadX, cy);

  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(titleLines, MARGIN_LEFT_MM + cardPadX + 16, cy);
  cy += titleLines.length * 4 + 1.5;

  // Row 2: Mã dự án | Trạng thái
  const col2X = MARGIN_LEFT_MM + cardPadX + halfWidth + 4;

  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text('Mã dự án:', MARGIN_LEFT_MM + cardPadX, cy);
  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(project.id || '—', MARGIN_LEFT_MM + cardPadX + 18, cy);

  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text('Trạng thái:', col2X, cy);
  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(project.trang_thai || '—', col2X + 19, cy);
  cy += 4.6;

  // Row 3: Người phụ trách | Ngày tạo
  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text('Phụ trách:', MARGIN_LEFT_MM + cardPadX, cy);
  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(project.nguoi_phu_trach || '—', MARGIN_LEFT_MM + cardPadX + 18, cy);

  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text('Ngày tạo:', col2X, cy);
  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(formatDisplayDate(project.ngay_tao), col2X + 19, cy);

  if (addressLines.length > 0) {
    cy += 4.6;
    doc.setFont(PDF_FONT_NAME, 'bold');
    doc.setTextColor(...COLOR_SLATE_500);
    doc.text('Địa chỉ:', MARGIN_LEFT_MM + cardPadX, cy);
    doc.setFont(PDF_FONT_NAME, 'normal');
    doc.setTextColor(...COLOR_SLATE_700);
    doc.text(addressLines, MARGIN_LEFT_MM + cardPadX + 18, cy);
  }

  y += cardHeight + 6;

  // Section Title & Summary Bar
  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLOR_SLATE_900);
  doc.text(sectionTitle, MARGIN_LEFT_MM, y);

  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text(summaryText, PAGE_WIDTH_MM - MARGIN_RIGHT_MM, y, { align: 'right' });

  return y + 3;
}

function drawContinuationHeader(
  doc: jsPDF,
  project: ProjectItem,
  continuationLabel: string
): void {
  doc.setFont(PDF_FONT_NAME, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_SLATE_700);
  doc.text(continuationLabel, MARGIN_LEFT_MM, 13);

  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_SLATE_500);
  doc.text(
    `${project.id || ''} — ${project.ten_du_an || ''}`.slice(0, 72),
    PAGE_WIDTH_MM - MARGIN_RIGHT_MM,
    13,
    { align: 'right' }
  );

  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_LEFT_MM, 15.5, PAGE_WIDTH_MM - MARGIN_RIGHT_MM, 15.5);
}

function drawFooter(
  doc: jsPDF,
  project: ProjectItem,
  companyName: string,
  pageNum: number,
  totalPages: number
): void {
  const pageHeight = doc.internal.pageSize.getHeight();
  const footerLineY = pageHeight - 12;
  const footerTextY = pageHeight - 7.5;

  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.25);
  doc.line(MARGIN_LEFT_MM, footerLineY, PAGE_WIDTH_MM - MARGIN_RIGHT_MM, footerLineY);

  doc.setFont(PDF_FONT_NAME, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_SLATE_500);
  const prefix = companyName ? `${companyName} · ` : '';
  const leftText = `${prefix}${project.id || ''} — ${project.ten_du_an || ''}`;
  doc.text(leftText, MARGIN_LEFT_MM, footerTextY, { maxWidth: CONTENT_WIDTH_MM - 28 });

  doc.text(`Trang ${pageNum} / ${totalPages}`, PAGE_WIDTH_MM - MARGIN_RIGHT_MM, footerTextY, {
    align: 'right',
  });
}

async function renderPdfReport(config: PdfReportConfig): Promise<void> {
  const {
    project,
    continuationLabel,
    filenamePrefix,
    emptyText,
    columns,
    groups,
  } = config;

  // Fetch company branding and logo gracefully
  let companyName = '';
  let companyLogoUrl: string | null = null;
  try {
    const info = await fetchCompanyInfo();
    companyName = extractShortCompanyName(info?.ten_cty) || '';
    companyLogoUrl = info?.logo_url?.trim() || null;
  } catch {
    // Proceed with default logo if company info cannot be fetched.
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // Load Vietnamese Unicode TrueType font (DejaVuSans) & logo in parallel
  const [, logo] = await Promise.all([
    ensureVietnameseFont(doc),
    resolveLogoImage(companyLogoUrl),
  ]);

  const startY = drawPage1HeaderAndMeta(doc, config, companyName, logo);

  // Build column width map summing exactly to CONTENT_WIDTH_MM
  const columnStyles: Record<number, Partial<Styles>> = {};
  columns.forEach((col, idx) => {
    columnStyles[idx] = {
      cellWidth: (col.widthPercent / 100) * CONTENT_WIDTH_MM,
      halign: col.align ?? 'left',
    };
  });

  // Build header row
  const head: CellDef[][] = [
    columns.map((col) => ({
      content: col.label,
      styles: {
        halign: col.align ?? 'left',
      },
    })),
  ];

  // Build body rows & collect clickable URLs keyed by `${rowIndex}:${colIndex}`
  const body: RowInput[] = [];
  const linkMap = new Map<string, string>();
  const totalDataRows = groups.reduce((acc, g) => acc + g.rows.length, 0);

  if (totalDataRows === 0) {
    body.push([
      {
        content: emptyText,
        colSpan: columns.length,
        styles: {
          halign: 'center',
          textColor: COLOR_SLATE_500,
          fontStyle: 'normal',
          cellPadding: { top: 8, bottom: 8, left: 4, right: 4 },
        },
      },
    ]);
  } else {
    for (const group of groups) {
      if (group.rows.length === 0) continue;

      if (group.banner) {
        body.push([
          {
            content: group.banner,
            colSpan: columns.length,
            styles: {
              fillColor: COLOR_BANNER_BG,
              textColor: COLOR_BANNER_TEXT,
              fontStyle: 'bold',
              fontSize: 7.8,
              cellPadding: { top: 2.2, bottom: 2.2, left: 3, right: 3 },
            },
          },
        ]);
      }

      for (const rowCells of group.rows) {
        const rowIndex = body.length;
        const formattedRow: CellDef[] = rowCells.map((cell, colIndex) => {
          const url = cell.url ?? extractClickableUrl(cell.text);
          if (url) {
            linkMap.set(`${rowIndex}:${colIndex}`, url);
          }

          return {
            content: cell.text,
            styles: {
              halign: cell.align ?? columns[colIndex]?.align ?? 'left',
              valign: 'top',
              fontStyle: cell.bold ? 'bold' : 'normal',
              fontSize: cell.fontSize ?? (url ? 6.8 : 7.6),
              textColor: url ? COLOR_LINK_BLUE : (cell.color ?? COLOR_SLATE_700),
            },
          };
        });
        body.push(formattedRow);
      }
    }
  }

  autoTable(doc, {
    startY,
    head,
    body,
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    margin: {
      top: CONTINUATION_TOP_MM,
      left: MARGIN_LEFT_MM,
      right: MARGIN_RIGHT_MM,
      bottom: MARGIN_BOTTOM_MM,
    },
    styles: {
      font: PDF_FONT_NAME,
      fontStyle: 'normal',
      fontSize: 7.6,
      cellPadding: { top: 2.2, bottom: 2.2, left: 2.2, right: 2.2 },
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      textColor: COLOR_SLATE_700,
      overflow: 'linebreak',
      valign: 'top',
    },
    headStyles: {
      font: PDF_FONT_NAME,
      fontStyle: 'bold',
      fontSize: 7.6,
      fillColor: COLOR_HEADER_BG,
      textColor: COLOR_SLATE_900,
      lineColor: COLOR_BORDER,
      lineWidth: 0.25,
      cellPadding: { top: 2.6, bottom: 2.6, left: 2.2, right: 2.2 },
      valign: 'middle',
    },
    columnStyles,
    didDrawCell: (data: CellHookData) => {
      if (data.section !== 'body') return;
      const cellUrl = linkMap.get(`${data.row.index}:${data.column.index}`);
      if (!cellUrl) return;

      // 1. Attach clickable PDF hyperlink annotation across the entire cell box
      doc.link(data.cell.x, data.cell.y, data.cell.width, data.cell.height, {
        url: cellUrl,
      });

      // 2. Draw crisp blue underlines directly below every wrapped line of link text
      const lines = Array.isArray(data.cell.text)
        ? data.cell.text
        : [String(data.cell.text ?? '')];
      const fontSizePt = data.cell.styles.fontSize || 7;
      const scaleFactor = doc.internal.scaleFactor || 1;
      const fontSizeMm = fontSizePt / scaleFactor;
      const lineHeightMm = fontSizeMm * doc.getLineHeightFactor();
      const textPos = data.cell.getTextPos();
      const halign = data.cell.styles.halign;

      const lineCount = lines.length || 1;
      const valign = data.cell.styles.valign;
      // Match jspdf-autotable's autoTableText baseline offset (PHYSICAL_LINE_HEIGHT = 1.15)
      let firstBaselineY = textPos.y + fontSizeMm * 0.85;
      if (valign === 'middle') {
        firstBaselineY -= (lineCount / 2) * lineHeightMm;
      } else if (valign === 'bottom') {
        firstBaselineY -= lineCount * lineHeightMm;
      }

      doc.setFont(PDF_FONT_NAME, data.cell.styles.fontStyle === 'bold' ? 'bold' : 'normal');
      doc.setFontSize(fontSizePt);
      doc.setDrawColor(...COLOR_LINK_BLUE);
      doc.setLineWidth(0.16);

      lines.forEach((line, idx) => {
        if (!line) return;
        const lineWidth = doc.getTextWidth(line);
        let xStart = textPos.x;
        if (halign === 'right') {
          xStart = textPos.x - lineWidth;
        } else if (halign === 'center') {
          xStart = textPos.x - lineWidth / 2;
        }
        const yUnderline = firstBaselineY + idx * lineHeightMm + fontSizeMm * 0.14;
        doc.line(xStart, yUnderline, xStart + lineWidth, yUnderline);
      });
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader(doc, project, continuationLabel);
      }
    },
  });

  // Stamp footer with accurate total page count across all pages
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    doc.setPage(pageNum);
    drawFooter(doc, project, companyName, pageNum, totalPages);
  }

  const fileName = `${filenamePrefix}-${toSafeFilenameSlug(project.id || project.ten_du_an)}.pdf`;
  doc.save(fileName);
}

// --- 1. Công tác & Khối lượng ---

export async function exportTasksToPdf({
  project,
  tasks,
  quantitiesByTaskId,
}: {
  project: ProjectItem;
  tasks: CongTacItem[];
  quantitiesByTaskId: Map<string, number>;
}): Promise<void> {
  const hasAnyDrawingLink = tasks.some((t) => Boolean(extractClickableUrl(t.link_ban_ve)));

  const map = new Map<string, CongTacItem[]>();
  for (const task of tasks) {
    const key = (task.tang_khu_vuc ?? '').trim() || 'Chưa phân tầng';
    const list = map.get(key) ?? [];
    list.push(task);
    map.set(key, list);
  }

  const floorGroups = Array.from(map.entries())
    .map(([floor, items]) => ({ floor, items }))
    .sort((a, b) => {
      if (a.floor === 'Chưa phân tầng' && b.floor !== 'Chưa phân tầng') return 1;
      if (a.floor !== 'Chưa phân tầng' && b.floor === 'Chưa phân tầng') return -1;
      return a.floor.localeCompare(b.floor, 'vi', { numeric: true });
    });

  const groups: PdfRowGroup[] = floorGroups.map((g) => ({
    banner: `${g.floor} (${g.items.length} công tác)`,
    rows: g.items.map((task, idx) => {
      const qty = quantitiesByTaskId.get(task.id);
      const baseRow: PdfCellSpec[] = [
        { text: String(idx + 1), align: 'center', color: COLOR_SLATE_500, fontSize: 7.2 },
        { text: task.id || '—', color: COLOR_SLATE_600, fontSize: 7 },
        { text: task.ten_cong_tac || '—', bold: true, color: COLOR_SLATE_900 },
        { text: task.don_vi?.trim() || '—', color: COLOR_SLATE_700 },
        {
          text: formatQuantity(qty),
          align: 'right',
          bold: qty !== undefined,
          color: qty !== undefined ? COLOR_BRAND_BLUE : COLOR_SLATE_400,
        },
      ];
      if (hasAnyDrawingLink) {
        baseRow.push(createLinkCell(task.link_ban_ve, 6.6));
      }
      baseRow.push({ text: task.ghi_chu?.trim() || '—', color: COLOR_SLATE_600, fontSize: 7.2 });
      return baseRow;
    }),
  }));

  const columns: PdfColumnSpec[] = hasAnyDrawingLink
    ? [
        { label: 'STT', widthPercent: 5, align: 'center' },
        { label: 'Mã', widthPercent: 11 },
        { label: 'Tên công tác', widthPercent: 25 },
        { label: 'Đơn vị', widthPercent: 8 },
        { label: 'Khối lượng', widthPercent: 10, align: 'right' },
        { label: 'Bản vẽ', widthPercent: 23 },
        { label: 'Ghi chú', widthPercent: 18 },
      ]
    : [
        { label: 'STT', widthPercent: 6, align: 'center' },
        { label: 'Mã', widthPercent: 14 },
        { label: 'Tên công tác', widthPercent: 33 },
        { label: 'Đơn vị', widthPercent: 10 },
        { label: 'Khối lượng', widthPercent: 13, align: 'right' },
        { label: 'Ghi chú', widthPercent: 24 },
      ];

  await renderPdfReport({
    project,
    reportTitle: 'BẢNG DANH SÁCH CÔNG TÁC',
    continuationLabel: 'Danh sách công tác & khối lượng (tiếp theo)',
    sectionTitle: 'Bảng danh sách công tác',
    summaryText: `Tổng: ${tasks.length} công tác · ${floorGroups.length} tầng/khu vực`,
    filenamePrefix: 'cong-tac',
    emptyText: 'Chưa có công tác nào trong dự án này.',
    columns,
    groups,
  });
}

// --- 2. Công việc ---

export async function exportCongViecToPdf({
  project,
  items,
  users,
}: {
  project: ProjectItem;
  items: CongViecItem[];
  users: AuthUser[];
}): Promise<void> {
  const usersById = new Map<string, string>();
  users.forEach((u) => usersById.set(u.id, u.ho_va_ten));

  const todayIso = getTodayIso();
  const upcoming: CongViecItem[] = [];
  const today: CongViecItem[] = [];
  const past: CongViecItem[] = [];
  const other: CongViecItem[] = [];

  for (const item of items) {
    const iso = extractIsoDate(item.ngay);
    if (!iso) other.push(item);
    else if (iso > todayIso) upcoming.push(item);
    else if (iso === todayIso) today.push(item);
    else past.push(item);
  }

  const mapRows = (list: CongViecItem[]): PdfCellSpec[][] =>
    list.map((item, idx) => {
      const assigneeRaw = (item.nguoi_dam_nhan ?? '').trim();
      const assigneeName = assigneeRaw ? (usersById.get(assigneeRaw) ?? assigneeRaw) : '—';
      const noteText = item.ghi_chu?.trim() || '—';
      return [
        { text: String(idx + 1), align: 'center', color: COLOR_SLATE_500, fontSize: 7.2 },
        { text: formatDisplayDate(item.ngay), color: COLOR_SLATE_700, fontSize: 7.2 },
        { text: item.cong_viec || '—', bold: true, color: COLOR_SLATE_900 },
        { text: formatDisplayDate(item.deadline), color: COLOR_SLATE_600, fontSize: 7.2 },
        { text: assigneeName, color: COLOR_SLATE_700, fontSize: 7.4 },
        { text: noteText, color: COLOR_SLATE_600, fontSize: 7.2 },
      ];
    });

  const groups: PdfRowGroup[] = [
    { banner: `Sắp tới (${upcoming.length} công việc)`, rows: mapRows(upcoming) },
    { banner: `Hôm nay (${today.length} công việc)`, rows: mapRows(today) },
    { banner: `Đã qua (${past.length} công việc)`, rows: mapRows(past) },
    { banner: `Chưa có ngày (${other.length} công việc)`, rows: mapRows(other) },
  ].filter((g) => g.rows.length > 0);

  await renderPdfReport({
    project,
    reportTitle: 'BẢNG DANH SÁCH CÔNG VIỆC',
    continuationLabel: 'Danh sách công việc (tiếp theo)',
    sectionTitle: 'Bảng danh sách công việc',
    summaryText: `Tổng: ${items.length} công việc`,
    filenamePrefix: 'cong-viec',
    emptyText: 'Chưa có công việc nào trong dự án này.',
    columns: [
      { label: 'STT', widthPercent: 6, align: 'center' },
      { label: 'Ngày', widthPercent: 12 },
      { label: 'Nội dung công việc', widthPercent: 30 },
      { label: 'Deadline', widthPercent: 12 },
      { label: 'Người đảm nhận', widthPercent: 18 },
      { label: 'Ghi chú', widthPercent: 22 },
    ],
    groups,
  });
}

// --- 3. Danh sách mua sắm (thiet_bi) ---

export async function exportThietBiToPdf({
  project,
  items,
}: {
  project: ProjectItem;
  items: ThietBiItem[];
}): Promise<void> {
  const sorted = [...items].sort((a, b) => {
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

  const rows: PdfCellSpec[][] = sorted.map((item, idx) => [
    {
      text: item.stt !== null && item.stt !== undefined ? String(item.stt) : String(idx + 1),
      align: 'center',
      color: COLOR_SLATE_500,
      fontSize: 7.2,
    },
    { text: item.id || '—', color: COLOR_SLATE_600, fontSize: 7 },
    { text: item.ten_thiet_bi || '—', bold: true, color: COLOR_SLATE_900 },
    { text: item.don_vi?.trim() || '—', color: COLOR_SLATE_700 },
    {
      text: formatQuantity(item.so_luong),
      align: 'right',
      bold: item.so_luong !== null && item.so_luong !== undefined,
      color: item.so_luong !== null && item.so_luong !== undefined ? COLOR_BRAND_BLUE : COLOR_SLATE_400,
    },
    { text: item.ghi_chu?.trim() || '—', color: COLOR_SLATE_600, fontSize: 7.2 },
  ]);

  await renderPdfReport({
    project,
    reportTitle: 'DANH SÁCH MUA SẮM',
    continuationLabel: 'Danh sách mua sắm (tiếp theo)',
    sectionTitle: 'Bảng danh sách mua sắm',
    summaryText: `Tổng: ${items.length} mục`,
    filenamePrefix: 'mua-sam',
    emptyText: 'Chưa có thiết bị nào trong danh sách mua sắm của dự án này.',
    columns: [
      { label: 'STT', widthPercent: 6, align: 'center' },
      { label: 'Mã', widthPercent: 14 },
      { label: 'Tên thiết bị', widthPercent: 33 },
      { label: 'Đơn vị', widthPercent: 10 },
      { label: 'Số lượng', widthPercent: 13, align: 'right' },
      { label: 'Ghi chú', widthPercent: 24 },
    ],
    groups: rows.length > 0 ? [{ rows }] : [],
  });
}

// --- 4. Hồ sơ (ho_so) ---

export async function exportHoSoToPdf({
  project,
  items,
}: {
  project: ProjectItem;
  items: HoSoItem[];
}): Promise<void> {
  const rows: PdfCellSpec[][] = items.map((doc, idx) => [
    { text: String(idx + 1), align: 'center', color: COLOR_SLATE_500, fontSize: 7.2 },
    { text: doc.id || '—', color: COLOR_SLATE_600, fontSize: 7 },
    { text: doc.ten_ho_so || '—', bold: true, color: COLOR_SLATE_900 },
    createLinkCell(doc.url_ho_so, 6.6),
    createLinkCell(doc.file_pdf, 6.6),
    { text: formatDisplayDateTime(doc.ngay_tai), color: COLOR_SLATE_600, fontSize: 7 },
  ]);

  await renderPdfReport({
    project,
    reportTitle: 'DANH SÁCH HỒ SƠ DỰ ÁN',
    continuationLabel: 'Danh sách hồ sơ (tiếp theo)',
    sectionTitle: 'Bảng danh sách hồ sơ',
    summaryText: `Tổng: ${items.length} hồ sơ`,
    filenamePrefix: 'ho-so',
    emptyText: 'Chưa có hồ sơ nào trong dự án này.',
    columns: [
      { label: 'STT', widthPercent: 5, align: 'center' },
      { label: 'Mã', widthPercent: 11 },
      { label: 'Tên hồ sơ', widthPercent: 21 },
      { label: 'Đường dẫn', widthPercent: 28 },
      { label: 'File PDF', widthPercent: 22 },
      { label: 'Ngày tải', widthPercent: 13 },
    ],
    groups: rows.length > 0 ? [{ rows }] : [],
  });
}

// --- 5. File (file_manager) ---

export async function exportFilesToPdf({
  project,
  items,
}: {
  project: ProjectItem;
  items: FileManagerItem[];
}): Promise<void> {
  const rows: PdfCellSpec[][] = items.map((item, idx) => [
    { text: String(idx + 1), align: 'center', color: COLOR_SLATE_500, fontSize: 7.2 },
    { text: `#${item.id}`, color: COLOR_SLATE_600, fontSize: 7 },
    { text: item.ten_file || '—', bold: true, color: COLOR_SLATE_900 },
    createLinkCell(item.duong_dan, 6.6),
    { text: item.ghi_chu?.trim() || '—', color: COLOR_SLATE_600, fontSize: 7.2 },
    { text: formatDisplayDateTime(item.ngay_tao), color: COLOR_SLATE_600, fontSize: 7 },
  ]);

  await renderPdfReport({
    project,
    reportTitle: 'DANH SÁCH FILE DỰ ÁN',
    continuationLabel: 'Danh sách file (tiếp theo)',
    sectionTitle: 'Bảng danh sách file',
    summaryText: `Tổng: ${items.length} file`,
    filenamePrefix: 'file',
    emptyText: 'Chưa có file nào trong dự án này.',
    columns: [
      { label: 'STT', widthPercent: 5, align: 'center' },
      { label: 'Mã', widthPercent: 9 },
      { label: 'Tên file', widthPercent: 21 },
      { label: 'Đường dẫn', widthPercent: 32 },
      { label: 'Ghi chú', widthPercent: 20 },
      { label: 'Ngày tạo', widthPercent: 13 },
    ],
    groups: rows.length > 0 ? [{ rows }] : [],
  });
}
