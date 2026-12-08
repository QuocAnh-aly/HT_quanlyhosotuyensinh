/*
 * Màn hình dạng "bảng + biểu mẫu": mô tả một lần ở đây, giao diện tự dựng.
 * Tên trường của biểu mẫu trùng tên tham số thủ tục; quyền được kiểm tra lại trong thủ tục.
 */
export type Role = 'LANH_DAO' | 'THU_KY' | 'XU_LY_DIEM' | 'TIEP_NHAN_NH' | 'QUAN_TRI';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'textarea' | 'select' | 'password';
  options?: string | string[]; // câu SELECT value,label hoặc danh sách cố định
  required?: boolean;
}

export interface Action {
  id: string;
  label: string;
  proc: string;
  roles: Role[];
  row?: boolean; // thao tác trên một dòng
  danger?: boolean;
  fields?: Field[];
  keys?: string[]; // "cột" hoặc "cột:tham_số", lấy từ dòng
  fixed?: Record<string, string>;
  when?: Record<string, string[]>; // chỉ hiện khi dòng có giá trị này
}

export interface Resource {
  title: string;
  note?: string;
  roles: Role[];
  columns: [string, string][];
  query?: string;
  procedure?: string; // thủ tục trả danh sách (nhận @TenDangNhap)
  logView?: string; // ghi NHATKY hành động VIEW mỗi lần mở (dữ liệu Mật)
  empty?: string; // câu hiện khi danh sách trống
  actions: Action[];
}

const f = (name: string, label: string, extra: Partial<Field> = {}): Field => ({ name, label, required: true, ...extra });
const select = (name: string, label: string, options: string | string[], extra: Partial<Field> = {}) =>
  f(name, label, { type: 'select', options, ...extra });
const optional = { required: false };

const HOSO = "SELECT h.MaHS AS value, h.MaHS + N' — ' + t.HoTen AS label FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS ORDER BY h.MaHS";
const ADMIN: Role[] = ['QUAN_TRI'];
const MON = 'SELECT MaMon AS value, TenMon AS label FROM MONTHI ORDER BY MaMon';
const CO_KHONG = "SELECT 1 AS value, N'Có' AS label UNION ALL SELECT 0, N'Không'";
const DOT_MO = "SELECT MaDot AS value, MaDot AS label FROM DOTTS WHERE TrangThai='MO'";
const PLAN: Role[] = ['QUAN_TRI', 'THU_KY'];
const ISR: Role[] = ['LANH_DAO', 'TIEP_NHAN_NH'];
const LEAD: Role[] = ['LANH_DAO'];
const CLERK: Role[] = ['THU_KY'];
const PROPOSE: Role[] = ['THU_KY', 'XU_LY_DIEM', 'LANH_DAO'];
const UNLOCKED = { TrangThai: ['DA_NHAN', 'HOP_LE', 'CHO_BO_SUNG'] };

const ruleFields = [
  f('TenQT', 'Tên dấu hiệu'),
  select('LoaiDauHieu', 'Nhóm', ['HINH_ANH', 'TIN_HIEU', 'DO_LUONG']),
  f('TrongSo', 'Trọng số (0–1)', { type: 'number' }),
  f('NguongCanhBao', 'Ngưỡng cảnh báo', { type: 'number', required: false }),
  select('HieuLuc', 'Hiệu lực (1 = đang áp dụng)', ['1', '0']),
];

