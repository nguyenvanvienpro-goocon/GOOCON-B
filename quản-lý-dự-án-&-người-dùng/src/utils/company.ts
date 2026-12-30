const COMPANY_PREFIX_REGEX =
  /^(công ty cổ phần|công ty tnhh một thành viên|công ty tnhh mtv|công ty tnhh|công ty hợp danh|công ty cp|công ty|tổng công ty|tập đoàn|doanh nghiệp tư nhân|ctcp|tnhh|dntn)\s+/i;

const COMPANY_SECTOR_REGEX =
  /\b(tư vấn|nhân lực|xây dựng|đầu tư|thương mại|dịch vụ|sản xuất|xuất nhập khẩu|xnk|kỹ thuật|công nghệ|phát triển|kiến trúc|thiết kế|thi công|vận tải|cơ khí|nội thất|vật liệu|bất động sản|bđs|và|&)\b/gi;

export function extractShortCompanyName(fullName?: string | null): string {
  const clean = (fullName ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  // Prefer explicit short name in parentheses if present, e.g. "... (VNQC)"
  const parenMatch = clean.match(/\(([A-Za-z0-9&.\-\s]{2,20})\)\s*$/);
  if (parenMatch?.[1]?.trim()) {
    return parenMatch[1].trim();
  }

  let remainder = clean;
  while (COMPANY_PREFIX_REGEX.test(remainder)) {
    remainder = remainder.replace(COMPANY_PREFIX_REGEX, '').trim();
  }

  const words = remainder.split(/\s+/).filter(Boolean);
  if (words.length <= 2 && remainder.length <= 20) {
    return remainder;
  }

  // Trailing uppercase Latin brand/acronym token (e.g. VNQC, VINHGROUP, GOOCON)
  const lastWord = words[words.length - 1];
  if (lastWord && /^[A-Z0-9&.\-]{2,}$/.test(lastWord)) {
    return lastWord;
  }

  // Fallback: remove common sector descriptors
  const stripped = remainder
    .replace(COMPANY_SECTOR_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped && stripped.split(/\s+/).length <= 3) {
    return stripped;
  }

  return lastWord || remainder;
}
