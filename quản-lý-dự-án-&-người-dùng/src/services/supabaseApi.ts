import type {
  AuthUser,
  CompanyGalleryItem,
  CompanyGalleryPayload,
  CompanyInfoItem,
  CompanyInfoPayload,
  CompletedProjectImageItem,
  CompletedProjectItem,
  CongTacItem,
  CongTacPayload,
  CongViecItem,
  CongViecPayload,
  DuAnTangItem,
  FileManagerItem,
  FileManagerPayload,
  HoSoItem,
  HoSoPayload,
  KhoiLuongChiTietItem,
  KhoiLuongChiTietPayload,
  ProjectImageItem,
  ProjectImagePayload,
  ProjectItem,
  ProjectPayload,
  ProjectPermissionItem,
  ScheduleItem,
  SchedulePayload,
  ThietBiItem,
  ThietBiPayload,
  UserPayload,
} from '../types';

const CONFIGURED_SUPABASE_URL = 'https://cbyhdbonbmwpeofvrkjf.supabase.co/rest/v1/';
export const SUPABASE_URL = CONFIGURED_SUPABASE_URL
  .replace(/\/rest\/v1\/?$/i, '')
  .replace(/\/+$/, '');

export const SUPABASE_ANON_KEY = 'sb_publishable_AW_nMvXSX5kjfaM1raJYjg_Go_Bb7j4';

export const STORAGE_ACCESS_TOKEN_KEY = 'supabase_access_token';
export const STORAGE_USER_ID_KEY = 'supabase_user_id';

let cachedAccessToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function saveAuthSession(accessToken: string, userId: string): void {
  cachedAccessToken = accessToken;
  try {
    localStorage.setItem(STORAGE_ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem(STORAGE_USER_ID_KEY, userId);
  } catch {
    // Ignore storage quota errors
  }
}

export function getAccessToken(): string | null {
  if (cachedAccessToken) return cachedAccessToken;
  try {
    const token = localStorage.getItem(STORAGE_ACCESS_TOKEN_KEY);
    if (token) cachedAccessToken = token;
    return token;
  } catch {
    return null;
  }
}

export function getStoredUserId(): string | null {
  try {
    return localStorage.getItem(STORAGE_USER_ID_KEY);
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  cachedAccessToken = null;
  try {
    localStorage.removeItem(STORAGE_ACCESS_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_ID_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getSupabaseHeaders(tokenOverride?: string | null): Record<string, string> {
  const token = tokenOverride ?? getAccessToken();
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: token ? `Bearer ${token}` : `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
}

interface SupabaseErrorBody {
  message?: string;
  error_description?: string;
  msg?: string;
  error?: string;
  details?: string;
  hint?: string;
  code?: string;
}

export class SupabaseApiError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'SupabaseApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseResponse<T>(response: Response, triggerUnauthorized = true): Promise<T> {
  const text = await response.text();
  let data: unknown = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const errBody = (typeof data === 'object' && data !== null ? data : {}) as SupabaseErrorBody;

    if (response.status === 401 && triggerUnauthorized) {
      unauthorizedHandler?.();
      throw new SupabaseApiError(
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        response.status,
        errBody.code
      );
    }

    if (response.status === 403) {
      throw new SupabaseApiError(
        'Bạn không có quyền thực hiện thao tác này.',
        response.status,
        errBody.code
      );
    }

    if (errBody.code === '42501') {
      throw new SupabaseApiError(
        'Bạn không có quyền truy cập hoặc chỉnh sửa dữ liệu này.',
        response.status,
        errBody.code
      );
    }

    if (errBody.code === '23505') {
      throw new SupabaseApiError(
        'Mã ID đã tồn tại trong hệ thống. Vui lòng sử dụng mã khác.',
        response.status,
        errBody.code
      );
    }
    if (errBody.code === '23503') {
      throw new SupabaseApiError(
        'Dữ liệu liên kết không hợp lệ hoặc đang được sử dụng ở bảng khác.',
        response.status,
        errBody.code
      );
    }
    const fallbackMessage =
      errBody.message ||
      errBody.error_description ||
      errBody.msg ||
      (typeof data === 'string' && data) ||
      `Lỗi kết nối máy chủ (${response.status})`;
    throw new SupabaseApiError(fallbackMessage, response.status, errBody.code);
  }

  return data as T;
}

async function supabaseFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${SUPABASE_URL}/rest/v1/${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...getSupabaseHeaders(),
      ...(options.headers as Record<string, string> | undefined),
    },
  });
  return parseResponse<T>(response);
}

async function supabasePublicFetch<T>(endpoint: string): Promise<T> {
  const url = `${SUPABASE_URL}/rest/v1/${endpoint}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  return parseResponse<T>(response, false);
}

function ensureRowsModified<T>(rows: T[], actionLabel: string): T[] {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new SupabaseApiError(
      `Không thể ${actionLabel}: không có bản ghi nào được thay đổi trong cơ sở dữ liệu. Vui lòng kiểm tra quyền RLS (UPDATE/DELETE) trên Supabase cho tài khoản hiện tại.`,
      403,
      'NO_ROWS_AFFECTED'
    );
  }
  return rows;
}

interface SupabaseAuthTokenResponse {
  access_token?: string;
  user?: {
    id?: string;
    email?: string;
    user_metadata?: {
      ho_va_ten?: string;
    };
  };
  error?: string;
  error_description?: string;
  msg?: string;
}

interface SupabaseProfileRow {
  id: string;
  ho_va_ten?: string | null;
  role?: string | null;
  trang_thai?: string | null;
}

export async function loginWithEmailPassword(email: string, password: string): Promise<AuthUser> {
  const cleanEmail = email.trim();
  const authResponse = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: cleanEmail,
      password,
    }),
  });

  const authText = await authResponse.text();
  let authData: SupabaseAuthTokenResponse = {};
  if (authText) {
    try {
      authData = JSON.parse(authText) as SupabaseAuthTokenResponse;
    } catch {
      authData = {};
    }
  }

  if (!authResponse.ok) {
    const rawMsg = (
      authData.error_description ||
      authData.msg ||
      authData.error ||
      ''
    ).toLowerCase();

    if (
      rawMsg.includes('invalid login credentials') ||
      rawMsg.includes('invalid_grant') ||
      authResponse.status === 400
    ) {
      throw new Error('Email hoặc mật khẩu không chính xác.');
    }
    if (rawMsg.includes('email not confirmed')) {
      throw new Error('Email chưa được xác nhận. Vui lòng kiểm tra hộp thư của bạn.');
    }
    throw new Error(
      authData.error_description ||
        authData.msg ||
        `Đăng nhập thất bại (${authResponse.status}).`
    );
  }

  const accessToken = authData.access_token;
  const userId = authData.user?.id;
  if (!accessToken || !userId) {
    throw new Error('Phản hồi xác thực không hợp lệ từ máy chủ.');
  }

  saveAuthSession(accessToken, userId);

  try {
    const profileResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*`,
      {
        method: 'GET',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const profiles = await parseResponse<SupabaseProfileRow[]>(profileResponse, false);
    if (!Array.isArray(profiles) || profiles.length === 0) {
      throw new Error('Không tìm thấy hồ sơ người dùng (profiles) cho tài khoản này.');
    }

    const profile = profiles[0];
    if (profile.trang_thai === 'Khóa') {
      throw new Error('Tài khoản của bạn hiện đang bị khóa. Vui lòng liên hệ quản trị viên.');
    }

    const normalizedRole =
      typeof profile.role === 'string' && profile.role.trim()
        ? profile.role.trim().toLowerCase()
        : 'nhan_vien';

    return {
      id: userId,
      email: authData.user?.email ?? cleanEmail,
      ho_va_ten:
        profile.ho_va_ten?.trim() ||
        authData.user?.user_metadata?.ho_va_ten?.trim() ||
        authData.user?.email ||
        cleanEmail,
      role: normalizedRole,
      trang_thai: profile.trang_thai ?? 'Hoạt động',
    };
  } catch (err) {
    clearAuthSession();
    throw err;
  }
}

export async function fetchCurrentProfile(userId: string): Promise<AuthUser | null> {
  const token = getAccessToken();
  if (!token || !userId) return null;

  const profiles = await supabaseFetch<SupabaseProfileRow[]>(
    `profiles?id=eq.${encodeURIComponent(userId)}&select=*`,
    { method: 'GET' }
  );

  if (!Array.isArray(profiles) || profiles.length === 0) return null;
  const profile = profiles[0];
  const normalizedRole =
    typeof profile.role === 'string' && profile.role.trim()
      ? profile.role.trim().toLowerCase()
      : 'nhan_vien';

  return {
    id: userId,
    ho_va_ten: profile.ho_va_ten?.trim() || 'Người dùng',
    role: normalizedRole,
    trang_thai: profile.trang_thai ?? 'Hoạt động',
  };
}

export async function logoutSupabaseAuth(): Promise<void> {
  const token = getAccessToken();
  clearAuthSession();
  if (!token) return;
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Best-effort server logout
  }
}

// --- Projects (du_an) ---

export async function fetchProjects(): Promise<ProjectItem[]> {
  return supabaseFetch<ProjectItem[]>('du_an?select=*&order=ngay_tao.desc', {
    method: 'GET',
  });
}

export async function createProject(payload: ProjectPayload): Promise<ProjectItem[]> {
  return supabaseFetch<ProjectItem[]>('du_an', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateProject(id: string, payload: Omit<ProjectPayload, 'id'>): Promise<ProjectItem[]> {
  return supabaseFetch<ProjectItem[]>(`du_an?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteProject(id: string): Promise<ProjectItem[]> {
  return supabaseFetch<ProjectItem[]>(`du_an?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Users / Profiles (profiles) ---

export async function fetchUsers(): Promise<AuthUser[]> {
  return supabaseFetch<AuthUser[]>('profiles?select=id,ho_va_ten,role,trang_thai&order=id.asc', {
    method: 'GET',
  });
}

export async function createUser(payload: UserPayload): Promise<AuthUser[]> {
  return supabaseFetch<AuthUser[]>('profiles', {
    method: 'POST',
    body: JSON.stringify({
      ...(payload.id ? { id: payload.id } : {}),
      ho_va_ten: payload.ho_va_ten,
      trang_thai: payload.trang_thai,
    }),
  });
}

export async function updateUser(id: string, payload: Omit<UserPayload, 'id'>): Promise<AuthUser[]> {
  const body: Record<string, string> = {
    ho_va_ten: payload.ho_va_ten,
    trang_thai: payload.trang_thai,
  };

  return supabaseFetch<AuthUser[]>(`profiles?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteUser(id: string): Promise<AuthUser[]> {
  return supabaseFetch<AuthUser[]>(`profiles?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Schedule (schedule) ---

export async function fetchSchedules(): Promise<ScheduleItem[]> {
  return supabaseFetch<ScheduleItem[]>('schedule?select=*&order=ngay.desc.nullslast,id.desc', {
    method: 'GET',
  });
}

export async function createSchedule(payload: SchedulePayload): Promise<ScheduleItem[]> {
  return supabaseFetch<ScheduleItem[]>('schedule', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSchedule(
  id: number,
  payload: SchedulePayload
): Promise<ScheduleItem[]> {
  return supabaseFetch<ScheduleItem[]>(`schedule?id=eq.${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateScheduleStatus(
  id: number,
  trangThai: string
): Promise<ScheduleItem[]> {
  return supabaseFetch<ScheduleItem[]>(`schedule?id=eq.${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    body: JSON.stringify({ trang_thai: trangThai }),
  });
}

export async function deleteSchedule(id: number): Promise<ScheduleItem[]> {
  return supabaseFetch<ScheduleItem[]>(`schedule?id=eq.${encodeURIComponent(String(id))}`, {
    method: 'DELETE',
  });
}

// --- File Manager (file_manager) ---

export async function fetchFiles(): Promise<FileManagerItem[]> {
  return supabaseFetch<FileManagerItem[]>('file_manager?select=*&order=ngay_tao.desc,id.desc', {
    method: 'GET',
  });
}

export async function fetchFilesByProject(duAnId: string): Promise<FileManagerItem[]> {
  return supabaseFetch<FileManagerItem[]>(
    `file_manager?du_an_id=eq.${encodeURIComponent(duAnId)}&select=*&order=ngay_tao.desc,id.desc`,
    { method: 'GET' }
  );
}

export async function createFileRecord(payload: FileManagerPayload): Promise<FileManagerItem[]> {
  return supabaseFetch<FileManagerItem[]>('file_manager', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateFileRecord(
  id: number,
  payload: FileManagerPayload
): Promise<FileManagerItem[]> {
  const rows = await supabaseFetch<FileManagerItem[]>(
    `file_manager?id=eq.${encodeURIComponent(String(id))}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return ensureRowsModified(rows, 'cập nhật file');
}

export async function deleteFileRecord(id: number): Promise<FileManagerItem[]> {
  const rows = await supabaseFetch<FileManagerItem[]>(
    `file_manager?id=eq.${encodeURIComponent(String(id))}`,
    {
      method: 'DELETE',
    }
  );
  return ensureRowsModified(rows, 'xóa file');
}

// --- Project Images (hinh_anh_du_an) ---

export async function fetchProjectImages(duAnId: string): Promise<ProjectImageItem[]> {
  return supabaseFetch<ProjectImageItem[]>(
    `hinh_anh_du_an?du_an_id=eq.${encodeURIComponent(duAnId)}&select=*`,
    { method: 'GET' }
  );
}

export async function createProjectImage(
  payload: ProjectImagePayload
): Promise<ProjectImageItem[]> {
  return supabaseFetch<ProjectImageItem[]>('hinh_anh_du_an', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteProjectImage(id: number | string): Promise<ProjectImageItem[]> {
  return supabaseFetch<ProjectImageItem[]>(
    `hinh_anh_du_an?id=eq.${encodeURIComponent(String(id))}`,
    { method: 'DELETE' }
  );
}

// --- Hồ sơ (ho_so) ---

export async function fetchHoSo(): Promise<HoSoItem[]> {
  return supabaseFetch<HoSoItem[]>('ho_so?select=*&order=ngay_tai.desc,id.desc', {
    method: 'GET',
  });
}

export async function fetchHoSoByProject(duAnId: string): Promise<HoSoItem[]> {
  return supabaseFetch<HoSoItem[]>(
    `ho_so?du_an_id=eq.${encodeURIComponent(duAnId)}&select=*&order=ngay_tai.desc,id.desc`,
    { method: 'GET' }
  );
}

export async function createHoSo(payload: HoSoPayload): Promise<HoSoItem[]> {
  return supabaseFetch<HoSoItem[]>('ho_so', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateHoSo(
  id: string,
  payload: Omit<HoSoPayload, 'id'>
): Promise<HoSoItem[]> {
  const rows = await supabaseFetch<HoSoItem[]>(`ho_so?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return ensureRowsModified(rows, 'cập nhật hồ sơ');
}

export async function deleteHoSo(id: string): Promise<HoSoItem[]> {
  const rows = await supabaseFetch<HoSoItem[]>(`ho_so?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return ensureRowsModified(rows, 'xóa hồ sơ');
}

// --- Công tác (cong_tac) ---

export async function fetchAllCongTac(): Promise<CongTacItem[]> {
  return supabaseFetch<CongTacItem[]>('cong_tac?select=*&order=tang_khu_vuc.asc', {
    method: 'GET',
  });
}

export async function fetchCongTacByProject(duAnId: string): Promise<CongTacItem[]> {
  return supabaseFetch<CongTacItem[]>(
    `cong_tac?du_an_id=eq.${encodeURIComponent(duAnId)}&select=*&order=tang_khu_vuc.asc`,
    { method: 'GET' }
  );
}

export async function createCongTac(payload: CongTacPayload): Promise<CongTacItem[]> {
  return supabaseFetch<CongTacItem[]>('cong_tac', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCongTac(
  id: string,
  payload: Omit<CongTacPayload, 'id'>
): Promise<CongTacItem[]> {
  const rows = await supabaseFetch<CongTacItem[]>(`cong_tac?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return ensureRowsModified(rows, 'cập nhật công tác');
}

export async function deleteCongTac(id: string): Promise<CongTacItem[]> {
  const rows = await supabaseFetch<CongTacItem[]>(`cong_tac?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return ensureRowsModified(rows, 'xóa công tác');
}

// --- Tầng dự án (du_an_tang) ---

export async function fetchProjectFloors(duAnId: string): Promise<DuAnTangItem[]> {
  return supabaseFetch<DuAnTangItem[]>(
    `du_an_tang?du_an_id=eq.${encodeURIComponent(duAnId)}&select=*`,
    { method: 'GET' }
  );
}

// --- Khối lượng chi tiết (khoi_luong_chi_tiet) ---

export async function fetchKhoiLuongByCongTac(congTacId: string): Promise<KhoiLuongChiTietItem[]> {
  return supabaseFetch<KhoiLuongChiTietItem[]>(
    `khoi_luong_chi_tiet?cong_tac_id=eq.${encodeURIComponent(congTacId)}&select=*`,
    { method: 'GET' }
  );
}

export async function createKhoiLuong(
  payload: KhoiLuongChiTietPayload
): Promise<KhoiLuongChiTietItem[]> {
  return supabaseFetch<KhoiLuongChiTietItem[]>('khoi_luong_chi_tiet', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateKhoiLuong(
  id: string,
  payload: Omit<KhoiLuongChiTietPayload, 'id'>
): Promise<KhoiLuongChiTietItem[]> {
  const rows = await supabaseFetch<KhoiLuongChiTietItem[]>(
    `khoi_luong_chi_tiet?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return ensureRowsModified(rows, 'cập nhật dòng khối lượng');
}

export async function deleteKhoiLuong(id: string): Promise<KhoiLuongChiTietItem[]> {
  const rows = await supabaseFetch<KhoiLuongChiTietItem[]>(
    `khoi_luong_chi_tiet?id=eq.${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return ensureRowsModified(rows, 'xóa dòng khối lượng');
}

// --- Thiết bị (thiet_bi) ---

export async function fetchAllThietBi(): Promise<ThietBiItem[]> {
  return supabaseFetch<ThietBiItem[]>(
    'thiet_bi?select=*&order=stt.asc.nullslast,ngay_tao.asc,id.asc',
    { method: 'GET' }
  );
}

export async function fetchThietBiByProject(duAnId: string): Promise<ThietBiItem[]> {
  return supabaseFetch<ThietBiItem[]>(
    `thiet_bi?du_an_id=eq.${encodeURIComponent(duAnId)}&select=*&order=stt.asc.nullslast,ngay_tao.asc,id.asc`,
    { method: 'GET' }
  );
}

export async function createThietBi(payload: ThietBiPayload): Promise<ThietBiItem[]> {
  return supabaseFetch<ThietBiItem[]>('thiet_bi', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateThietBi(
  id: string,
  payload: Omit<ThietBiPayload, 'id'>
): Promise<ThietBiItem[]> {
  return supabaseFetch<ThietBiItem[]>(`thiet_bi?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteThietBi(id: string): Promise<ThietBiItem[]> {
  return supabaseFetch<ThietBiItem[]>(`thiet_bi?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Công việc (cong_viec) ---

export async function fetchAllCongViec(): Promise<CongViecItem[]> {
  return supabaseFetch<CongViecItem[]>(
    'cong_viec?select=*&order=ngay.desc.nullslast,id.desc',
    { method: 'GET' }
  );
}

export async function fetchCongViecByProject(duAnId: string): Promise<CongViecItem[]> {
  return supabaseFetch<CongViecItem[]>(
    `cong_viec?du_an_id=eq.${encodeURIComponent(duAnId)}&select=*&order=ngay.desc.nullslast,id.desc`,
    { method: 'GET' }
  );
}

export async function createCongViec(payload: CongViecPayload): Promise<CongViecItem[]> {
  return supabaseFetch<CongViecItem[]>('cong_viec', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCongViec(
  id: string,
  payload: Omit<CongViecPayload, 'id'>
): Promise<CongViecItem[]> {
  return supabaseFetch<CongViecItem[]>(`cong_viec?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateCongViecStatus(
  id: string,
  trangThai: string
): Promise<CongViecItem[]> {
  return supabaseFetch<CongViecItem[]>(`cong_viec?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ trang_thai: trangThai }),
  });
}

export async function deleteCongViec(id: string): Promise<CongViecItem[]> {
  return supabaseFetch<CongViecItem[]>(`cong_viec?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Phân quyền xem dự án (du_an_members) ---

export function isMissingPermissionsTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: string; status?: number; message?: string };
  if (candidate.code === 'PGRST205' || candidate.code === '42P01') return true;
  if (
    candidate.status === 404 &&
    typeof candidate.message === 'string' &&
    candidate.message.includes('du_an_members')
  ) {
    return true;
  }
  return false;
}

export async function fetchAllProjectPermissions(): Promise<ProjectPermissionItem[]> {
  return supabaseFetch<ProjectPermissionItem[]>(
    'du_an_members?select=id,du_an_id,user_id',
    { method: 'GET' }
  );
}

export async function fetchProjectPermissionsByUser(
  userId: string
): Promise<ProjectPermissionItem[]> {
  return supabaseFetch<ProjectPermissionItem[]>(
    `du_an_members?user_id=eq.${encodeURIComponent(userId)}&select=id,du_an_id,user_id`,
    { method: 'GET' }
  );
}

export async function fetchProjectPermissionsByProject(
  duAnId: string
): Promise<ProjectPermissionItem[]> {
  return supabaseFetch<ProjectPermissionItem[]>(
    `du_an_members?du_an_id=eq.${encodeURIComponent(duAnId)}&select=id,du_an_id,user_id,profiles(ho_va_ten,role)`,
    { method: 'GET' }
  );
}

export async function fetchProjectMembers(
  duAnId: string
): Promise<ProjectPermissionItem[]> {
  return supabaseFetch<ProjectPermissionItem[]>(
    `du_an_members?du_an_id=eq.${encodeURIComponent(duAnId)}&select=id,user_id,profiles(ho_va_ten,role)`,
    { method: 'GET' }
  );
}

export async function addProjectMember(
  duAnId: string,
  userId: string
): Promise<ProjectPermissionItem[]> {
  return supabaseFetch<ProjectPermissionItem[]>('du_an_members', {
    method: 'POST',
    body: JSON.stringify({
      du_an_id: duAnId,
      user_id: userId,
    }),
  });
}

export async function removeProjectMember(
  memberId: number | string
): Promise<ProjectPermissionItem[]> {
  return supabaseFetch<ProjectPermissionItem[]>(
    `du_an_members?id=eq.${encodeURIComponent(String(memberId))}`,
    { method: 'DELETE' }
  );
}

export async function replaceUserProjectPermissions(
  userId: string,
  targetDuAnIds: string[]
): Promise<void> {
  const existing = await fetchProjectPermissionsByUser(userId);
  const existingIds = existing
    .map((r) => r.du_an_id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
  const existingSet = new Set(existingIds);
  const targetSet = new Set(targetDuAnIds);

  const toRemove = existingIds.filter((id) => !targetSet.has(id));
  const toAdd = Array.from(targetSet).filter((id) => !existingSet.has(id));

  for (const duAnId of toRemove) {
    await supabaseFetch<ProjectPermissionItem[]>(
      `du_an_members?user_id=eq.${encodeURIComponent(userId)}&du_an_id=eq.${encodeURIComponent(duAnId)}`,
      { method: 'DELETE' }
    );
  }

  if (toAdd.length > 0) {
    await supabaseFetch<ProjectPermissionItem[]>('du_an_members', {
      method: 'POST',
      body: JSON.stringify(toAdd.map((duAnId) => ({ user_id: userId, du_an_id: duAnId }))),
    });
  }
}

export async function replaceProjectMemberPermissions(
  duAnId: string,
  targetUserIds: string[]
): Promise<void> {
  const existing = await fetchProjectPermissionsByProject(duAnId);
  const existingSet = new Set(existing.map((r) => r.user_id));
  const targetSet = new Set(targetUserIds);

  const toRemove = existing.map((r) => r.user_id).filter((id) => !targetSet.has(id));
  const toAdd = Array.from(targetSet).filter((id) => !existingSet.has(id));

  for (const userId of toRemove) {
    await supabaseFetch<ProjectPermissionItem[]>(
      `du_an_members?du_an_id=eq.${encodeURIComponent(duAnId)}&user_id=eq.${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
  }

  if (toAdd.length > 0) {
    await supabaseFetch<ProjectPermissionItem[]>('du_an_members', {
      method: 'POST',
      body: JSON.stringify(toAdd.map((userId) => ({ du_an_id: duAnId, user_id: userId }))),
    });
  }
}

// --- Hồ sơ công ty & Dự án đã làm (Public tables) ---

export async function fetchCompanyInfo(): Promise<CompanyInfoItem | null> {
  const rows = await supabasePublicFetch<CompanyInfoItem[]>('thong_tin_cty?select=*&limit=1');
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function createCompanyInfo(
  payload: CompanyInfoPayload
): Promise<CompanyInfoItem[]> {
  return supabaseFetch<CompanyInfoItem[]>('thong_tin_cty', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCompanyInfo(
  id: string,
  payload: CompanyInfoPayload
): Promise<CompanyInfoItem[]> {
  const rows = await supabaseFetch<CompanyInfoItem[]>(
    `thong_tin_cty?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return ensureRowsModified(rows, 'cập nhật thông tin công ty');
}

export async function fetchCompanyGallery(): Promise<CompanyGalleryItem[]> {
  const rows = await supabasePublicFetch<CompanyGalleryItem[]>('company_gallery?select=*');
  return Array.isArray(rows) ? rows : [];
}

export async function fetchCompletedProjects(): Promise<CompletedProjectItem[]> {
  const rows = await supabasePublicFetch<CompletedProjectItem[]>(
    'du_an_da_lam?select=id,ten_du_an,thong_tin_du_an,ngay_tao&order=ngay_tao.desc.nullslast'
  );
  return Array.isArray(rows) ? rows : [];
}

export async function fetchCompletedProjectImages(): Promise<CompletedProjectImageItem[]> {
  const rows = await supabasePublicFetch<CompletedProjectImageItem[]>(
    'hinh_anh_du_an?select=id,du_an_id,hinh_anh_url,ngay_tao&order=ngay_tao.asc.nullslast'
  );
  return Array.isArray(rows) ? rows : [];
}

export async function addCompanyGalleryItem(
  payload: CompanyGalleryPayload
): Promise<CompanyGalleryItem[]> {
  return supabaseFetch<CompanyGalleryItem[]>('company_gallery', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteCompanyGalleryItem(
  id: string
): Promise<CompanyGalleryItem[]> {
  const rows = await supabaseFetch<CompanyGalleryItem[]>(
    `company_gallery?id=eq.${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return ensureRowsModified(rows, 'xóa hình ảnh');
}

