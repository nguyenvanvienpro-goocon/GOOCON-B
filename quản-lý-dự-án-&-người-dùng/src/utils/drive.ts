export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractGoogleDriveFileId(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Match /file/d/<id>, /d/<id>
  const pathMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (pathMatch?.[1]) return pathMatch[1];

  // Match ?id=<id> or &id=<id>
  try {
    const parsed = new URL(trimmed);
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (queryMatch?.[1]) return queryMatch[1];
  }

  return null;
}

/**
 * Converts a Google Drive share URL into a direct viewable image URL.
 * Non-Drive http(s) URLs are returned as-is.
 */
export function convertDriveLink(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  const isDriveHost =
    trimmed.includes('drive.google.com') || trimmed.includes('docs.google.com');

  if (isDriveHost) {
    const fileId = extractGoogleDriveFileId(trimmed);
    if (fileId) {
      return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
    }
  }

  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

/**
 * Alternate direct image URL for Google Drive fallback if thumbnail fails.
 */
export function getDriveFallbackUrl(url?: string | null): string {
  const fileId = extractGoogleDriveFileId(url);
  if (!fileId) return '';
  return `https://lh3.googleusercontent.com/d/${fileId}`;
}

/**
 * Normalizes a company gallery image URL:
 * Google Drive links (/file/d/ID/... or ?id=ID) are converted to
 * https://lh3.googleusercontent.com/d/ID; regular safe http(s) URLs are kept as-is.
 */
export function normalizeCompanyImageUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  const isDriveHost =
    trimmed.includes('drive.google.com') || trimmed.includes('docs.google.com');

  if (isDriveHost) {
    const fileId = extractGoogleDriveFileId(trimmed);
    if (fileId) {
      return `https://lh3.googleusercontent.com/d/${fileId}`;
    }
  }

  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

/**
 * High-res Google Drive thumbnail URL used as fallback if lh3.googleusercontent.com fails.
 */
export function getDriveThumbnailFallback(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  const isDriveHost =
    trimmed.includes('drive.google.com') || trimmed.includes('docs.google.com');
  if (!isDriveHost) return '';
  const fileId = extractGoogleDriveFileId(trimmed);
  if (!fileId) return '';
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;
}

/**
 * Returns the original safe URL suitable for opening in a new tab.
 */
export function getOriginalDriveUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

