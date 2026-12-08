import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type {
  CHITIEU,
  DONVI_ST,
  DOTTS,
  DatabaseState,
  GioiTinh,
  KEHOACH_TIEPNHAN,
  NGANH,
  TrangThaiDot,
  VungTuyenSinh,
} from '../../types/schema';
import {
  LABELS_GIOITINH,
  LABELS_TRANGTHAI_DOT,
  LABELS_VUNG,
} from '../../types/schema';
import type { RolePermissions } from '../../utils/rbac';

interface DanhMucModuleProps {
  db: DatabaseState;
  permissions: RolePermissions;
  onAddNganh: (item: NGANH) => Promise<boolean>;
  onAddDotTS: (item: DOTTS) => Promise<boolean>;
  onUpdateDotStatus: (maDot: string, trangThai: TrangThaiDot) => void;
  onAddDonVi: (item: DONVI_ST) => Promise<boolean>;
  onUpsertChiTieu: (item: CHITIEU) => void;
  onUpsertKeHoach: (item: KEHOACH_TIEPNHAN) => void;
}

type CatalogTab = 'NGANH' | 'DOTTS' | 'DONVI_ST' | 'CHITIEU' | 'KEHOACH_TIEPNHAN';

const TAB_LABELS: Array<{ key: CatalogTab; title: string }> = [
  { key: 'CHITIEU', title: 'Chỉ tiêu' },
  { key: 'DOTTS', title: 'Đợt tuyển sinh' },
  { key: 'DONVI_ST', title: 'Đơn vị sơ tuyển' },
  { key: 'KEHOACH_TIEPNHAN', title: 'Kế hoạch tiếp nhận' },
  { key: 'NGANH', title: 'Ngành đào tạo' },
];

