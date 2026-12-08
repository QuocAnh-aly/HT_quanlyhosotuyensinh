/* Hệ thống đơn chọn 2 mức theo Bảng 6.1 của báo cáo; chỉ hiện mục người dùng có quyền. */
import type { MaNhomQuyen, MenuKey } from '../types/schema';
import { canAccessMenu } from './rbac';

export interface NavItem {
  id: string;
  label: string;
  module?: MenuKey;
  resource?: string; // màn hình trong server/resources.ts
  print?: boolean;
  upload?: boolean;
}

export interface NavSection {
  key: string;
  label: string;
  icon: 'home' | 'catalog' | 'file' | 'calc' | 'enroll' | 'report' | 'admin' | 'isr';
  items: NavItem[];
}

type Entry = [label: string, target: string, roles?: MaNhomQuyen[]];

const ADMIN: MaNhomQuyen[] = ['QUAN_TRI'];
const PLAN: MaNhomQuyen[] = ['QUAN_TRI', 'THU_KY'];
const ISR: MaNhomQuyen[] = ['LANH_DAO', 'TIEP_NHAN_NH'];

const MENU: Array<[string, string, NavSection['icon'], Entry[]]> = [
  ['2', 'Danh mục', 'catalog', [
    ['Xem và thêm mới', 'danh_muc'],
    ['Ngành đào tạo', 'r:nganh', ADMIN],
    ['Đợt tuyển sinh, mốc', 'r:dot', ADMIN],
    ['Đơn vị sơ tuyển', 'r:donvi', ADMIN],
    ['Sửa, xóa chỉ tiêu', 'r:chitieu', PLAN],
    ['Sửa, xóa kế hoạch', 'r:kehoach', PLAN],
    ['Tổ hợp, môn thi', 'r:tohop', ADMIN],
    ['Ưu tiên, tham số', 'r:uutien', ADMIN],
    ['Tỉnh, vùng', 'r:tinh', ADMIN],
  ]],
  ['3', 'Hồ sơ sơ tuyển', 'file', [
    ['Tiếp nhận và theo dõi', 'ho_so'],
    ['Sửa, hủy hồ sơ', 'r:hoso', ['THU_KY']],
    ['Yêu cầu thay đổi', 'r:yeucau', ['THU_KY']],
  ]],
  ['4', 'Xét tuyển', 'calc', [
    ['Xử lý điểm', 'tep', ['XU_LY_DIEM']],
    ['Điểm chuẩn', 'xet_tuyen'],
    ['Điểm thi từng thí sinh', 'r:diemthi', ['XU_LY_DIEM']],
    ['Chi tiết đối chiếu', 'r:doichieu', ['XU_LY_DIEM']],
    ['Công bố kết quả', 'r:congbo', ['THU_KY', 'LANH_DAO']],
    ['Yêu cầu thay đổi', 'r:yeucau', ['XU_LY_DIEM', 'LANH_DAO']],
  ]],
  ['5', 'Nhập học', 'enroll', [
    ['Tiếp nhận thí sinh', 'nhap_hoc'],
    ['Xét tuyển bổ sung', 'r:bosung', ['THU_KY', 'LANH_DAO']],
    ['Phân ngành', 'r:phannganh', ['TIEP_NHAN_NH', 'LANH_DAO']],
    ['Bàn giao học viên', 'r:bangiao', ['TIEP_NHAN_NH', 'LANH_DAO']],
  ]],
  ['6', 'Báo cáo', 'report', [
    ['Báo cáo và hỗ trợ quyết định', 'bao_cao'],
    ['In tài liệu', 'in'],
  ]],
  ['7', 'Quản trị', 'admin', [
    ['Người dùng và nhật ký', 'quan_tri'],
    ['Sửa tài khoản, mật khẩu', 'r:nguoidung', ADMIN],
    ['Sao lưu dữ liệu', 'r:saoluu', ADMIN],
    ['Xuất dữ liệu', 'r:xuat', ['QUAN_TRI', 'TIEP_NHAN_NH']],
    ['Cảnh báo an ninh', 'r:canhbao', ['QUAN_TRI', 'LANH_DAO']],
  ]],
  ['8', 'Tình báo – Trinh sát', 'isr', [
    ['Tin báo', 'r:tinbao', ISR],
    ['Quy tắc dấu hiệu', 'r:quytac', ISR],
    ['Dấu hiệu nghi vấn', 'r:dauhieu', ISR],
    ['Điểm rủi ro', 'r:ruiro', ISR],
    ['Nhiệm vụ trinh sát', 'r:nhiemvu', [...ISR, 'QUAN_TRI']],
    ['Bản tin tình báo', 'r:bantin', ISR],
  ]],
];

export function visibleSections(role: MaNhomQuyen): NavSection[] {
  const home: NavSection = { key: '1', label: '1. Tổng quan', icon: 'home', items: [{ id: 'tong_quan', label: 'Tổng quan' }] };
  const sections = MENU.map(([key, label, icon, entries]): NavSection => ({
    key,
    label: `${key}. ${label}`,
    icon,
    items: entries
      .filter(([, target, roles]) =>
        (!roles || roles.includes(role)) &&
        (target.startsWith('r:') || target === 'tep' || canAccessMenu(role, (target === 'in' ? 'bao_cao' : target) as MenuKey))
      )
      .map(([name, target], index): NavItem => ({
        id: `${key}:${target}`,
        label: `${key}.${index + 1} ${name}`,
        ...(target === 'in'
          ? { print: true }
          : target === 'tep'
            ? { upload: true }
          : target.startsWith('r:')
            ? { resource: target.slice(2) }
            : { module: target as MenuKey }),
      })),
  }));
  const account: NavSection = { key: '9', label: '9. Tài khoản', icon: 'admin', items: [{ id: '9:r:matkhau', label: '9.1 Đổi mật khẩu', resource: 'matkhau' }] };
  return [home, ...sections.filter((s) => s.items.length > 0), account];
}

export function findScreen(sections: NavSection[], id: string): NavItem {
  return sections.flatMap((s) => s.items).find((i) => i.id === id) ?? sections[0].items[0];
}