export const RESOURCES: Record<string, Resource> = {
  nganh: {
    title: 'Ngành đào tạo',
    note: 'Dùng khi phân ngành sau nhập học. Xét tuyển không theo ngành.',
    roles: ADMIN,
    columns: [['MaNganh', 'Mã ngành'], ['TenNganh', 'Tên ngành'], ['SoHV', 'Học viên'], ['HieuLuc', 'Sử dụng']],
    query: `SELECT n.MaNganh, n.TenNganh, IIF(n.HieuLuc=1, N'Đang dùng', N'Ngừng') AS HieuLuc,
      (SELECT COUNT(*) FROM HOSO h WHERE h.MaNganh=n.MaNganh) AS SoHV FROM NGANH n ORDER BY n.MaNganh`,
    actions: [
      { id: 'sua', label: 'Sửa', proc: 'sp_SuaNganh', roles: ADMIN, row: true, keys: ['MaNganh'], fields: [f('TenNganh', 'Tên ngành')] },
      { id: 'ngung', label: 'Ngừng dùng', proc: 'sp_NgungNganh', roles: ADMIN, row: true, danger: true, keys: ['MaNganh'], fixed: { HieuLuc: '0' }, when: { HieuLuc: ['Đang dùng'] } },
      { id: 'dung', label: 'Dùng lại', proc: 'sp_NgungNganh', roles: ADMIN, row: true, keys: ['MaNganh'], fixed: { HieuLuc: '1' }, when: { HieuLuc: ['Ngừng'] } },
      { id: 'xoa', label: 'Xóa', proc: 'sp_XoaNganh', roles: ADMIN, row: true, danger: true, keys: ['MaNganh'] },
    ],
  },
  dot: {
    title: 'Đợt tuyển sinh',
    note: 'MO (tiếp nhận) → XET (khóa, xét tuyển) → KHOA (đã công bố).',
    roles: ADMIN,
    columns: [['MaDot', 'Mã đợt'], ['NamTS', 'Năm'], ['TrangThai', 'Trạng thái'], ['CacMoc', 'Mốc kế hoạch']],
    query: `SELECT d.MaDot, d.NamTS, d.TrangThai,
      (SELECT STRING_AGG(CONCAT(m.MaMoc, ' ', CONVERT(CHAR(10), m.NgayKeHoach, 23)), '; ') FROM KEHOACH_MOC m WHERE m.MaDot=d.MaDot) AS CacMoc
      FROM DOTTS d ORDER BY d.MaDot DESC`,
    actions: [
      { id: 'sua', label: 'Khóa để xét tuyển', proc: 'sp_CapNhatDotTS', roles: ADMIN, row: true, danger: true, keys: ['MaDot'], fixed: { TrangThai: 'XET' }, when: { TrangThai: ['MO'] } },
      { id: 'moc', label: 'Thêm/sửa mốc', proc: 'sp_LuuMoc', roles: ADMIN, row: true, keys: ['MaDot'], fields: [select('MaMoc', 'Mã mốc', ['HAN_NHAN', 'HAN_BO_SUNG', 'CONG_BO', 'NHAP_HOC']), f('TenMoc', 'Tên mốc'), f('NgayKeHoach', 'Ngày kế hoạch', { type: 'date' }), f('SoLuongKeHoach', 'Số lượng kế hoạch', { type: 'number', required: false }), f('BoPhanPhuTrach', 'Bộ phận phụ trách', optional)] },
      { id: 'xoamoc', label: 'Xóa mốc', proc: 'sp_XoaMoc', roles: ADMIN, row: true, danger: true, keys: ['MaDot'], fields: [select('MaMoc', 'Mã mốc', ['HAN_NHAN', 'HAN_BO_SUNG', 'CONG_BO', 'NHAP_HOC'])] },
      { id: 'xoa', label: 'Xóa', proc: 'sp_XoaDotTS', roles: ADMIN, row: true, danger: true, keys: ['MaDot'] },
    ],
  },
  donvi: {
    title: 'Đơn vị sơ tuyển',
    note: 'Chỉ xóa được đơn vị chưa có dữ liệu.',
    roles: ADMIN,
    columns: [['MaDV', 'Mã'], ['TenDV', 'Tên đơn vị'], ['DiaChi', 'Địa bàn'], ['DienThoai', 'Điện thoại']],
    query: 'SELECT MaDV, TenDV, DiaChi, DienThoai FROM DONVI_ST ORDER BY MaDV',
    actions: [
      { id: 'sua', label: 'Sửa', proc: 'sp_SuaDonVi', roles: ADMIN, row: true, keys: ['MaDV'], fields: [f('TenDV', 'Tên đơn vị'), f('DiaChi', 'Địa bàn'), f('DienThoai', 'Điện thoại', optional)] },
      { id: 'xoa', label: 'Xóa', proc: 'sp_XoaDonVi', roles: ADMIN, row: true, danger: true, keys: ['MaDV'] },
    ],
  },
  chitieu: {
    title: 'Chỉ tiêu',
    note: 'Chỉ tiêu chung của học viện theo Vùng – Giới tính.',
    roles: PLAN,
    columns: [['MaDot', 'Đợt'], ['MaVung', 'Vùng'], ['GioiTinh', 'Giới'], ['SoLuong', 'Chỉ tiêu']],
    query: 'SELECT MaDot, MaVung, GioiTinh, SoLuong FROM CHITIEU ORDER BY MaDot DESC, MaVung, GioiTinh',
    actions: [
      { id: 'sua', label: 'Sửa', proc: 'sp_LuuChiTieu', roles: PLAN, row: true, keys: ['MaDot', 'MaVung', 'GioiTinh'], fields: [f('SoLuong', 'Số chỉ tiêu', { type: 'number' })] },
      { id: 'xoa', label: 'Xóa', proc: 'sp_XoaChiTieu', roles: PLAN, row: true, danger: true, keys: ['MaDot', 'MaVung', 'GioiTinh'] },
    ],
  },
  kehoach: {
    title: 'Kế hoạch tiếp nhận',
    roles: PLAN,
    columns: [['MaDot', 'Đợt'], ['MaDV', 'Đơn vị'], ['SoHoSoDuKien', 'Hồ sơ dự kiến'], ['HanGui', 'Hạn gửi']],
    query: 'SELECT MaDot, MaDV, SoHoSoDuKien, CONVERT(CHAR(10),HanGui,23) AS HanGui FROM KEHOACH_TIEPNHAN ORDER BY MaDot DESC, MaDV',
    actions: [
      { id: 'sua', label: 'Sửa', proc: 'sp_LuuKeHoach', roles: PLAN, row: true, keys: ['MaDot', 'MaDV'], fields: [f('SoHoSoDuKien', 'Số hồ sơ dự kiến', { type: 'number' }), f('HanGui', 'Hạn gửi', { type: 'date' })] },
      { id: 'xoa', label: 'Xóa', proc: 'sp_XoaKeHoach', roles: PLAN, row: true, danger: true, keys: ['MaDot', 'MaDV'] },
    ],
  },
  hoso: {
    title: 'Sửa, hủy hồ sơ',
    note: 'Chỉ sửa hồ sơ chưa khóa. Điểm lấy từ tệp điểm, không sửa ở đây.',
    roles: CLERK,
    columns: [['MaHS', 'Mã HS'], ['HoTen', 'Họ tên'], ['NgaySinh', 'Ngày sinh'], ['SoCongVan', 'Công văn'], ['DiemXetTuyen', 'Điểm XT'], ['TrangThai', 'Trạng thái']],
    query: `SELECT h.MaHS, t.HoTen, CONVERT(CHAR(10),t.NgaySinh,23) AS NgaySinh, h.SoCongVan, v.DiemXetTuyen, h.TrangThai
      FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS LEFT JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1 ORDER BY h.MaHS DESC`,
    actions: [
      { id: 'sua', label: 'Sửa', proc: 'sp_SuaHoSo', roles: CLERK, row: true, keys: ['MaHS'], when: UNLOCKED, fields: [f('HoTen', 'Họ tên'), f('NgaySinh', 'Ngày sinh', { type: 'date' }), f('SoCongVan', 'Số công văn')] },
      { id: 'huy', label: 'Hủy', proc: 'sp_HuyHoSo', roles: CLERK, row: true, danger: true, keys: ['MaHS'], when: UNLOCKED, fields: [f('LyDo', 'Lý do hủy', { type: 'textarea' })] },
    ],
  },
  yeucau: {
    title: 'Yêu cầu thay đổi dữ liệu đã khóa',
    note: 'Người đề xuất khác người duyệt. Mã bản ghi: HOSO = mã HS; DOTTS = mã đợt; DIEMTHI = HS|MÔN|NĂM; DIEMCHUAN = ĐỢT|MB/MN|M/F.',
    roles: PROPOSE,
    columns: [['MaYC', 'Số'], ['TenBang', 'Bảng'], ['MaBanGhi', 'Bản ghi'], ['GiaTriCu', 'Giá trị cũ'], ['GiaTriMoi', 'Giá trị mới'], ['LyDo', 'Lý do'], ['DeXuat', 'Người đề xuất'], ['TrangThai', 'Trạng thái']],
    query: 'SELECT y.MaYC, y.TenBang, y.MaBanGhi, y.GiaTriCu, y.GiaTriMoi, y.LyDo, n.HoTen AS DeXuat, y.TrangThai FROM YEUCAU_THAYDOI y JOIN NGUOIDUNG n ON n.MaND=y.NguoiDeXuat ORDER BY y.MaYC DESC',
    actions: [
      { id: 'them', label: 'Lập yêu cầu', proc: 'sp_DeXuatThayDoi', roles: PROPOSE, fields: [select('TenBang', 'Bảng', ['HOSO', 'DIEMTHI', 'DIEMCHUAN', 'DOTTS']), f('MaBanGhi', 'Mã bản ghi'), f('GiaTriMoi', 'Giá trị mới'), f('LyDo', 'Lý do', { type: 'textarea' }), f('CanCu', 'Số quyết định / căn cứ', optional)] },
      { id: 'duyet', label: 'Duyệt', proc: 'sp_DuyetThayDoi', roles: LEAD, row: true, keys: ['MaYC'], fixed: { TrangThai: 'DA_DUYET' }, when: { TrangThai: ['CHO_DUYET'] } },
      { id: 'tuchoi', label: 'Từ chối', proc: 'sp_DuyetThayDoi', roles: LEAD, row: true, danger: true, keys: ['MaYC'], fixed: { TrangThai: 'TU_CHOI' }, when: { TrangThai: ['CHO_DUYET'] } },
    ],
  },
  diemthi: {
    title: 'Điểm thi',
    note: 'Nhập đủ 3 môn rồi bấm Tính điểm XT.',
    roles: ['XU_LY_DIEM'],
    columns: [['MaHS', 'Mã HS'], ['HoTen', 'Họ tên'], ['MaMon', 'Môn'], ['NamThi', 'Năm'], ['Diem', 'Điểm']],
    query: 'SELECT h.MaHS, t.HoTen, d.MaMon, d.NamThi, d.Diem FROM DIEMTHI d JOIN THISINH_CB t ON t.MaTS=d.MaTS JOIN HOSO h ON h.MaTS=d.MaTS ORDER BY h.MaHS, d.MaMon',
    actions: [
      { id: 'them', label: 'Nhập điểm', proc: 'sp_LuuDiemThi', roles: ['XU_LY_DIEM'], fields: [select('MaHS', 'Hồ sơ', HOSO), select('MaMon', 'Môn', 'SELECT MaMon AS value, TenMon AS label FROM MONTHI'), f('NamThi', 'Năm thi', { type: 'number' }), f('Diem', 'Điểm (0–10)', { type: 'number' })] },
      { id: 'tinh', label: 'Tính điểm XT', proc: 'sp_TinhDiemXetTuyen', roles: ['XU_LY_DIEM'], row: true, keys: ['MaHS', 'NamThi'] },
      { id: 'sua', label: 'Sửa', proc: 'sp_LuuDiemThi', roles: ['XU_LY_DIEM'], row: true, keys: ['MaHS', 'MaMon', 'NamThi'], fields: [f('Diem', 'Điểm (0–10)', { type: 'number' })] },
    ],
  },
  nguoidung: {
    title: 'Tài khoản cán bộ',
    note: 'Không xóa tài khoản vì nhật ký còn tham chiếu; dùng Khóa.',
    roles: ADMIN,
    columns: [['MaND', 'Mã'], ['TenDangNhap', 'Tên đăng nhập'], ['HoTen', 'Họ tên'], ['MaChungThu', 'Chứng thư số'], ['TrangThai', 'Trạng thái']],
    query: "SELECT 'ND' + FORMAT(MaND,'000') AS MaND, TenDangNhap, HoTen, MaChungThu, IIF(TrangThai=1,N'Hoạt động',N'Khóa') AS TrangThai FROM NGUOIDUNG ORDER BY MaND",
    actions: [
      { id: 'sua', label: 'Sửa', proc: 'sp_SuaNguoiDung', roles: ADMIN, row: true, keys: ['MaND'], fields: [f('HoTen', 'Họ tên'), f('MaChungThu', 'Chứng thư số', optional), f('MatKhauMoi', 'Mật khẩu mới (để trống nếu giữ nguyên)', { type: 'password', required: false })] },
      // Khóa / mở khóa dùng chức năng sẵn có ở màn hình 7.1
    ],
  },
  tinbao: {
    title: 'Tin báo',
    note: 'Nội dung lưu mã hóa. Mỗi lần mở danh sách được ghi nhật ký.',
    roles: ISR,
    columns: [['MaTin', 'Số'], ['TenNguon', 'Nguồn'], ['ThoiDiem', 'Thời điểm'], ['NoiDung', 'Nội dung'], ['MaHS', 'Hồ sơ'], ['MucDo', 'Mức'], ['TrangThai', 'Trạng thái']],
    procedure: 'sp_DanhSachTinBao',
    actions: [
      { id: 'them', label: 'Thêm tin báo', proc: 'sp_ThemTinBao', roles: ISR, fields: [select('MaNguon', 'Nguồn tin', 'SELECT MaNguon AS value, TenNguon AS label FROM NGUONTIN'), f('NoiDung', 'Nội dung', { type: 'textarea' }), select('MaHS', 'Hồ sơ liên quan', HOSO, optional), select('MucDo', 'Mức độ', ['1', '2', '3'])] },
      { id: 'xong', label: 'Đã xử lý', proc: 'sp_CapNhatTinBao', roles: ISR, row: true, keys: ['MaTin'], fixed: { TrangThai: 'DA_XU_LY' }, when: { TrangThai: ['MOI'] } },
    ],
  },
  quytac: {
    title: 'Quy tắc dấu hiệu nghi vấn',
    roles: ISR,
    columns: [['MaQT', 'Mã'], ['TenQT', 'Tên dấu hiệu'], ['LoaiDauHieu', 'Nhóm'], ['TrongSo', 'Trọng số'], ['NguongCanhBao', 'Ngưỡng'], ['HieuLuc', 'Hiệu lực']],
    query: 'SELECT MaQT, TenQT, LoaiDauHieu, TrongSo, NguongCanhBao, CAST(HieuLuc AS INT) AS HieuLuc FROM QUYTAC_DAUHIEU ORDER BY MaQT',
    actions: [
      { id: 'them', label: 'Thêm quy tắc', proc: 'sp_LuuQuyTac', roles: LEAD, fields: [f('MaQT', 'Mã quy tắc'), ...ruleFields] },
      { id: 'sua', label: 'Sửa', proc: 'sp_LuuQuyTac', roles: LEAD, row: true, keys: ['MaQT'], fields: ruleFields },
    ],
  },
  dauhieu: {
    title: 'Dấu hiệu nghi vấn',
    note: 'Bấm Chạy quy tắc để quét: I03 trùng số điện thoại (≥ 3 hồ sơ cùng đơn vị), I04 hồ sơ nêu trong tin báo, I05 điểm xét tuyển lệch điểm thi, I06 đơn vị trả lại ≥ 30% hồ sơ. Có thể ghi tay.',
    empty: 'Chưa có dấu hiệu. Thêm tin báo có gắn hồ sơ rồi bấm Chạy quy tắc, hoặc bấm Ghi dấu hiệu.',
    roles: ISR,
    logView: 'DAUHIEU_NGHIVAN',
    columns: [['MaDH', 'Số'], ['MaHS', 'Hồ sơ / đơn vị'], ['TenQT', 'Dấu hiệu'], ['GiaTriDo', 'Giá trị đo'], ['ThoiDiem', 'Phát hiện'], ['TrangThai', 'Trạng thái']],
    query: "SELECT d.MaDH, ISNULL(d.MaHS, N'Đơn vị ' + d.MaDV) AS MaHS, q.TenQT, d.GiaTriDo, CONVERT(CHAR(16),d.ThoiDiemPhatHien,120) AS ThoiDiem, d.TrangThai FROM DAUHIEU_NGHIVAN d LEFT JOIN QUYTAC_DAUHIEU q ON q.MaQT=d.MaQT ORDER BY d.MaDH DESC",
    actions: [
      { id: 'chay', label: 'Chạy quy tắc', proc: 'sp_ChayQuyTac', roles: ISR },
      { id: 'them', label: 'Ghi dấu hiệu', proc: 'sp_ThemDauHieu', roles: ISR, fields: [select('MaHS', 'Hồ sơ', HOSO), select('MaQT', 'Quy tắc', 'SELECT MaQT AS value, TenQT AS label FROM QUYTAC_DAUHIEU WHERE HieuLuc=1'), f('GiaTriDo', 'Giá trị đo', { type: 'number', required: false })] },
    ],
  },
  ruiro: {
    title: 'Điểm rủi ro hồ sơ',
    note: 'Từ 0,6 trở lên: đề nghị trinh sát. Điểm chỉ là căn cứ xác minh, không tự loại thí sinh.',
    empty: 'Chưa có hồ sơ nào có điểm rủi ro. Điểm được tính từ các dấu hiệu nghi vấn.',
    roles: ISR,
    logView: 'DIEMRUIRO',
    columns: [['MaHS', 'Hồ sơ'], ['HoTen', 'Họ tên'], ['DiemRuiRo', 'Điểm rủi ro'], ['DeXuat', 'Đề xuất'], ['XacMinh', 'Xác minh']],
    query: `SELECT h.MaHS, t.HoTen, h.DiemRuiRo, IIF(h.DiemRuiRo >= 0.6, N'Đề nghị trinh sát', N'Theo dõi') AS DeXuat,
      IIF(h.DangXacMinh=1, N'Đang xác minh', N'') AS XacMinh
      FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS WHERE h.DiemRuiRo > 0 ORDER BY h.DiemRuiRo DESC`,
    actions: [],
  },
  matkhau: {
    title: 'Tài khoản của tôi',
    roles: ['LANH_DAO', 'THU_KY', 'XU_LY_DIEM', 'TIEP_NHAN_NH', 'QUAN_TRI'],
    columns: [['TenDangNhap', 'Tên đăng nhập'], ['HoTen', 'Họ tên'], ['MaChungThu', 'Chứng thư số'], ['HieuLucDen', 'Hiệu lực đến']],
    procedure: 'sp_ThongTinTaiKhoan',
    actions: [
      {
        id: 'doi', label: 'Đổi mật khẩu', proc: 'sp_DoiMatKhau', roles: ['LANH_DAO', 'THU_KY', 'XU_LY_DIEM', 'TIEP_NHAN_NH', 'QUAN_TRI'],
        fields: [f('MatKhauCu', 'Mật khẩu hiện tại', { type: 'password' }), f('MatKhauMoi', 'Mật khẩu mới (từ 8 ký tự)', { type: 'password' }), f('NhapLai', 'Nhập lại mật khẩu mới', { type: 'password' })],
      },
    ],
  },
  tohop: {
    title: 'Tổ hợp và môn thi',
    note: 'Chỉ tổ hợp “Dùng xét tuyển: Có” mới chọn được khi tiếp nhận hồ sơ. Không đổi được môn của tổ hợp đã có hồ sơ. Thêm môn mới trước rồi mới tạo tổ hợp dùng môn đó.',
    roles: ADMIN,
    columns: [['MaToHop', 'Mã'], ['TenToHop', 'Tên tổ hợp'], ['Mon1', 'Môn 1'], ['Mon2', 'Môn 2'], ['Mon3', 'Môn 3'], ['DungXT', 'Dùng xét tuyển'], ['SoHoSo', 'Số hồ sơ']],
    query: `SELECT t.MaToHop, t.TenToHop, MAX(IIF(m.r=1, m.MaMon, NULL)) AS Mon1, MAX(IIF(m.r=2, m.MaMon, NULL)) AS Mon2, MAX(IIF(m.r=3, m.MaMon, NULL)) AS Mon3,
        IIF(t.DungXetTuyen = 1, N'Có', N'Không') AS DungXT, CAST(t.DungXetTuyen AS INT) AS DungXetTuyen,
        (SELECT COUNT(*) FROM HOSO h WHERE h.MaToHop = t.MaToHop) AS SoHoSo
      FROM TOHOP t LEFT JOIN (SELECT MaToHop, MaMon, ROW_NUMBER() OVER (PARTITION BY MaToHop ORDER BY IIF(MaMon='TOAN',0,1), MaMon) AS r FROM TOHOP_MON) m ON m.MaToHop=t.MaToHop
      GROUP BY t.MaToHop, t.TenToHop, t.DungXetTuyen ORDER BY t.MaToHop`,
    actions: [
      { id: 'them', label: 'Thêm tổ hợp', proc: 'sp_LuuToHop', roles: ADMIN, fields: [f('MaToHop', 'Mã tổ hợp (3 ký tự, ví dụ A02)'), f('TenToHop', 'Tên tổ hợp'), select('Mon1', 'Môn 1', MON), select('Mon2', 'Môn 2', MON), select('Mon3', 'Môn 3', MON), select('DungXetTuyen', 'Dùng xét tuyển', CO_KHONG)] },
      { id: 'mon', label: 'Thêm/sửa môn thi', proc: 'sp_LuuMonThi', roles: ADMIN, fields: [f('MaMon', 'Mã môn (viết hoa, ví dụ SINH)'), f('TenMon', 'Tên môn')] },
      { id: 'sua', label: 'Sửa', proc: 'sp_LuuToHop', roles: ADMIN, row: true, keys: ['MaToHop'], fields: [f('TenToHop', 'Tên tổ hợp'), select('Mon1', 'Môn 1', MON), select('Mon2', 'Môn 2', MON), select('Mon3', 'Môn 3', MON), select('DungXetTuyen', 'Dùng xét tuyển', CO_KHONG)] },
    ],
  },
  uutien: {
    title: 'Điểm ưu tiên và tham số xét tuyển',
    note: 'ĐXT = T + UT nếu T < ngưỡng; ngược lại T + ((30 − T) / 7,5) × UT (mục 2.3 a).',
    roles: ADMIN,
    columns: [['Loai', 'Loại'], ['Ma', 'Mã'], ['Ten', 'Tên'], ['GiaTri', 'Giá trị']],
    query: `SELECT 'DT' AS Loai, MaDT AS Ma, TenDT AS Ten, DiemUT AS GiaTri FROM DOITUONG_UT
      UNION ALL SELECT 'KV', MaKV, TenKV, DiemUT FROM KHUVUC_UT
      UNION ALL SELECT 'TS', MaThamSo, MoTa, GiaTri FROM THAMSO_XT WHERE MaThamSo='NGUONG_UT' ORDER BY Loai, Ma`,
    actions: [
      { id: 'them', label: 'Thêm', proc: 'sp_LuuUuTien', roles: ADMIN, fields: [select('Loai', 'Loại (DT đối tượng, KV khu vực)', ['DT', 'KV']), f('Ma', 'Mã'), f('Ten', 'Tên'), f('GiaTri', 'Điểm ưu tiên', { type: 'number' })] },
      { id: 'sua', label: 'Sửa', proc: 'sp_LuuUuTien', roles: ADMIN, row: true, keys: ['Loai', 'Ma'], fields: [f('Ten', 'Tên'), f('GiaTri', 'Giá trị', { type: 'number' })] },
    ],
  },
  tinh: {
    title: 'Tỉnh và vùng tuyển sinh',
    roles: ADMIN,
    columns: [['MaTinh', 'Mã tỉnh'], ['TenTinh', 'Tên tỉnh'], ['MaVung', 'Vùng'], ['TenVung', 'Tên vùng']],
    query: 'SELECT p.MaTinh, p.TenTinh, p.MaVung, v.TenVung FROM TINH p JOIN VUNG v ON v.MaVung=p.MaVung ORDER BY p.MaTinh',
    actions: [
      { id: 'them', label: 'Thêm tỉnh', proc: 'sp_LuuTinh', roles: ADMIN, fields: [f('MaTinh', 'Mã tỉnh (2 ký tự)'), f('TenTinh', 'Tên tỉnh'), select('MaVung', 'Vùng', 'SELECT MaVung AS value, TenVung AS label FROM VUNG')] },
      { id: 'sua', label: 'Sửa', proc: 'sp_LuuTinh', roles: ADMIN, row: true, keys: ['MaTinh'], fields: [f('TenTinh', 'Tên tỉnh'), select('MaVung', 'Vùng', 'SELECT MaVung AS value, TenVung AS label FROM VUNG')] },
    ],
  },
  doichieu: {
    title: 'Đối chiếu nguyện vọng, tính điểm xét tuyển',
    note: 'Kết quả từng dòng của các lần nạp tệp.',
    roles: ['XU_LY_DIEM'],
    columns: [['Loai', 'Danh sách'], ['MaLan', 'Lần nạp'], ['Dong', 'Dòng'], ['MaDot', 'Đợt'], ['MaHS', 'Hồ sơ'], ['NoiDung', 'Nội dung'], ['KetQua', 'Kết quả']],
    query: `SELECT * FROM (
      SELECT N'Nguyện vọng' AS Loai, x.MaLan, x.Dong, x.MaDot, ISNULL(x.MaHS, N'') AS MaHS,
        CONCAT(N'NV', x.ThuTu, N' – ', x.MaToHop) AS NoiDung, ISNULL(x.KetQua, N'Chưa đối chiếu') AS KetQua FROM TAM_NGUYENVONG x
      UNION ALL
      SELECT N'Điểm thi', x.MaLan, x.Dong, N'', ISNULL(h.MaHS, N''), CONCAT(x.MaMon, N' ', x.NamThi, N' = ', x.Diem), ISNULL(x.KetQua, N'Chưa đối chiếu')
      FROM TAM_DIEMTHI x LEFT JOIN THISINH_BM b ON b.SoCCCD_Bam=x.SoCCCD_Bam
      OUTER APPLY (SELECT TOP 1 MaHS FROM HOSO WHERE MaTS=b.MaTS ORDER BY NgayNhan DESC) h
      UNION ALL
      SELECT N'Sơ tuyển đạt – không đặt NV', NULL, NULL, h.MaDot, h.MaHS, t.HoTen, N'Không có nguyện vọng trong tệp'
      FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS
      WHERE h.TrangThai='HOP_LE' AND EXISTS (SELECT 1 FROM TAM_NGUYENVONG y WHERE y.MaDot=h.MaDot AND y.KetQua IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM TAM_NGUYENVONG y WHERE y.MaHS=h.MaHS)) r
      ORDER BY Loai, MaLan DESC, Dong`,
    actions: [
      { id: 'doichieu', label: 'Chạy đối chiếu', proc: 'sp_DoiChieu', roles: ['XU_LY_DIEM'], fields: [select('MaDot', 'Đợt', DOT_MO)] },
      { id: 'tinh', label: 'Tính điểm theo lô', proc: 'sp_TinhDiemLo', roles: ['XU_LY_DIEM'], fields: [select('MaDot', 'Đợt', DOT_MO)] },
    ],
  },
  congbo: {
    title: 'Công bố kết quả xét tuyển',
    note: 'Ban Thư ký đề nghị, lãnh đạo HĐTS duyệt ở mục Yêu cầu thay đổi.',
    roles: ['THU_KY', 'LANH_DAO'],
    columns: [['MaDot', 'Đợt'], ['MaHS', 'Mã HS'], ['HoTen', 'Họ tên'], ['Nhom', 'Vùng – Giới'], ['DiemXetTuyen', 'Điểm XT'], ['KetQua', 'Kết quả dự kiến'], ['GhiChu', 'Ghi chú'], ['XacMinh', 'Xác minh']],
    query: `SELECT h.MaDot, h.MaHS, t.HoTen, CONCAT(p.MaVung, N' – ', IIF(t.GioiTinh='M', N'Nam', N'Nữ')) AS Nhom, v.DiemXetTuyen,
      ISNULL(v.KetQua, N'Chưa xét') AS KetQua, ISNULL(v.GhiChuXet, N'') AS GhiChu, IIF(h.DangXacMinh=1, N'Đang xác minh', N'') AS XacMinh
      FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS JOIN TINH p ON p.MaTinh=t.MaTinh LEFT JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1
      WHERE h.TrangThai='DU_DK_XET' ORDER BY h.MaDot, p.MaVung, t.GioiTinh, v.DiemXetTuyen DESC`,
    actions: [
      { id: 'denghi', label: 'Đề nghị công bố', proc: 'sp_DeNghiCongBo', roles: CLERK, fields: [select('MaDot', 'Đợt (đang XET)', "SELECT MaDot AS value, MaDot AS label FROM DOTTS WHERE TrangThai='XET'"), f('CanCu', 'Số QĐ phê duyệt của Ban TSQS BQP')] },
    ],
  },
  bosung: {
    title: 'Xét tuyển bổ sung',
    note: 'Còn trống = chỉ tiêu − số đã trúng tuyển/nhập học của nhóm Vùng – Giới.',
    roles: ['THU_KY', 'LANH_DAO'],
    columns: [['MaHS', 'Mã HS'], ['HoTen', 'Họ tên'], ['MaVung', 'Vùng'], ['GioiTinh', 'Giới'], ['DiemXetTuyen', 'Điểm XT'], ['ConTrong', 'Còn trống'], ['DangDeNghi', 'Đang đề nghị'], ['XepHang', 'Xếp hạng dự bị'], ['DeXuat', 'Đề xuất']],
    query: `SELECT MaHS, HoTen, MaVung, GioiTinh, DiemXetTuyen, ConTrong, DangDeNghi, XepHang,
      IIF(XepHang <= ConTrong, N'Đề xuất gọi', N'') AS DeXuat FROM vw_BOSUNG_NHOM ORDER BY MaVung, GioiTinh, XepHang`,
    actions: [{ id: 'denghi', label: 'Đề nghị gọi', proc: 'sp_DeNghiBoSung', roles: CLERK, row: true, keys: ['MaHS'], when: { DeXuat: ['Đề xuất gọi'] } }],
  },
  phannganh: {
    title: 'Phân ngành học viên',
    note: 'Sau khi nhập học mới phân ngành. Đã bàn giao thì không đổi ngành.',
    roles: ['TIEP_NHAN_NH', 'LANH_DAO'],
    columns: [['MaHS', 'Mã HS'], ['HoTen', 'Họ tên'], ['DiemXetTuyen', 'Điểm XT'], ['Nganh', 'Ngành'], ['BanGiao', 'Bàn giao']],
    query: `SELECT h.MaHS, t.HoTen, v.DiemXetTuyen, ISNULL(n.TenNganh, N'Chưa phân') AS Nganh,
      IIF(EXISTS (SELECT 1 FROM BANGIAO_CT c WHERE c.MaHS=h.MaHS), N'Đã bàn giao', N'') AS BanGiao
      FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS LEFT JOIN NGANH n ON n.MaNganh=h.MaNganh
      LEFT JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1
      WHERE h.TrangThai='DA_NHAP_HOC' ORDER BY IIF(h.MaNganh IS NULL, 0, 1), v.DiemXetTuyen DESC`,
    actions: [
      { id: 'phan', label: 'Phân ngành', proc: 'sp_PhanNganh', roles: ['TIEP_NHAN_NH', 'LANH_DAO'], row: true, keys: ['MaHS'], when: { BanGiao: [''] }, fields: [select('MaNganh', 'Ngành', 'SELECT MaNganh AS value, TenNganh AS label FROM NGANH WHERE HieuLuc=1 ORDER BY MaNganh')] },
    ],
  },
  bangiao: {
    title: 'Bàn giao hồ sơ học viên',
    note: 'Chỉ bàn giao học viên đã phân ngành (mục Phân ngành).',
    roles: ['TIEP_NHAN_NH', 'LANH_DAO'],
    columns: [['MaBG', 'Số BB'], ['DonViNhan', 'Đơn vị nhận'], ['MaNganh', 'Ngành'], ['NgayBG', 'Ngày'], ['NguoiLap', 'Người lập'], ['SoHV', 'Số HV'], ['DanhSach', 'Danh sách']],
    query: `SELECT b.MaBG, b.DonViNhan, ISNULL(b.MaNganh, N'Tất cả') AS MaNganh, CONVERT(CHAR(10), b.NgayBG, 23) AS NgayBG, n.HoTen AS NguoiLap,
      COUNT(c.MaHS) AS SoHV, STRING_AGG(CONCAT(c.MaHS, N' ', t.HoTen), N'; ') AS DanhSach
      FROM BANGIAO_HV b JOIN NGUOIDUNG n ON n.MaND=b.NguoiLap JOIN BANGIAO_CT c ON c.MaBG=b.MaBG
      JOIN HOSO h ON h.MaHS=c.MaHS JOIN THISINH_CB t ON t.MaTS=h.MaTS
      GROUP BY b.MaBG, b.DonViNhan, b.MaNganh, b.NgayBG, n.HoTen ORDER BY b.MaBG DESC`,
    actions: [
      { id: 'lap', label: 'Lập biên bản', proc: 'sp_LapBanGiao', roles: ['TIEP_NHAN_NH'], fields: [f('DonViNhan', 'Đơn vị nhận (khoa, tiểu đoàn)'), select('MaNganh', 'Ngành (để trống: tất cả)', 'SELECT MaNganh AS value, TenNganh AS label FROM NGANH', optional)] },
    ],
  },
  xuat: {
    title: 'Xuất dữ liệu có định danh',
    note: 'Nút Xuất dữ liệu JSON (thanh bên) phải nêu lý do và được ghi nhật ký. Trên 500 bản ghi cần lãnh đạo HĐTS duyệt trước; duyệt có hiệu lực 24 giờ.',
    roles: ['QUAN_TRI', 'TIEP_NHAN_NH'],
    columns: [['MaYC', 'Số'], ['NguoiXuat', 'Người xuất'], ['SoBanGhi', 'Số bản ghi'], ['LyDo', 'Lý do'], ['TrangThai', 'Trạng thái'], ['NgayDuyet', 'Ngày duyệt']],
    query: "SELECT MaYC, MaBanGhi AS NguoiXuat, GiaTriMoi AS SoBanGhi, LyDo, TrangThai, CONVERT(CHAR(16), NgayDuyet, 120) AS NgayDuyet FROM YEUCAU_THAYDOI WHERE TenBang='XUAT' ORDER BY MaYC DESC",
    actions: [{ id: 'xin', label: 'Xin duyệt xuất', proc: 'sp_DeNghiXuat', roles: ['QUAN_TRI', 'TIEP_NHAN_NH'], fields: [f('SoBanGhi', 'Số bản ghi', { type: 'number' }), f('LyDo', 'Lý do', { type: 'textarea' })] }],
  },
  canhbao: {
    title: 'Cảnh báo an ninh',
    note: 'Tổng hợp từ nhật ký: chuỗi băm không khớp, sửa dữ liệu sau khóa, xuất trên 500 bản ghi, đăng nhập ngoài giờ (trước 7h, sau 18h, thứ Bảy, Chủ nhật), tài khoản bị khóa do sai mật khẩu 5 lần.',
    empty: 'Không có cảnh báo nào. Hệ thống đang an toàn.',
    roles: ['LANH_DAO', 'QUAN_TRI'],
    columns: [['Muc', 'Mức'], ['Loai', 'Cảnh báo'], ['ThoiDiem', 'Thời điểm'], ['NguoiDung', 'Người dùng'], ['ChiTiet', 'Chi tiết']],
    procedure: 'sp_DanhSachCanhBao',
    actions: [],
  },
  saoluu: {
    title: 'Sao lưu cơ sở dữ liệu',
    note: 'Tệp .bak nằm trong thư mục sao lưu mặc định của SQL Server. Cần sao lưu riêng chứng thư Cert_TSQS; phục hồi thực hiện bằng SSMS.',
    roles: ADMIN,
    columns: [['ThoiDiem', 'Thời điểm'], ['Tep', 'Tệp'], ['DungLuongMB', 'Dung lượng (MB)']],
    procedure: 'sp_DanhSachSaoLuu',
    actions: [{ id: 'saoluu', label: 'Sao lưu ngay', proc: 'sp_SaoLuu', roles: ADMIN }],
  },
  nhiemvu: {
    title: 'Nhiệm vụ trinh sát, xác minh',
    note: 'Giao nhiệm vụ trên hồ sơ sẽ chặn công bố trúng tuyển và nhập học của hồ sơ đó cho đến khi loại trừ.',
    roles: ['LANH_DAO', 'TIEP_NHAN_NH', 'QUAN_TRI'],
    columns: [['MaNVTS', 'Số'], ['LoaiNV', 'Loại'], ['MucTieu', 'Mục tiêu'], ['NoiDungYeuCau', 'Yêu cầu'], ['ThucHien', 'Người thực hiện'], ['Han', 'Hạn'], ['TrangThai', 'Trạng thái']],
    query: 'SELECT v.MaNVTS, v.LoaiNV, ISNULL(v.MaHS, v.MucTieuKyThuat) AS MucTieu, v.NoiDungYeuCau, n.HoTen AS ThucHien, CONVERT(CHAR(10),v.HanHoanThanh,23) AS Han, v.TrangThai FROM NHIEMVU_TS v JOIN NGUOIDUNG n ON n.MaND=v.NguoiThucHien ORDER BY v.MaNVTS DESC',
    actions: [
      {
        id: 'them', label: 'Giao nhiệm vụ', proc: 'sp_GiaoNhiemVu', roles: LEAD,
        fields: [
          select('LoaiNV', 'Loại', ['HO_SO', 'KY_THUAT']),
          select('MaHS', 'Hồ sơ', HOSO, optional),
          f('MucTieuKyThuat', 'Mục tiêu kỹ thuật', optional),
          select('MaDH', 'Từ dấu hiệu', "SELECT MaDH AS value, CONCAT(MaDH, N' — ', MaHS) AS label FROM DAUHIEU_NGHIVAN WHERE TrangThai='MOI'", optional),
          f('NoiDungYeuCau', 'Việc cần làm', { type: 'textarea' }),
          select('NguoiThucHien', 'Người thực hiện', "SELECT n.TenDangNhap AS value, n.HoTen AS label FROM NGUOIDUNG n JOIN NHOMND g ON g.MaNhom=n.MaNhom WHERE g.MaNhomApp IN ('TIEP_NHAN_NH','QUAN_TRI') AND n.TrangThai=1"),
          f('HanHoanThanh', 'Hạn hoàn thành', { type: 'date' }),
        ],
      },
      { id: 'ketqua', label: 'Ghi kết quả', proc: 'sp_GhiKetQuaTS', roles: ['TIEP_NHAN_NH', 'QUAN_TRI'], row: true, keys: ['MaNVTS'], when: { TrangThai: ['GIAO', 'DANG_LAM'] }, fields: [f('PhuongPhap', 'Phương pháp xác minh'), select('KetLuan', 'Kết luận', ['XAC_NHAN', 'LOAI_TRU', 'CHUA_RO']), f('ChiTiet', 'Chi tiết (lưu mã hóa)', { type: 'textarea', required: false })] },
    ],
  },
  bantin: {
    title: 'Bản tin tình báo tuyển sinh',
    roles: ISR,
    logView: 'BANTIN_TB',
    columns: [['MaBT', 'Số'], ['MaDot', 'Đợt'], ['KyBaoCao', 'Kỳ'], ['NgayLap', 'Ngày lập'], ['NoiDungTomTat', 'Tóm tắt'], ['DoMat', 'Độ mật'], ['Duyet', 'Người duyệt']],
    query: 'SELECT b.MaBT, b.MaDot, b.KyBaoCao, CONVERT(CHAR(10),b.NgayLap,23) AS NgayLap, b.NoiDungTomTat, b.DoMat, n.HoTen AS Duyet FROM BANTIN_TB b LEFT JOIN NGUOIDUNG n ON n.MaND=b.NguoiDuyet ORDER BY b.MaBT DESC',
    actions: [
      { id: 'sinh', label: 'Sinh bản tin tự động', proc: 'sp_SinhBanTin', roles: ISR, fields: [select('MaDot', 'Đợt', 'SELECT MaDot AS value, MaDot AS label FROM DOTTS ORDER BY MaDot DESC'), f('KyBaoCao', 'Kỳ báo cáo')] },
      { id: 'them', label: 'Lập bản tin', proc: 'sp_LapBanTin', roles: ISR, fields: [select('MaDot', 'Đợt', 'SELECT MaDot AS value, MaDot AS label FROM DOTTS ORDER BY MaDot DESC'), f('KyBaoCao', 'Kỳ báo cáo'), f('NoiDungTomTat', 'Tóm tắt', { type: 'textarea' }), select('DoMat', 'Độ mật', ['NOI_BO', 'MAT'])] },
      { id: 'duyet', label: 'Duyệt', proc: 'sp_DuyetBanTin', roles: LEAD, row: true, keys: ['MaBT'], when: { Duyet: [''] } },
    ],
  },
};
