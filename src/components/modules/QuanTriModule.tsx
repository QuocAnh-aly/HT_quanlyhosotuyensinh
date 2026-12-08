import React, { useMemo, useState } from 'react';
import { usePaged } from '../Pager';
import { CheckCircle2, ShieldAlert, UserPlus } from 'lucide-react';
import type {
  DatabaseState,
  MaNhomQuyen,
  TrangThaiNguoiDung,
} from '../../types/schema';
import { LABELS_NHOM_QUYEN } from '../../types/schema';
import { MENU_DEFINITIONS, ROLE_PERMISSIONS } from '../../utils/rbac';

interface QuanTriModuleProps {
  db: DatabaseState;
  currentMaND: string;
  chainCheck: { valid: boolean; brokenAtMaNK: string | null };
  onAddUser: (input: {
    TenDangNhap: string;
    HoTen: string;
    MaNhom: MaNhomQuyen;
    MaChungThu: string;
  }) => Promise<boolean>;
  onUpdateUser: (
    maND: string,
    patch: { MaNhom?: MaNhomQuyen; TrangThai?: TrangThaiNguoiDung }
  ) => void;
}

type AdminTab = 'NGUOIDUNG' | 'PHANQUYEN' | 'NHATKY';

const ROLES_LIST: MaNhomQuyen[] = [
  'LANH_DAO',
  'THU_KY',
  'XU_LY_DIEM',
  'TIEP_NHAN_NH',
  'QUAN_TRI',
];