export function DanhMucModule({
  db,
  permissions,
  onAddNganh,
  onAddDotTS,
  onUpdateDotStatus,
  onAddDonVi,
  onUpsertChiTieu,
  onUpsertKeHoach,
}: DanhMucModuleProps) {
  const [activeTab, setActiveTab] = useState<CatalogTab>('CHITIEU');

  // Form states
  const [newMaNganh, setNewMaNganh] = useState('');
  const [newTenNganh, setNewTenNganh] = useState('');

  const [newMaDot, setNewMaDot] = useState('');
  const [newNam, setNewNam] = useState(2027);
  const [newDotStatus, setNewDotStatus] = useState<TrangThaiDot>('DangMo');

  const [newMaDV, setNewMaDV] = useState('');
  const [newTenDV, setNewTenDV] = useState('');
  const [newTinh, setNewTinh] = useState('');

  const [ctMaDot, setCtMaDot] = useState(db.DOTTS[0]?.MaDot ?? 'DOT2026');
  const [ctVung, setCtVung] = useState<VungTuyenSinh>('MienBac');
  const [ctGioiTinh, setCtGioiTinh] = useState<GioiTinh>('Nam');
  const [ctSoChiTieu, setCtSoChiTieu] = useState(3);

  const [khMaDot, setKhMaDot] = useState(db.DOTTS[0]?.MaDot ?? 'DOT2026');
  const [khMaDV, setKhMaDV] = useState(db.DONVI_ST[0]?.MaDV ?? 'DV_A');
  const [khSoHoSo, setKhSoHoSo] = useState(15);
  const [khHanGui, setKhHanGui] = useState('2026-05-20');

  const dvMap = new Map(db.DONVI_ST.map((d) => [d.MaDV, d.TenDV]));

  return (
    <div className="space-y-5">
      {/* Header & Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Danh mục</h2>
        </div>
        <div className="text-xs text-[#475569] font-mono tabular-nums">
          {db.DONVI_ST.length} đơn vị · {db.CHITIEU.length} nhóm chỉ tiêu
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Danh mục dữ liệu"
        className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl"
      >
        {TAB_LABELS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.title}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {activeTab === 'NGANH' && (
          <div>
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">Ngành đào tạo <span className="font-normal text-[#64748B]">— phân ngành sau nhập học</span></h3>
              </div>
              {!permissions.canManageCatalog && (
                <span className="text-xs text-[#475569]">Chế độ chỉ xem theo phân quyền</span>
              )}
            </div>

            {permissions.canManageCatalog && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await onAddNganh({ MaNganh: newMaNganh, TenNganh: newTenNganh })) {
                    setNewMaNganh('');
                    setNewTenNganh('');
                  }
                }}
                className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-end gap-3"
              >
                <div className="w-36">
                  <label htmlFor="nganh-ma" className="block text-xs font-medium text-[#334155] mb-1">
                    Mã ngành
                  </label>
                  <input
                    id="nganh-ma"
                    type="text"
                    required
                    value={newMaNganh}
                    onChange={(e) => setNewMaNganh(e.target.value)}
                    placeholder="VD: DTVT"
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <div className="flex-1 min-w-[220px]">
                  <label htmlFor="nganh-ten" className="block text-xs font-medium text-[#334155] mb-1">
                    Tên ngành đào tạo
                  </label>
                  <input
                    id="nganh-ten"
                    type="text"
                    required
                    value={newTenNganh}
                    onChange={(e) => setNewTenNganh(e.target.value)}
                    placeholder="Nhập tên ngành đào tạo..."
                    className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded focus:outline-none focus:border-[#0F766E]"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm ngành</span>
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                    <th className="py-2.5 px-5 w-36">Mã ngành</th>
                    <th className="py-2.5 px-5">Tên ngành đào tạo</th>
                    <th className="py-2.5 px-5 text-right w-40">Học viên đã phân</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {db.NGANH.map((n) => {
                    const count = db.HOSO.filter((h) => h.MaNganh === n.MaNganh).length;
                    return (
                      <tr key={n.MaNganh} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5 font-mono font-semibold text-[#0F766E]">
                          {n.MaNganh}
                        </td>
                        <td className="py-3 px-5 font-medium text-[#0F172A]">{n.TenNganh}</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-[#334155]">
                          {count}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'DOTTS' && (
          <div>
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-bold text-[#0F172A]">Đợt tuyển sinh</h3>
            </div>

            {permissions.canManageCatalog && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await onAddDotTS({ MaDot: newMaDot, Nam: newNam, TrangThai: newDotStatus })) {
                    setNewMaDot('');
                  }
                }}
                className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-end gap-3"
              >
                <div className="w-40">
                  <label htmlFor="dot-ma" className="block text-xs font-medium text-[#334155] mb-1">
                    Mã đợt
                  </label>
                  <input
                    id="dot-ma"
                    type="text"
                    required
                    value={newMaDot}
                    onChange={(e) => setNewMaDot(e.target.value)}
                    placeholder="VD: DOT2027"
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <div className="w-28">
                  <label htmlFor="dot-nam" className="block text-xs font-medium text-[#334155] mb-1">
                    Năm tuyển sinh
                  </label>
                  <input
                    id="dot-nam"
                    type="number"
                    min={2020}
                    max={2035}
                    required
                    value={newNam}
                    onChange={(e) => setNewNam(Number(e.target.value))}
                    className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <div className="w-48">
                  <label htmlFor="dot-tt" className="block text-xs font-medium text-[#334155] mb-1">
                    Trạng thái
                  </label>
                  <select
                    id="dot-tt"
                    value={newDotStatus}
                    onChange={(e) => setNewDotStatus(e.target.value as TrangThaiDot)}
                    className="w-full h-9 px-2.5 text-sm bg-white border border-[#CBD5E1] rounded"
                  >
                    <option value="DangMo">Đang mở tiếp nhận</option>
                    <option value="DangXetTuyen">Đang xét tuyển</option>
                    <option value="DaKetThuc">Đã kết thúc</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="h-9 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo đợt mới</span>
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                    <th className="py-2.5 px-5 w-40">Mã đợt</th>
                    <th className="py-2.5 px-5 text-right w-28">Năm</th>
                    <th className="py-2.5 px-5">Trạng thái</th>
                    {permissions.canManageCatalog && (
                      <th className="py-2.5 px-5 text-right w-56">Chuyển trạng thái</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {db.DOTTS.map((dot) => (
                    <tr key={dot.MaDot} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5 font-mono font-semibold text-[#0F766E]">
                        {dot.MaDot}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums">{dot.Nam}</td>
                      <td className="py-3 px-5 font-medium text-[#0F172A]">
                        {LABELS_TRANGTHAI_DOT[dot.TrangThai]}
                      </td>
                      {permissions.canManageCatalog && (
                        <td className="py-3 px-5 text-right">
                          <select
                            aria-label={`Trạng thái đợt ${dot.MaDot}`}
                            value={dot.TrangThai}
                            onChange={(e) =>
                              onUpdateDotStatus(dot.MaDot, e.target.value as TrangThaiDot)
                            }
                            className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                          >
                            <option value="DangMo">Đang mở tiếp nhận</option>
                            <option value="DangXetTuyen">Đang xét tuyển</option>
                            <option value="DaKetThuc">Đã kết thúc</option>
                          </select>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'DONVI_ST' && (
          <div>
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-bold text-[#0F172A]">Đơn vị sơ tuyển</h3>
            </div>

            {permissions.canManageCatalog && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await onAddDonVi({ MaDV: newMaDV, TenDV: newTenDV, Tinh: newTinh })) {
                    setNewMaDV('');
                    setNewTenDV('');
                    setNewTinh('');
                  }
                }}
                className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-end gap-3"
              >
                <div className="w-32">
                  <label htmlFor="dv-ma" className="block text-xs font-medium text-[#334155] mb-1">
                    Mã đơn vị
                  </label>
                  <input
                    id="dv-ma"
                    type="text"
                    required
                    value={newMaDV}
                    onChange={(e) => setNewMaDV(e.target.value)}
                    placeholder="VD: DV_D"
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <label htmlFor="dv-ten" className="block text-xs font-medium text-[#334155] mb-1">
                    Tên đơn vị sơ tuyển
                  </label>
                  <input
                    id="dv-ten"
                    type="text"
                    required
                    value={newTenDV}
                    onChange={(e) => setNewTenDV(e.target.value)}
                    placeholder="VD: Ban TSQS tỉnh D"
                    className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <div className="w-52">
                  <label htmlFor="dv-tinh" className="block text-xs font-medium text-[#334155] mb-1">
                    Tỉnh / Đơn vị trực thuộc
                  </label>
                  <input
                    id="dv-tinh"
                    type="text"
                    required
                    value={newTinh}
                    onChange={(e) => setNewTinh(e.target.value)}
                    placeholder="VD: Tỉnh D (Miền Bắc)"
                    className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm đơn vị</span>
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                    <th className="py-2.5 px-5 w-36">Mã đơn vị</th>
                    <th className="py-2.5 px-5">Tên đơn vị gửi hồ sơ</th>
                    <th className="py-2.5 px-5">Tỉnh / Khối đơn vị</th>
                    <th className="py-2.5 px-5 text-right w-40">Hồ sơ đã gửi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {db.DONVI_ST.map((dv) => {
                    const count = db.HOSO.filter((h) => h.MaDV === dv.MaDV).length;
                    return (
                      <tr key={dv.MaDV} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5 font-mono font-semibold text-[#0F766E]">
                          {dv.MaDV}
                        </td>
                        <td className="py-3 px-5 font-medium text-[#0F172A]">{dv.TenDV}</td>
                        <td className="py-3 px-5 text-[#475569]">{dv.Tinh}</td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums">{count}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'CHITIEU' && (
          <div>
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Chỉ tiêu chung của học viện (theo Vùng – Giới tính)
              </h3>
            </div>

            {permissions.canManageCatalog && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpsertChiTieu({
                    MaDot: ctMaDot,
                    Vung: ctVung,
                    GioiTinh: ctGioiTinh,
                    SoChiTieu: Number(ctSoChiTieu),
                  });
                }}
                className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-end gap-3"
              >
                <div className="w-32">
                  <label htmlFor="ct-dot" className="block text-xs font-medium text-[#334155] mb-1">
                    Đợt TS
                  </label>
                  <select
                    id="ct-dot"
                    value={ctMaDot}
                    onChange={(e) => setCtMaDot(e.target.value)}
                    className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    {db.DOTTS.map((d) => (
                      <option key={d.MaDot} value={d.MaDot}>
                        {d.MaDot}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-32">
                  <label htmlFor="ct-vung" className="block text-xs font-medium text-[#334155] mb-1">
                    Vùng
                  </label>
                  <select
                    id="ct-vung"
                    value={ctVung}
                    onChange={(e) => setCtVung(e.target.value as VungTuyenSinh)}
                    className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    <option value="MienBac">Miền Bắc</option>
                    <option value="MienNam">Miền Nam</option>
                  </select>
                </div>
                <div className="w-28">
                  <label htmlFor="ct-gt" className="block text-xs font-medium text-[#334155] mb-1">
                    Giới tính
                  </label>
                  <select
                    id="ct-gt"
                    value={ctGioiTinh}
                    onChange={(e) => setCtGioiTinh(e.target.value as GioiTinh)}
                    className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    <option value="Nam">Nam</option>
                    <option value="Nu">Nữ</option>
                  </select>
                </div>
                <div className="w-28">
                  <label htmlFor="ct-so" className="block text-xs font-medium text-[#334155] mb-1">
                    Số chỉ tiêu
                  </label>
                  <input
                    id="ct-so"
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={ctSoChiTieu}
                    onChange={(e) => setCtSoChiTieu(Number(e.target.value))}
                    className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded cursor-pointer"
                >
                  Lưu chỉ tiêu
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                    <th className="py-2.5 px-5 w-28">Đợt TS</th>
                    <th className="py-2.5 px-5 w-32">Vùng</th>
                    <th className="py-2.5 px-5 w-28">Giới tính</th>
                    <th className="py-2.5 px-5 text-right w-32">Số chỉ tiêu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {db.CHITIEU.map((ct) => (
                    <tr
                      key={`${ct.MaDot}-${ct.Vung}-${ct.GioiTinh}`}
                      className="hover:bg-[#F8FAFC]"
                    >
                      <td className="py-2.5 px-5 font-mono text-xs text-[#475569]">{ct.MaDot}</td>
                      <td className="py-2.5 px-5 text-[#334155]">{LABELS_VUNG[ct.Vung]}</td>
                      <td className="py-2.5 px-5 text-[#334155]">{LABELS_GIOITINH[ct.GioiTinh]}</td>
                      <td className="py-2.5 px-5 text-right font-mono font-semibold tabular-nums text-[#0F766E]">
                        {ct.SoChiTieu}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'KEHOACH_TIEPNHAN' && (
          <div>
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Kế hoạch tiếp nhận hồ sơ
              </h3>
            </div>

            {permissions.canManagePlan && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpsertKeHoach({
                    MaDot: khMaDot,
                    MaDV: khMaDV,
                    SoHoSoDuKien: Number(khSoHoSo),
                    HanGui: khHanGui,
                  });
                }}
                className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-end gap-3"
              >
                <div className="w-32">
                  <label htmlFor="kh-dot" className="block text-xs font-medium text-[#334155] mb-1">
                    Đợt TS
                  </label>
                  <select
                    id="kh-dot"
                    value={khMaDot}
                    onChange={(e) => setKhMaDot(e.target.value)}
                    className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    {db.DOTTS.map((d) => (
                      <option key={d.MaDot} value={d.MaDot}>
                        {d.MaDot}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-52">
                  <label htmlFor="kh-dv" className="block text-xs font-medium text-[#334155] mb-1">
                    Đơn vị sơ tuyển
                  </label>
                  <select
                    id="kh-dv"
                    value={khMaDV}
                    onChange={(e) => setKhMaDV(e.target.value)}
                    className="w-full h-9 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    {db.DONVI_ST.map((dv) => (
                      <option key={dv.MaDV} value={dv.MaDV}>
                        {dv.TenDV}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-36">
                  <label htmlFor="kh-so" className="block text-xs font-medium text-[#334155] mb-1">
                    Số hồ sơ dự kiến
                  </label>
                  <input
                    id="kh-so"
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={khSoHoSo}
                    onChange={(e) => setKhSoHoSo(Number(e.target.value))}
                    className="w-full h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <div className="w-40">
                  <label htmlFor="kh-han" className="block text-xs font-medium text-[#334155] mb-1">
                    Hạn gửi hồ sơ
                  </label>
                  <input
                    id="kh-han"
                    type="date"
                    required
                    value={khHanGui}
                    onChange={(e) => setKhHanGui(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm font-mono bg-white border border-[#CBD5E1] rounded"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded cursor-pointer"
                >
                  Cập nhật kế hoạch
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                    <th className="py-2.5 px-5 w-28">Đợt TS</th>
                    <th className="py-2.5 px-5">Đơn vị sơ tuyển</th>
                    <th className="py-2.5 px-5 text-right w-36">Dự kiến</th>
                    <th className="py-2.5 px-5 text-right w-36">Đã tiếp nhận</th>
                    <th className="py-2.5 px-5 text-right w-36">Hạn gửi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {db.KEHOACH_TIEPNHAN.map((kh) => {
                    const actual = db.HOSO.filter(
                      (h) => h.MaDot === kh.MaDot && h.MaDV === kh.MaDV
                    ).length;
                    return (
                      <tr key={`${kh.MaDot}-${kh.MaDV}`} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5 font-mono text-xs text-[#475569]">{kh.MaDot}</td>
                        <td className="py-3 px-5 font-medium text-[#0F172A]">
                          {dvMap.get(kh.MaDV) ?? kh.MaDV}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums">
                          {kh.SoHoSoDuKien}
                        </td>
                        <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums text-[#0F766E]">
                          {actual}
                        </td>
                        <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-[#475569]">
                          {kh.HanGui}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
