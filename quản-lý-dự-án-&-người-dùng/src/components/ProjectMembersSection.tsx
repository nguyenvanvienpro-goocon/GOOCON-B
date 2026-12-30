import {
  AlertCircle,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  UserMinus,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addProjectMember,
  fetchProjectMembers,
  fetchUsers,
  removeProjectMember,
} from '../services/supabaseApi';
import type {
  AuthUser,
  ProjectPermissionItem,
  ProjectPermissionProfile,
  ToastType,
} from '../types';

interface ProjectMembersSectionProps {
  projectId: string;
  initialProfiles?: AuthUser[];
  refreshTrigger?: number;
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

function unwrapProfile(
  raw?: ProjectPermissionProfile | ProjectPermissionProfile[] | null
): ProjectPermissionProfile | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw;
}

function formatRoleLabel(role?: string | null): string {
  const normalized = (role ?? '').trim().toLowerCase();
  if (normalized === 'admin') return 'Admin';
  return 'Nhân viên';
}

export function ProjectMembersSection({
  projectId,
  initialProfiles = [],
  refreshTrigger = 0,
  onNotify,
}: ProjectMembersSectionProps) {
  const [members, setMembers] = useState<ProjectPermissionItem[]>([]);
  const [profiles, setProfiles] = useState<AuthUser[]>(initialProfiles);
  const [selectedUserId, setSelectedUserId] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialProfiles.length > 0) {
      setProfiles((prev) => (prev.length === 0 ? initialProfiles : prev));
    }
  }, [initialProfiles]);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [membersResult, profilesResult] = await Promise.allSettled([
          fetchProjectMembers(projectId),
          fetchUsers(),
        ]);

        if (membersResult.status === 'rejected') {
          throw membersResult.reason;
        }

        setMembers(Array.isArray(membersResult.value) ? membersResult.value : []);

        if (profilesResult.status === 'fulfilled' && Array.isArray(profilesResult.value)) {
          setProfiles(profilesResult.value);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách thành viên được phép xem.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData, refreshTrigger]);

  useEffect(() => {
    setSelectedUserId('');
  }, [projectId]);

  const profilesById = useMemo(() => {
    const map = new Map<string, AuthUser>();
    profiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [profiles]);

  const assignedUserIds = useMemo(() => {
    return new Set(members.map((m) => m.user_id));
  }, [members]);

  const selectableProfiles = useMemo(() => {
    return profiles.filter((p) => {
      const isAdmin = (p.role ?? '').trim().toLowerCase() === 'admin';
      if (isAdmin) return false;
      return !assignedUserIds.has(p.id);
    });
  }, [profiles, assignedUserIds]);

  useEffect(() => {
    if (selectedUserId && !selectableProfiles.some((p) => p.id === selectedUserId)) {
      setSelectedUserId('');
    }
  }, [selectableProfiles, selectedUserId]);

  const handleGrantAccess = async () => {
    if (!selectedUserId) return;
    setAdding(true);
    try {
      await addProjectMember(projectId, selectedUserId);
      const grantedProfile = profilesById.get(selectedUserId);
      setSelectedUserId('');
      await loadData(true);
      onNotify(
        'success',
        'Cấp quyền xem thành công',
        grantedProfile
          ? `Đã cấp quyền xem dự án cho ${grantedProfile.ho_va_ten}.`
          : 'Đã cấp quyền xem dự án cho thành viên.'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể cấp quyền xem dự án.';
      onNotify('error', 'Cấp quyền thất bại', msg);
    } finally {
      setAdding(false);
    }
  };

  const handleRevokeAccess = async (member: ProjectPermissionItem, displayName: string) => {
    if (member.id === undefined || member.id === null) {
      onNotify('error', 'Không thể gỡ quyền', 'Thiếu mã bản ghi thành viên.');
      return;
    }
    const key = String(member.id);
    setRemovingId(key);
    try {
      await removeProjectMember(member.id);
      await loadData(true);
      onNotify(
        'success',
        'Đã gỡ quyền xem',
        `Đã gỡ quyền xem dự án của ${displayName}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gỡ quyền xem dự án.';
      onNotify('error', 'Gỡ quyền thất bại', msg);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section aria-labelledby="project-members-heading">
      <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-white/[0.04] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
            <h2
              id="project-members-heading"
              className="text-sm font-semibold text-white"
            >
              Thành viên được phép xem
            </h2>
            <span className="font-mono text-xs font-medium text-sky-100/80 tabular-nums">
              ({members.length})
            </span>
          </div>

          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={loading || refreshing}
            aria-label="Làm mới danh sách thành viên được phép xem"
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Grant access controls */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="flex-1 sm:max-w-sm">
              <label htmlFor="grant-member-select" className="sr-only">
                Chọn nhân viên để cấp quyền xem dự án
              </label>
              <select
                id="grant-member-select"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                disabled={adding || loading || selectableProfiles.length === 0}
                className="jade-glass-control min-h-[38px] w-full rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-sm text-white transition-colors focus:border-sky-300/75 focus:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-sky-300/25 disabled:opacity-50"
              >
                <option value="">
                  {selectableProfiles.length === 0
                    ? 'Không còn nhân viên nào để cấp quyền'
                    : '— Chọn nhân viên —'}
                </option>
                {selectableProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.ho_va_ten} ({formatRoleLabel(p.role)})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => void handleGrantAccess()}
              disabled={!selectedUserId || adding || loading}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {adding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{adding ? 'Đang cấp quyền...' : '+ Cấp quyền xem'}</span>
            </button>
          </div>

          <p className="text-xs text-sky-100/75">
            Tài khoản <span className="font-medium text-white">Admin</span> luôn có quyền xem toàn bộ dự án.
          </p>

          {/* Current authorized members */}
          {loading ? (
            <div className="divide-y divide-white/10 rounded-lg border border-white/20 bg-white/[0.04]">
              {[0, 1].map((row) => (
                <div key={row} className="flex animate-pulse items-center justify-between gap-4 px-4 py-3">
                  <div className="h-4 w-44 rounded bg-white/15" />
                  <div className="h-7 w-20 rounded bg-white/15" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-start gap-2 rounded-lg border border-rose-300/30 bg-rose-400/15 p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-200" aria-hidden="true" />
                <p className="text-xs leading-relaxed">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => void loadData(false)}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/20 px-3 py-1 text-xs font-medium text-rose-100 hover:bg-rose-400/28 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          ) : members.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/25 bg-white/[0.04] px-4 py-6 text-center text-xs text-sky-100/75">
              Chưa có nhân viên nào được cấp quyền xem dự án này.
            </div>
          ) : (
            <ul className="divide-y divide-white/10 overflow-hidden rounded-lg border border-white/20 bg-white/[0.04]">
              {members.map((member) => {
                const joinedProfile = unwrapProfile(member.profiles);
                const fallbackProfile = profilesById.get(member.user_id);
                const displayName =
                  joinedProfile?.ho_va_ten?.trim() ||
                  fallbackProfile?.ho_va_ten?.trim() ||
                  member.user_id;
                const role = joinedProfile?.role ?? fallbackProfile?.role;
                const isAdminMember = (role ?? '').trim().toLowerCase() === 'admin';
                const rowKey = String(member.id ?? member.user_id);
                const isRemoving = removingId === String(member.id);

                return (
                  <li
                    key={rowKey}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.10]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-400/15 text-sky-100/80">
                        <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {displayName}
                        </p>
                        <p className="text-[11px] text-sky-100/75">
                          {isAdminMember ? 'Admin' : 'Nhân viên'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleRevokeAccess(member, displayName)}
                      disabled={isRemoving || member.id === undefined || member.id === null}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-2.5 py-1 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {isRemoving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{isRemoving ? 'Đang gỡ...' : 'Gỡ quyền'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
