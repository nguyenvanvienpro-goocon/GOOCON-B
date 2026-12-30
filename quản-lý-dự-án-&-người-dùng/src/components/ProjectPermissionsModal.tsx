import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AuthUser, ProjectItem } from '../types';
import { StatusBadge } from './StatusBadge';

export const PROJECT_PERMISSIONS_SETUP_SQL = `-- Tạo bảng phân quyền xem dự án cho thành viên
CREATE TABLE IF NOT EXISTS public.du_an_members (
  id bigserial PRIMARY KEY,
  du_an_id text NOT NULL REFERENCES public.du_an(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  UNIQUE (du_an_id, user_id)
);

ALTER TABLE public.du_an_members ENABLE ROW LEVEL SECURITY;

-- Hàm kiểm tra quyền admin (tránh đệ quy RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND lower(trim(role)) = 'admin'
  );
$$;

-- RLS cho du_an_members
DROP POLICY IF EXISTS "du_an_members_select" ON public.du_an_members;
CREATE POLICY "du_an_members_select" ON public.du_an_members
  FOR SELECT TO authenticated
  USING (public.is_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS "du_an_members_admin_write" ON public.du_an_members;
CREATE POLICY "du_an_members_admin_write" ON public.du_an_members
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- RLS SELECT cho du_an (thành viên chỉ xem được dự án được cấp quyền)
-- Lưu ý: hãy xóa/tắt policy SELECT cũ có USING (true) trên bảng du_an nếu có
DROP POLICY IF EXISTS "du_an_select_by_permission" ON public.du_an;
CREATE POLICY "du_an_select_by_permission" ON public.du_an
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.du_an_members m
      WHERE m.du_an_id = du_an.id AND m.user_id = auth.uid()
    )
  );`;

interface BaseModalProps {
  open: boolean;
  saving: boolean;
  missingTable?: boolean;
  onClose: () => void;
}

interface UserModeProps extends BaseModalProps {
  mode: 'user';
  targetUser: AuthUser | null;
  projects: ProjectItem[];
  initialSelectedIds: string[];
  onSave: (selectedProjectIds: string[]) => Promise<void>;
}

interface ProjectModeProps extends BaseModalProps {
  mode: 'project';
  targetProject: ProjectItem | null;
  members: AuthUser[];
  initialSelectedIds: string[];
  onSave: (selectedUserIds: string[]) => Promise<void>;
}

type ProjectPermissionsModalProps = UserModeProps | ProjectModeProps;

export function ProjectPermissionsModal(props: ProjectPermissionsModalProps) {
  const { open, saving, missingTable = false, onClose, initialSelectedIds } = props;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(initialSelectedIds);
    setSearchQuery('');
    setCopiedSql(false);
  }, [open, initialSelectedIds]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  const filteredProjects = useMemo(() => {
    if (props.mode !== 'user') return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return props.projects;
    return props.projects.filter(
      (p) => p.id.toLowerCase().includes(q) || p.ten_du_an.toLowerCase().includes(q)
    );
  }, [props, searchQuery]);

  const filteredMembers = useMemo(() => {
    if (props.mode !== 'project') return [];
    const q = searchQuery.trim().toLowerCase();
    const list = props.members.filter((u) => (u.role ?? '').trim().toLowerCase() !== 'admin');
    if (!q) return list;
    return list.filter(
      (u) => u.id.toLowerCase().includes(q) || u.ho_va_ten.toLowerCase().includes(q)
    );
  }, [props, searchQuery]);

  if (!open) return null;
  if (props.mode === 'user' && !props.targetUser) return null;
  if (props.mode === 'project' && !props.targetProject) return null;

  const selectedSet = new Set(selectedIds);
  const allVisibleIds =
    props.mode === 'user'
      ? filteredProjects.map((p) => p.id)
      : filteredMembers.map((u) => u.id);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllVisible = () => {
    setSelectedIds((prev) => Array.from(new Set([...prev, ...allVisibleIds])));
  };

  const handleClearVisible = () => {
    const visibleSet = new Set(allVisibleIds);
    setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(PROJECT_PERMISSIONS_SETUP_SQL);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const title =
    props.mode === 'user'
      ? `Phân quyền xem dự án`
      : `Phân quyền thành viên xem dự án`;

  const subtitle =
    props.mode === 'user'
      ? `Chọn những dự án mà ${props.targetUser?.ho_va_ten} được phép xem.`
      : `Chọn những nhân viên được phép xem dự án "${props.targetProject?.ten_du_an}". Tài khoản admin luôn xem được toàn bộ dự án.`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-permissions-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="project-permissions-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                {title}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Đóng hộp thoại"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {missingTable ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Chưa có bảng phân quyền <span className="font-mono">du_an_members</span> trong Supabase
                  </p>
                  <p className="text-xs leading-relaxed text-amber-900">
                    Sao chép đoạn SQL dưới đây và chạy trong <strong>Supabase SQL Editor</strong> để kích hoạt bộ lọc và bảo mật RLS cho từng dự án.
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-lg border border-amber-200 bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-700 px-3 py-2 text-xs text-slate-300">
                  <span className="font-mono">setup_du_an_members.sql</span>
                  <button
                    type="button"
                    onClick={() => void handleCopySql()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-slate-700"
                  >
                    {copiedSql ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Đã sao chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sao chép SQL</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-56 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                  {PROJECT_PERMISSIONS_SETUP_SQL}
                </pre>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Search & Quick actions */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      props.mode === 'user'
                        ? 'Tìm mã hoặc tên dự án...'
                        : 'Tìm tên hoặc mã thành viên...'
                    }
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50/60 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>

                {allVisibleIds.length > 0 ? (
                  <div className="flex items-center gap-3 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={handleSelectAllVisible}
                      className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={handleClearVisible}
                      className="font-medium text-slate-600 hover:underline whitespace-nowrap"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                ) : null}
              </div>

              <p className="text-xs text-slate-500">
                Đã chọn:{' '}
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {selectedIds.length}
                </span>{' '}
                {props.mode === 'user' ? 'dự án' : 'thành viên'}
              </p>

              {/* Checklist */}
              {props.mode === 'user' ? (
                filteredProjects.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                    Không có dự án phù hợp.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                    {filteredProjects.map((project) => {
                      const checked = selectedSet.has(project.id);
                      return (
                        <li key={project.id}>
                          <label
                            className={`flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors ${
                              checked ? 'bg-blue-50/60' : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleId(project.id)}
                              disabled={saving}
                              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-sm font-medium text-slate-900">
                                  {project.ten_du_an}
                                </span>
                                <StatusBadge status={project.trang_thai} />
                              </div>
                              <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                                {project.id}
                              </p>
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )
              ) : filteredMembers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                  Chưa có tài khoản nhân viên nào để phân quyền.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                  {filteredMembers.map((member) => {
                    const checked = selectedSet.has(member.id);
                    return (
                      <li key={member.id}>
                        <label
                          className={`flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors ${
                            checked ? 'bg-blue-50/60' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleId(member.id)}
                            disabled={saving}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-medium text-slate-900">
                                {member.ho_va_ten}
                              </span>
                              <StatusBadge status={member.trang_thai} />
                            </div>
                            <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                              {member.id}
                            </p>
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/60 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            {missingTable ? 'Đóng' : 'Hủy'}
          </button>
          {!missingTable ? (
            <button
              type="button"
              onClick={() => void props.onSave(selectedIds)}
              disabled={saving}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>{saving ? 'Đang lưu...' : 'Lưu phân quyền'}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
