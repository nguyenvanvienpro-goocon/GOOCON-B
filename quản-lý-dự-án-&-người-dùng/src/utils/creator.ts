import type { AuthUser } from '../types';

/**
 * Resolves a stored creator identifier (Supabase user UUID, email, or full name)
 * into a friendly display name for UI tables.
 */
export function resolveCreatorDisplay(
  rawCreator: string | null | undefined,
  members: AuthUser[],
  currentUser?: AuthUser | null
): string {
  const trimmed = typeof rawCreator === 'string' ? rawCreator.trim() : '';
  if (!trimmed) return '—';

  const normalized = trimmed.toLowerCase();

  if (currentUser) {
    if (
      currentUser.id.trim().toLowerCase() === normalized ||
      (currentUser.email && currentUser.email.trim().toLowerCase() === normalized) ||
      currentUser.ho_va_ten.trim().toLowerCase() === normalized
    ) {
      return currentUser.ho_va_ten || trimmed;
    }
  }

  const matched = members.find(
    (u) =>
      u.id.trim().toLowerCase() === normalized ||
      (u.email && u.email.trim().toLowerCase() === normalized) ||
      u.ho_va_ten.trim().toLowerCase() === normalized
  );

  return matched?.ho_va_ten || trimmed;
}

/**
 * Checks whether the current user is allowed to edit or delete a record
 * with ownership tracked by `nguoi_tao`.
 * - Admin: always allowed on all rows (including legacy rows where `nguoi_tao` is null).
 * - Employee: allowed only when `nguoi_tao` matches the signed-in account.
 */
export function canModifyOwnedRecord(
  rawCreator: string | null | undefined,
  currentUser: AuthUser | null | undefined,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  if (!currentUser) return false;

  const trimmed = typeof rawCreator === 'string' ? rawCreator.trim() : '';
  if (!trimmed) return false;

  const normalized = trimmed.toLowerCase();
  if (currentUser.id.trim().toLowerCase() === normalized) return true;
  if (currentUser.email && currentUser.email.trim().toLowerCase() === normalized) return true;
  if (currentUser.ho_va_ten && currentUser.ho_va_ten.trim().toLowerCase() === normalized) {
    return true;
  }

  return false;
}
