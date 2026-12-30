import { AlertCircle, Pencil, RefreshCw, Search, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUser,
  deleteUser,
  fetchAllProjectPermissions,
  fetchProjects,
  fetchUsers,
  isMissingPermissionsTableError,
  replaceUserProjectPermissions,
  updateUser,
} from '../services/supabaseApi';
import type { AuthUser, ProjectItem, ProjectPermissionItem, ToastType, UserPayload } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { ProjectPermissionsModal } from './ProjectPermissionsModal';
import { StatusBadge } from './StatusBadge';
import { UserModal } from './UserModal';

interface UsersTabProps {
  currentUser: AuthUser;
  onSyncCurrentUser: (user: AuthUser) => void;
  onNotify: (type: ToastType, title: string, description?: string) => void;
}

export function UsersTab({ currentUser, onSyncCurrentUser, onNotify }: UsersTabProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AuthUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [permissions, setPermissions] = useState<ProjectPermissionItem[]>([]);
  const [permMissingTable, setPermMissingTable] = useState(false);
  const [permTargetUser, setPermTargetUser] = useState<AuthUser | null>(null);
  const [permSaving, setPermSaving] = useState(false);

  const loadUsers = useCallback(
    async (isBackgroundRefresh = false) => {
      if (isBackgroundRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [usersResult, projectsResult, permsResult] = await Promise.allSettled([
          fetchUsers(),
          fetchProjects(),
          fetchAllProjectPermissions(),
        ]);

        if (usersResult.status === 'rejected') {
          throw usersResult.reason;
        }

        setUsers(Array.isArray(usersResult.value) ? usersResult.value : []);
        setProjects(
          projectsResult.status === 'fulfilled' && Array.isArray(projectsResult.value)
            ? projectsResult.value
            : []
        );

        if (permsResult.status === 'fulfilled' && Array.isArray(permsResult.value)) {
          setPermissions(permsResult.value);
          setPermMissingTable(false);
        } else if (
          permsResult.status === 'rejected' &&
          isMissingPermissionsTableError(permsResult.reason)
        ) {
          setPermissions([]);
          setPermMissingTable(true);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể tải danh sách người dùng.';
        setError(msg);
        onNotify('error', 'Lỗi tải dữ liệu người dùng', msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadUsers(false);
  }, [loadUsers]);

  const permissionsByUser = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const row of permissions) {
      if (!row.du_an_id) continue;
      const existing = map.get(row.user_id) ?? [];
      existing.push(row.du_an_id);
      map.set(row.user_id, existing);
    }
    return map;
  }, [permissions]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesStatus = statusFilter === 'ALL' || u.trang_thai === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        (u.ho_va_ten && u.ho_va_ten.toLowerCase().includes(q))
      );
    });
  }, [users, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    let active = 0;
    let locked = 0;
    users.forEach((u) => {
      if (u.trang_thai === 'Khóa') locked += 1;
      else active += 1;
    });
    return {
      total: users.length,
      active,
      locked,
    };
  }, [users]);

  const handleOpenCreate = () => {
    setModalMode('create');
    setEditingUser(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (user: AuthUser) => {
    setModalMode('edit');
    setEditingUser(user);
    setModalOpen(true);
  };

  const handleModalSubmit = async (payload: UserPayload, mode: 'create' | 'edit') => {
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await createUser(payload);
        onNotify('success', 'Thêm người dùng thành công', `Đã tạo tài khoản ${payload.ho_va_ten}.`);
      } else if (editingUser) {
        const updatedRows = await updateUser(editingUser.id, {
          ho_va_ten: payload.ho_va_ten,
          trang_thai: payload.trang_thai,
          pass: payload.pass,
        });
        if (editingUser.id === currentUser.id) {
          const updatedSelf = updatedRows?.[0] ?? {
            id: editingUser.id,
            ho_va_ten: payload.ho_va_ten,
            trang_thai: payload.trang_thai,
          };
          onSyncCurrentUser(updatedSelf);
        }
        onNotify(
          'success',
          'Cập nhật người dùng thành công',
          `Đã lưu thông tin tài khoản ${editingUser.id}.`
        );
      }
      setModalOpen(false);
      await loadUsers(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác không thành công.';
      onNotify(
        'error',
        mode === 'create' ? 'Thêm người dùng thất bại' : 'Cập nhật người dùng thất bại',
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
      await deleteUser(deleteTarget.id);
      onNotify(
        'success',
        'Xóa người dùng thành công',
        `Đã xóa tài khoản ${deleteTarget.ho_va_ten} (${deleteTarget.id}).`
      );
      setDeleteTarget(null);
      await loadUsers(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xóa người dùng.';
      onNotify('error', 'Xóa người dùng thất bại', msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Primary Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Quản lý Người dùng
          </h1>
          <p className="mt-1 text-sm text-sky-100/85">
            Quản lý danh sách tài khoản, cập nhật mật khẩu và trạng thái truy cập hệ thống.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadUsers(true)}
            disabled={loading || refreshing}
            aria-label="Làm mới danh sách người dùng"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-3.5 py-2 text-sm font-medium text-white/95 backdrop-blur-md transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin text-sky-300' : 'text-sky-100/80'}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#0277a8] ring-1 ring-inset ring-sky-300/35 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0990c7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm người dùng</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 divide-x divide-white/10 overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
        <div className="px-4 py-3.5 sm:px-5">
          <p className="text-xs font-medium text-sky-100/80">Tổng tài khoản</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
            {stats.total}
          </p>
        </div>
        <div className="px-4 py-3.5 sm:px-5">
          <p className="text-xs font-medium text-sky-100/80">Hoạt động</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-200">
            {stats.active}
          </p>
        </div>
        <div className="px-4 py-3.5 sm:px-5">
          <p className="text-xs font-medium text-sky-100/80">Đã khóa</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-200">
            {stats.locked}
          </p>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-lg shadow-slate-950/25 backdrop-blur-md">
        {/* Search & Filter Toolbar */}
        <div className="flex flex-col gap-3 border-b border-white/12 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-200/75"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã ID hoặc họ tên người dùng..."
              aria-label="Tìm kiếm người dùng"
              className="jade-glass-control w-full min-h-[40px] rounded-lg border border-white/25 bg-white/[0.08] py-2 pl-10 pr-3.5 text-sm text-white placeholder:text-sky-100/50 transition-colors focus:border-sky-300/75 focus:bg-white/[0.14] focus:outline-none focus:ring-2 focus:ring-sky-300/25"
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="user-status-filter" className="text-xs font-medium text-sky-100/80 whitespace-nowrap">
              Trạng thái:
            </label>
            <select
              id="user-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="jade-glass-control min-h-[40px] flex-1 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-2 text-sm text-white transition-colors focus:border-sky-300/75 focus:outline-none focus:ring-2 focus:ring-sky-300/25 sm:w-44 sm:flex-none"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="Hoạt động">Hoạt động</option>
              <option value="Khóa">Khóa</option>
            </select>
          </div>
        </div>

        {/* Loading / Error / Empty / Data */}
        {loading ? (
          <div className="divide-y divide-white/10">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex animate-pulse items-center justify-between gap-4 px-5 py-4"
              >
                <div className="h-4 w-24 rounded bg-white/15" />
                <div className="h-4 flex-1 max-w-xs rounded bg-white/15" />
                <div className="h-6 w-24 rounded bg-white/15" />
                <div className="h-8 w-20 rounded bg-white/15" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/20 text-rose-100">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-white">
              Không thể tải danh sách người dùng
            </p>
            <p className="mt-1 max-w-md text-sm text-sky-100/85">{error}</p>
            <button
              type="button"
              onClick={() => void loadUsers(false)}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-semibold text-white">
              {users.length === 0
                ? 'Chưa có người dùng nào'
                : 'Không tìm thấy người dùng phù hợp'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-sky-100/75">
              {users.length === 0
                ? 'Thêm tài khoản mới để cấp quyền truy cập và phân công dự án.'
                : 'Hãy thử tìm kiếm bằng từ khóa hoặc bộ lọc khác.'}
            </p>
            {users.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="mt-4 inline-flex min-h-[40px] items-center rounded-lg border border-white/25 bg-white/[0.08] px-4 py-2 text-sm font-medium text-white/95 transition-colors hover:bg-white/[0.16]"
              >
                Xóa bộ lọc
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/12 bg-white/[0.04] text-xs font-semibold text-white/90">
                    <th className="px-5 py-3.5 whitespace-nowrap">Mã ID</th>
                    <th className="px-5 py-3.5">Họ và tên</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Vai trò</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Dự án được xem</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Trạng thái</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-sm">
                  {filteredUsers.map((user) => {
                    const isCurrent = user.id === currentUser.id;
                    const isUserAdmin = (user.role ?? '').trim().toLowerCase() === 'admin';
                    const assignedIds = permissionsByUser.get(user.id) ?? [];
                    return (
                      <tr key={user.id} className="transition-colors hover:bg-white/[0.10]">
                        <td className="px-5 py-3.5 font-mono text-xs font-medium text-sky-100/80 tabular-nums whitespace-nowrap">
                          {user.id}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-white">
                          <span>{user.ho_va_ten}</span>
                          {isCurrent ? (
                            <span className="ml-2 text-xs font-normal text-sky-100/75">
                              (Đang đăng nhập)
                            </span>
                          ) : null}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                              isUserAdmin
                                ? 'border-sky-300/35 bg-sky-400/15 text-white/90'
                                : 'border-white/15 bg-white/[0.08] text-white/90'
                            }`}
                          >
                            {isUserAdmin ? 'Admin' : 'Nhân viên'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {isUserAdmin ? (
                            <span className="text-xs font-medium text-sky-100/80">Tất cả dự án</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPermTargetUser(user)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-white/95 transition-colors hover:border-sky-300/50 hover:bg-sky-400/20 hover:text-white"
                            >
                              <ShieldCheck className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                              <span className="font-mono tabular-nums">
                                {permMissingTable
                                  ? 'Thiết lập SQL'
                                  : assignedIds.length > 0
                                    ? `${assignedIds.length} dự án`
                                    : 'Chưa cấp'}
                              </span>
                            </button>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <StatusBadge status={user.trang_thai} tone="dark" />
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!isUserAdmin ? (
                              <button
                                type="button"
                                onClick={() => setPermTargetUser(user)}
                                aria-label={`Phân quyền dự án cho ${user.ho_va_ten}`}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-sky-400/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Phân quyền</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(user)}
                              aria-label={`Sửa người dùng ${user.ho_va_ten}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 whitespace-nowrap"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(user)}
                              aria-label={`Xóa người dùng ${user.ho_va_ten}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-1.5 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-white/10 md:hidden">
              {filteredUsers.map((user) => {
                const isCurrent = user.id === currentUser.id;
                const isUserAdmin = (user.role ?? '').trim().toLowerCase() === 'admin';
                const assignedIds = permissionsByUser.get(user.id) ?? [];
                return (
                  <div key={user.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-medium text-sky-100/75 tabular-nums">
                          {user.id}
                        </p>
                        <h3 className="mt-0.5 text-sm font-semibold text-white">
                          {user.ho_va_ten}
                          {isCurrent ? (
                            <span className="ml-1.5 text-xs font-normal text-sky-100/75">
                              (Bạn)
                            </span>
                          ) : null}
                        </h3>
                        <p className="mt-1 text-xs text-sky-100/85">
                          {isUserAdmin
                            ? 'Admin · Xem tất cả dự án'
                            : `Nhân viên · ${
                                permMissingTable
                                  ? 'Chưa tạo bảng phân quyền'
                                  : assignedIds.length > 0
                                    ? `${assignedIds.length} dự án được xem`
                                    : 'Chưa cấp dự án'
                              }`}
                        </p>
                      </div>
                      <StatusBadge status={user.trang_thai} tone="dark" />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!isUserAdmin ? (
                        <button
                          type="button"
                          onClick={() => setPermTargetUser(user)}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-300/35 bg-sky-400/15 px-3 py-2 text-xs font-medium text-white/90 transition-colors hover:bg-sky-400/25 whitespace-nowrap"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Phân quyền</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(user)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.08] px-3 py-2 text-xs font-medium text-white/95 transition-colors hover:bg-white/[0.16]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(user)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-2 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-400/25"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <UserModal
        open={modalOpen}
        mode={modalMode}
        initialUser={editingUser}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        onSubmit={handleModalSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa người dùng"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa tài khoản "${deleteTarget.ho_va_ten}" (${deleteTarget.id})? Hành động này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa người dùng"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />

      <ProjectPermissionsModal
        open={Boolean(permTargetUser)}
        mode="user"
        targetUser={permTargetUser}
        projects={projects}
        initialSelectedIds={permTargetUser ? (permissionsByUser.get(permTargetUser.id) ?? []) : []}
        saving={permSaving}
        missingTable={permMissingTable}
        onClose={() => {
          if (!permSaving) setPermTargetUser(null);
        }}
        onSave={async (selectedProjectIds) => {
          if (!permTargetUser) return;
          setPermSaving(true);
          try {
            await replaceUserProjectPermissions(permTargetUser.id, selectedProjectIds);
            setPermTargetUser(null);
            await loadUsers(true);
            onNotify(
              'success',
              'Cập nhật phân quyền thành công',
              `Đã cấp quyền xem ${selectedProjectIds.length} dự án cho ${permTargetUser.ho_va_ten}.`
            );
          } catch (err) {
            if (isMissingPermissionsTableError(err)) {
              setPermMissingTable(true);
            } else {
              const msg = err instanceof Error ? err.message : 'Không thể lưu phân quyền dự án.';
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