export function QuanTriModule({
  db,
  currentMaND,
  chainCheck,
  onAddUser,
  onUpdateUser,
}: QuanTriModuleProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('NGUOIDUNG');

  // Add user form
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [hoTen, setHoTen] = useState('');
  const [maNhom, setMaNhom] = useState<MaNhomQuyen>('THU_KY');
  const [maChungThu, setMaChungThu] = useState('');

  // Audit filter
  const [actionFilter, setActionFilter] = useState('ALL');
  const [integrityChecked, setIntegrityChecked] = useState(false);

  const userMap = useMemo(
    () => new Map(db.NGUOIDUNG.map((u) => [u.MaND, u])),
    [db.NGUOIDUNG]
  );


  const filteredLogs = useMemo(() => {
    const base =
      actionFilter === 'ALL'
        ? db.NHATKY
        : db.NHATKY.filter((log) => log.HanhDong === actionFilter);
    return base.slice().reverse();
  }, [actionFilter, db.NHATKY]);
  const [pagedLogs, logPager] = usePaged(filteredLogs);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#0F172A]">Quản trị hệ thống</h2>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Phân hệ quản trị"
        className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl"
      >
        <button
          role="tab"
          aria-selected={activeTab === 'NGUOIDUNG'}
          type="button"
          onClick={() => setActiveTab('NGUOIDUNG')}
          className={`px-3.5 py-2 text-xs font-medium rounded transition-colors cursor-pointer ${
            activeTab === 'NGUOIDUNG'
              ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Người dùng ({db.NGUOIDUNG.length})
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'PHANQUYEN'}
          type="button"
          onClick={() => setActiveTab('PHANQUYEN')}
          className={`px-3.5 py-2 text-xs font-medium rounded transition-colors cursor-pointer ${
            activeTab === 'PHANQUYEN'
              ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Phân quyền
        </button>
        <button
          role="tab"
          aria-selected={activeTab === 'NHATKY'}
          type="button"
          onClick={() => setActiveTab('NHATKY')}
          className={`px-3.5 py-2 text-xs font-medium rounded transition-colors cursor-pointer ${
            activeTab === 'NHATKY'
              ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          Nhật ký ({db.NHATKY.length})
        </button>
      </div>

      {/* Tab 1: NGUOIDUNG */}
      {activeTab === 'NGUOIDUNG' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Tài khoản cán bộ
            </h3>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await onAddUser({
                  TenDangNhap: tenDangNhap,
                  HoTen: hoTen,
                  MaNhom: maNhom,
                  MaChungThu: maChungThu,
                })
              ) {
                setTenDangNhap('');
                setHoTen('');
                setMaChungThu('');
              }
            }}
            className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-end gap-3"
          >
            <div className="w-40">
              <label htmlFor="u-login" className="block text-xs font-medium text-[#334155] mb-1">
                Tên đăng nhập
              </label>
              <input
                id="u-login"
                type="text"
                required
                value={tenDangNhap}
                onChange={(e) => setTenDangNhap(e.target.value)}
                placeholder="canbo_ts02"
                className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label htmlFor="u-name" className="block text-xs font-medium text-[#334155] mb-1">
                Họ và tên (kèm quân hàm)
              </label>
              <input
                id="u-name"
                type="text"
                required
                value={hoTen}
                onChange={(e) => setHoTen(e.target.value)}
                placeholder="Đại úy Nguyễn Văn Bình"
                className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded"
              />
            </div>
            <div className="w-52">
              <label htmlFor="u-role" className="block text-xs font-medium text-[#334155] mb-1">
                Nhóm quyền (MaNhom)
              </label>
              <select
                id="u-role"
                value={maNhom}
                onChange={(e) => setMaNhom(e.target.value as MaNhomQuyen)}
                className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
              >
                {ROLES_LIST.map((r) => (
                  <option key={r} value={r}>
                    {LABELS_NHOM_QUYEN[r]}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-48">
              <label htmlFor="u-pki" className="block text-xs font-medium text-[#334155] mb-1">
                Mã chứng thư PKI
              </label>
              <input
                id="u-pki"
                type="text"
                value={maChungThu}
                onChange={(e) => setMaChungThu(e.target.value)}
                placeholder="Tự sinh nếu để trống"
                className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-[#CBD5E1] rounded"
              />
            </div>
            <button
              type="submit"
              className="h-9 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Thêm tài khoản</span>
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                  <th className="py-2.5 px-4">Mã ND</th>
                  <th className="py-2.5 px-4">Tài khoản & Họ tên</th>
                  <th className="py-2.5 px-4">Nhóm quyền</th>
                  <th className="py-2.5 px-4">Mã Chứng thư PKI</th>
                  <th className="py-2.5 px-4">Trạng thái</th>
                  <th className="py-2.5 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {db.NGUOIDUNG.map((u) => {
                  const isSelf = u.MaND === currentMaND;
                  return (
                    <tr key={u.MaND} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F766E]">
                        {u.MaND}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0F172A]">{u.HoTen}</div>
                        <div className="text-xs font-mono text-[#64748B]">{u.TenDangNhap}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Nhóm quyền của ${u.TenDangNhap}`}
                          disabled={isSelf}
                          value={u.MaNhom}
                          onChange={(e) =>
                            onUpdateUser(u.MaND, { MaNhom: e.target.value as MaNhomQuyen })
                          }
                          className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded disabled:bg-[#F1F5F9]"
                        >
                          {ROLES_LIST.map((r) => (
                            <option key={r} value={r}>
                              {LABELS_NHOM_QUYEN[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#334155]">
                        {u.MaChungThu}
                      </td>
                      <td
                        className={`py-3 px-4 text-xs font-semibold ${
                          u.TrangThai === 'HoatDong' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {u.TrangThai === 'HoatDong' ? 'Đang hoạt động' : 'Tạm khóa'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isSelf ? (
                          <span className="text-xs text-[#64748B]">Đang đăng nhập</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateUser(u.MaND, {
                                TrangThai: u.TrangThai === 'HoatDong' ? 'TamKhoa' : 'HoatDong',
                              })
                            }
                            className="px-2.5 py-1 text-xs font-medium text-[#0F766E] border border-[#CBD5E1] hover:bg-[#E2E8F0] rounded cursor-pointer"
                          >
                            {u.TrangThai === 'HoatDong' ? 'Tạm khóa' : 'Mở khóa'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: RBAC Matrix */}
      {activeTab === 'PHANQUYEN' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Phân quyền theo nhóm
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                  <th className="py-2.5 px-4">Nhóm quyền</th>
                  {MENU_DEFINITIONS.map((m) => (
                    <th key={m.key} className="py-2.5 px-3 text-center whitespace-nowrap">
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {ROLES_LIST.map((role) => {
                  const perms = ROLE_PERMISSIONS[role];
                  return (
                    <tr key={role} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F172A]">
                          {LABELS_NHOM_QUYEN[role]}
                        </div>
                        <div className="text-xs text-[#64748B] mt-0.5">{perms.description}</div>
                      </td>
                      {MENU_DEFINITIONS.map((m) => {
                        const allowed = perms.visibleMenus.includes(m.key);
                        return (
                          <td
                            key={m.key}
                            className={`py-3 px-3 text-center text-xs font-semibold ${
                              allowed ? 'text-[#15803D]' : 'text-[#94A3B8]'
                            }`}
                          >
                            {allowed ? 'Có quyền' : 'Ẩn'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: NHATKY */}
      {activeTab === 'NHATKY' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Lọc loại hành động nhật ký"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded"
              >
                <option value="ALL">Tất cả hành động ({db.NHATKY.length})</option>
                <option value="LOGIN">LOGIN</option>
                <option value="LOGOUT">LOGOUT</option>
                <option value="INSERT">INSERT</option>
                <option value="UPDATE">UPDATE</option>
              </select>

              <button
                type="button"
                onClick={() => setIntegrityChecked(true)}
                className="h-9 px-3.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded cursor-pointer"
              >
                Kiểm tra tính toàn vẹn SHA-256
              </button>
            </div>

            {integrityChecked && (
              <div
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  chainCheck.valid ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {chainCheck.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      Chuỗi băm SHA-256 toàn vẹn 100% ({db.NHATKY.length}/{db.NHATKY.length} bản ghi hợp lệ)
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    <span>Phát hiện sai lệch mã băm tại bản ghi {chainCheck.brokenAtMaNK}</span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left font-semibold text-[#475569]">
                    <th className="py-2.5 px-3 whitespace-nowrap">Mã NK</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Thời gian</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Người dùng</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Hành động</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Bảng · Bản ghi</th>
                    <th className="py-2.5 px-3">Giá trị mới / Mô tả</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Mã băm SHA-256 (MaBam)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {pagedLogs.map((log) => {
                    const user = userMap.get(log.MaND);
                    return (
                      <tr key={log.MaNK} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#0F766E] whitespace-nowrap">
                          {log.MaNK}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#475569] whitespace-nowrap">
                          {log.ThoiGian}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-medium text-[#0F172A]">
                            {user ? user.TenDangNhap : log.MaND}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#0F766E] whitespace-nowrap">
                          {log.HanhDong}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#334155] whitespace-nowrap">
                          {log.TenBang} · {log.MaBanGhi}
                        </td>
                        <td className="py-2.5 px-3 text-[#1E293B] max-w-xs">{log.GiaTriMoi}</td>
                        <td
                          className="py-2.5 px-3 font-mono text-[11px] text-[#64748B] whitespace-nowrap"
                          title={log.MaBam}
                        >
                          {log.MaBam.slice(0, 20)}…
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
{logPager}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
