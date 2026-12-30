export type ProjectStatus = 'Chưa triển khai' | 'Đang triển khai' | 'Hoàn thành';

export type UserStatus = 'Hoạt động' | 'Khóa';

export type UserRole = 'admin' | 'nhan_vien';

export interface AuthUser {
  id: string;
  email?: string;
  ho_va_ten: string;
  role?: UserRole | string;
  trang_thai: UserStatus | string;
}

export interface ProjectItem {
  id: string;
  ten_du_an: string;
  nguoi_phu_trach: string;
  trang_thai: ProjectStatus | string;
  ngay_tao: string;
  dia_chi?: string | null;
  thong_tin?: string | null;
  [key: string]: unknown;
}

export interface ProjectPayload {
  id?: string;
  ten_du_an: string;
  nguoi_phu_trach: string;
  trang_thai: ProjectStatus | string;
  ngay_tao: string;
  dia_chi: string | null;
  thong_tin: string | null;
}

export interface ProjectImageItem {
  id: number | string;
  du_an_id: string;
  url_anh: string;
  ten_anh?: string | null;
  ghi_chu?: string | null;
  ngay_tao?: string | null;
  [key: string]: unknown;
}

export interface ProjectImagePayload {
  du_an_id: string;
  url_anh: string;
  ten_anh?: string;
  ghi_chu?: string;
}

export interface UserPayload {
  id?: string;
  ho_va_ten: string;
  pass?: string;
  trang_thai: UserStatus | string;
}

export type ScheduleStatus = 'Đang chờ' | 'Hoàn thành' | 'Quá hạn/Hủy';

export interface ScheduleItem {
  id: number;
  ngay: string;
  cong_viec: string;
  ghi_chu: string | null;
  trang_thai?: ScheduleStatus | string | null;
  [key: string]: unknown;
}

export interface SchedulePayload {
  ngay: string;
  cong_viec: string;
  ghi_chu: string;
  trang_thai: ScheduleStatus | string;
}

export interface FileManagerItem {
  id: number;
  du_an_id: string | null;
  ten_file: string;
  duong_dan: string;
  ghi_chu: string | null;
  ngay_tao: string;
  nguoi_tao?: string | null;
  [key: string]: unknown;
}

export interface FileManagerPayload {
  du_an_id: string | null;
  ten_file: string;
  duong_dan: string;
  ghi_chu: string;
  ngay_tao?: string;
  nguoi_tao?: string | null;
}

export interface HoSoItem {
  id: string;
  du_an_id: string | null;
  ten_ho_so: string;
  url_ho_so: string;
  file_pdf?: string | null;
  ngay_tai: string | null;
  nguoi_tao?: string | null;
  [key: string]: unknown;
}

export interface HoSoPayload {
  id?: string;
  du_an_id: string | null;
  ten_ho_so: string;
  url_ho_so: string;
  file_pdf: string | null;
  ngay_tai?: string;
  nguoi_tao?: string | null;
}

export type TaskStatus = 'Chưa làm' | 'Đang làm' | 'Hoàn thành';

export interface DuAnTangItem {
  id?: number | string;
  du_an_id: string;
  ten_tang?: string;
  tang_khu_vuc?: string;
  [key: string]: unknown;
}

export interface CongTacItem {
  id: string;
  du_an_id: string;
  ten_cong_tac: string;
  tang_khu_vuc: string | null;
  don_vi: string | null;
  link_ban_ve: string | null;
  trang_thai: TaskStatus | string;
  ghi_chu: string | null;
  ngay_tao?: string | null;
  [key: string]: unknown;
}

export interface CongTacPayload {
  id?: string;
  du_an_id: string;
  ten_cong_tac: string;
  tang_khu_vuc: string | null;
  don_vi: string | null;
  link_ban_ve: string | null;
  trang_thai: TaskStatus | string;
  ghi_chu: string | null;
  ngay_tao?: string;
}

export interface KhoiLuongChiTietItem {
  id: string;
  cong_tac_id: string;
  vi_tri: string | null;
  khoi_luong: number | null;
  ghi_chu: string | null;
  [key: string]: unknown;
}

export interface KhoiLuongChiTietPayload {
  id?: string;
  cong_tac_id: string;
  vi_tri: string;
  khoi_luong: number;
  ghi_chu: string | null;
}

export interface ThietBiItem {
  id: string;
  stt?: number | null;
  du_an_id: string | null;
  ten_thiet_bi: string;
  so_luong: number | null;
  don_vi: string | null;
  ghi_chu: string | null;
  ngay_tao: string | null;
  [key: string]: unknown;
}

export interface ThietBiPayload {
  id?: string;
  stt?: number | null;
  du_an_id: string | null;
  ten_thiet_bi: string;
  so_luong: number | null;
  don_vi: string | null;
  ghi_chu: string | null;
  ngay_tao?: string;
}

export interface CongViecItem {
  id: string;
  du_an_id: string | null;
  ngay: string | null;
  cong_viec: string;
  deadline: string | null;
  nguoi_dam_nhan?: string | null;
  trang_thai?: ScheduleStatus | string | null;
  ghi_chu: string | null;
  [key: string]: unknown;
}

export interface CongViecPayload {
  id?: string;
  du_an_id: string | null;
  ngay: string;
  cong_viec: string;
  deadline: string | null;
  nguoi_dam_nhan: string | null;
  trang_thai: ScheduleStatus | string;
  ghi_chu: string | null;
}

export interface ProjectPermissionProfile {
  ho_va_ten?: string | null;
  role?: string | null;
}

export interface ProjectPermissionItem {
  id?: number | string;
  du_an_id?: string;
  user_id: string;
  created_at?: string;
  profiles?: ProjectPermissionProfile | ProjectPermissionProfile[] | null;
}

export interface CompanyInfoItem {
  id: string;
  ten_cty: string;
  gioi_thieu: string | null;
  nguoi_dai_dien: string | null;
  dia_chi: string | null;
  sdt: string | null;
  email: string | null;
  logo_url?: string | null;
  [key: string]: unknown;
}

export interface CompanyInfoPayload {
  ten_cty: string;
  gioi_thieu: string | null;
  nguoi_dai_dien: string | null;
  dia_chi: string | null;
  sdt: string | null;
  email: string | null;
  logo_url?: string | null;
}

export interface CompanyGalleryItem {
  id: string;
  image_url: string;
  mo_ta: string | null;
  [key: string]: unknown;
}

export interface CompanyGalleryPayload {
  image_url: string;
  mo_ta: string | null;
}

export interface CompletedProjectItem {
  id: string;
  ten_du_an: string;
  thong_tin_du_an: string | null;
  ngay_tao?: string | null;
  [key: string]: unknown;
}

export interface CompletedProjectImageItem {
  id: string;
  du_an_id: string;
  hinh_anh_url: string;
  ngay_tao?: string | null;
  [key: string]: unknown;
}

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

