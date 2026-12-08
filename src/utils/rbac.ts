import type { LoginLockState, MaNhomQuyen, MenuKey } from '../types/schema';

export interface RolePermissions {
  visibleMenus: MenuKey[];
  defaultMenu: MenuKey;
  canManageCatalog: boolean;
  canManagePlan: boolean;
  canReceiveApplication: boolean;
  canUpdateApplicationStatus: boolean;
  canViewSensitiveDecrypted: boolean;
  canRunCutoffSimulation: boolean;
  canApproveCutoff: boolean;
  canUpdateAdmissionCheck: boolean;
  canManageUsers: boolean;
  canViewAuditLog: boolean;
  description: string;
}

export const ROLE_PERMISSIONS: Record<MaNhomQuyen, RolePermissions> = {
  LANH_DAO: {
    visibleMenus: ['danh_muc', 'ho_so', 'xet_tuyen', 'nhap_hoc', 'bao_cao'],
    defaultMenu: 'bao_cao',
    canManageCatalog: false,
    canManagePlan: false,
    canReceiveApplication: false,
    canUpdateApplicationStatus: false,
    canViewSensitiveDecrypted: true,
    canRunCutoffSimulation: false,
    canApproveCutoff: true,
    canUpdateAdmissionCheck: false,
    canManageUsers: false,
    canViewAuditLog: false,
    description: 'Xem toàn bộ dữ liệu tuyển sinh, phê duyệt điểm chuẩn chính thức và xem báo cáo hỗ trợ ra quyết định (DSS).',
  },
  THU_KY: {
    visibleMenus: ['danh_muc', 'ho_so', 'bao_cao'],
    defaultMenu: 'ho_so',
    canManageCatalog: false,
    canManagePlan: true,
    canReceiveApplication: true,
    canUpdateApplicationStatus: true,
    canViewSensitiveDecrypted: true,
    canRunCutoffSimulation: false,
    canApproveCutoff: false,
    canUpdateAdmissionCheck: false,
    canManageUsers: false,
    canViewAuditLog: false,
    description: 'Tiếp nhận hồ sơ sơ tuyển mới, kiểm tra tính hợp lệ, cập nhật trạng thái và theo dõi lịch sử xử lý hồ sơ.',
  },
  XU_LY_DIEM: {
    visibleMenus: ['danh_muc', 'ho_so', 'xet_tuyen', 'bao_cao'],
    defaultMenu: 'xet_tuyen',
    canManageCatalog: false,
    canManagePlan: false,
    canReceiveApplication: false,
    canUpdateApplicationStatus: false,
    canViewSensitiveDecrypted: false,
    canRunCutoffSimulation: true,
    canApproveCutoff: false,
    canUpdateAdmissionCheck: false,
    canManageUsers: false,
    canViewAuditLog: false,
    description: 'Chạy mô phỏng phương án điểm chuẩn theo chỉ tiêu vùng/giới tính và trình dự thảo lên Hội đồng Tuyển sinh.',
  },
  TIEP_NHAN_NH: {
    visibleMenus: ['ho_so', 'nhap_hoc', 'bao_cao'],
    defaultMenu: 'nhap_hoc',
    canManageCatalog: false,
    canManagePlan: false,
    canReceiveApplication: false,
    canUpdateApplicationStatus: false,
    canViewSensitiveDecrypted: true,
    canRunCutoffSimulation: false,
    canApproveCutoff: false,
    canUpdateAdmissionCheck: true,
    canManageUsers: false,
    canViewAuditLog: false,
    description: 'Tiếp nhận thí sinh trúng tuyển đến nhập học, đối chiếu hồ sơ gốc, cập nhật kết quả thẩm tra lý lịch và phúc tra sức khỏe.',
  },
  QUAN_TRI: {
    visibleMenus: ['danh_muc', 'bao_cao', 'quan_tri'],
    defaultMenu: 'quan_tri',
    canManageCatalog: true,
    canManagePlan: true,
    canReceiveApplication: false,
    canUpdateApplicationStatus: false,
    canViewSensitiveDecrypted: false,
    canRunCutoffSimulation: false,
    canApproveCutoff: false,
    canUpdateAdmissionCheck: false,
    canManageUsers: true,
    canViewAuditLog: true,
    description: 'Quản trị tài khoản người dùng, phân quyền RBAC, danh mục hệ thống và giám sát tính toàn vẹn nhật ký kiểm toán SHA-256.',
  },
};

export const MENU_DEFINITIONS: Array<{ key: MenuKey; label: string }> = [
  { key: 'danh_muc', label: 'Danh mục' },
  { key: 'ho_so', label: 'Hồ sơ sơ tuyển' },
  { key: 'xet_tuyen', label: 'Xét tuyển' },
  { key: 'nhap_hoc', label: 'Nhập học' },
  { key: 'bao_cao', label: 'Báo cáo & Hỗ trợ QĐ' },
  { key: 'quan_tri', label: 'Quản trị' },
];

export function getVisibleMenus(role: MaNhomQuyen): MenuKey[] {
  return ROLE_PERMISSIONS[role].visibleMenus;
}

export function canAccessMenu(role: MaNhomQuyen, menu: MenuKey): boolean {
  return ROLE_PERMISSIONS[role].visibleMenus.includes(menu);
}

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30 * 60_000; // khóa 30 phút (mục 6.2.1)

export function isLoginLocked(lockState: LoginLockState, now: number): boolean {
  return lockState.lockedUntil !== null && now < lockState.lockedUntil;
}

export function getRemainingLockSeconds(lockState: LoginLockState, now: number): number {
  if (!isLoginLocked(lockState, now) || lockState.lockedUntil === null) {
    return 0;
  }
  return Math.ceil((lockState.lockedUntil - now) / 1000);
}

export function recordFailedLogin(lockState: LoginLockState, now: number): LoginLockState {
  const baseAttempts =
    lockState.lockedUntil !== null && now >= lockState.lockedUntil ? 0 : lockState.failedAttempts;
  const nextAttempts = baseAttempts + 1;
  if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
    return {
      failedAttempts: nextAttempts,
      lockedUntil: now + LOCKOUT_DURATION_MS,
    };
  }
  return {
    failedAttempts: nextAttempts,
    lockedUntil: null,
  };
}

export function resetLoginLock(): LoginLockState {
  return {
    failedAttempts: 0,
    lockedUntil: null,
  };
}
