import type {
  CHITIEU,
  DIEMCHUAN,
  DONVI_ST,
  DOTTS,
  DatabaseState,
  GioiTinh,
  HOSO,
  KEHOACH_TIEPNHAN,
  NGANH,
  NGUOIDUNG,
  NHAPHOC,
  NHATKY,
  THEODOI_HS,
  THISINH_BM,
  THISINH_CB,
  ToHopXetTuyen,
  TrangThaiHoSo,
  VungTuyenSinh,
} from '../types/schema';
import {
  computeAuditHash,
  encryptSensitiveField,
  maskCCCD,
  sha256Hex,
} from '../utils/crypto';

export const DEMO_PASSWORDS: Record<string, string> = {
  lanhdao_hdts: 'Mta@2026',
  thuky_tiepnhan: 'Mta@2026',
  xulydiem_01: 'Mta@2026',
  nhaphoc_thamtra: 'Mta@2026',
  quantri_ht: 'Mta@2026',
};

interface SeedCandidateSpec {
  id: number;
  hoTen: string;
  ngaySinh: string;
  gioiTinh: GioiTinh;
  vung: VungTuyenSinh;
  maDV: string;
  soCongVan: string;
  /** Ngành được phân sau khi nhập học */
  maNganh?: string;
  toHop: ToHopXetTuyen;
  diem: number;
  trangThai: TrangThaiHoSo;
  ngayNhan: string;
  cccd: string;
  diaChi: string;
  sucKhoe: string;
  lyLich: string;
  ghiChu: string;
  giayToThieu?: string[];
}

const CANDIDATE_SPECS: SeedCandidateSpec[] = [
  {
    id: 1,
    hoTen: 'Nguyễn Minh Quân',
    ngaySinh: '2008-03-14',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '45/CV-TSQSA',
    maNganh: 'CNTT',
    toHop: 'A00',
    diem: 28.45,
    trangThai: 'DA_NHAP_HOC',
    ngayNhan: '2026-04-08',
    cccd: '001208014521',
    diaChi: 'Số 18 Hoàng Quốc Việt, Cầu Giấy, Hà Nội',
    sucKhoe: 'Loại 1 — Thị lực 10/10, chiều cao 1m74, nặng 65kg',
    lyLich: 'Chính trị rõ ràng, Đoàn viên ưu tú, gia đình chấp hành tốt chủ trương',
    ghiChu: 'Hoàn thành phúc tra sức khỏe và thẩm tra lý lịch, đã nhập học chính thức',
  },
  {
    id: 2,
    hoTen: 'Trần Hoàng Đức',
    ngaySinh: '2008-07-22',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '45/CV-TSQSA',
    toHop: 'A01',
    diem: 27.85,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-09',
    cccd: '001208027842',
    diaChi: 'Phường Trần Phú, TP. Hải Dương, tỉnh A',
    sucKhoe: 'Loại 1 — Thị lực 10/10, thể lực tốt',
    lyLich: 'Đủ tiêu chuẩn chính trị theo Thông tư Bộ Quốc phòng',
    ghiChu: 'Hồ sơ đủ điều kiện đưa vào vòng mô phỏng điểm chuẩn',
  },
  {
    id: 3,
    hoTen: 'Lê Thị Phương Thảo',
    ngaySinh: '2008-01-19',
    gioiTinh: 'Nu',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '46/CV-TSQSA',
    toHop: 'A01',
    diem: 28.9,
    trangThai: 'CHO_PHUC_TRA',
    ngayNhan: '2026-04-10',
    cccd: '001308019314',
    diaChi: 'Tổ 4, phường Quang Trung, tỉnh A',
    sucKhoe: 'Loại 1 — Chiều cao 1m62, đạt chuẩn nữ quân nhân',
    lyLich: 'Bản thân và gia đình chấp hành nghiêm pháp luật, đạt giải Nhì Tin học tỉnh',
    ghiChu: 'Đã đến làm thủ tục, đang chờ kết luận phúc tra sức khỏe và lý lịch',
  },
  {
    id: 4,
    hoTen: 'Phạm Quốc Bảo',
    ngaySinh: '2007-11-05',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '31/CV-TSQSB',
    toHop: 'A00',
    diem: 26.8,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-11',
    cccd: '079207031905',
    diaChi: 'Đường Lê Lợi, phường 3, tỉnh B',
    sucKhoe: 'Loại 1 — Đạt tiêu chuẩn sĩ quan kỹ thuật',
    lyLich: 'Lý lịch gia đình 3 đời rõ ràng, xác nhận địa phương đầy đủ',
    ghiChu: 'Đã chốt danh sách đủ điều kiện xét tuyển',
  },
  {
    id: 5,
    hoTen: 'Vũ Đình Khải',
    ngaySinh: '2006-05-17',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_C',
    soCongVan: '19/CV-TDC',
    toHop: 'A00',
    diem: 27.15,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-12',
    cccd: '034206041289',
    diaChi: 'Đại đội 2, Tiểu đoàn 1, Trung đoàn C',
    sucKhoe: 'Loại 1 — Quân nhân tại ngũ, rèn luyện thể lực giỏi',
    lyLich: 'Chiến sĩ thi đua cấp Trung đoàn, Đảng viên dự bị',
    ghiChu: 'Quân nhân tại ngũ đủ điều kiện đưa vào vòng xét điểm chuẩn',
  },
  {
    id: 6,
    hoTen: 'Đỗ Ngọc Anh',
    ngaySinh: '2008-09-02',
    gioiTinh: 'Nu',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '31/CV-TSQSB',
    toHop: 'A01',
    diem: 27.4,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-13',
    cccd: '079308052611',
    diaChi: 'Khu phố 6, phường Tân Phong, tỉnh B',
    sucKhoe: 'Loại 2 — Cận thị nhẹ 1.25 đi-ốp (trong giới hạn kỹ thuật)',
    lyLich: 'Xác minh lý lịch hoàn tất tại Ban TSQS tỉnh B',
    ghiChu: 'Hồ sơ đủ điều kiện xét tuyển khu vực Miền Nam',
  },
  {
    id: 7,
    hoTen: 'Bùi Xuân Trường',
    ngaySinh: '2008-04-28',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '48/CV-TSQSA',
    toHop: 'A00',
    diem: 27.15,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-14',
    cccd: '001208064772',
    diaChi: 'Xã Yên Mỹ, huyện Thanh Trì, tỉnh A',
    sucKhoe: 'Loại 1 — Không bệnh lý nền',
    lyLich: 'Đạt tiêu chuẩn chính trị sơ tuyển',
    ghiChu: 'Đủ điều kiện xét tuyển (bằng điểm 27.15 tại ngưỡng dự kiến)',
  },
  {
    id: 8,
    hoTen: 'Hoàng Gia Huy',
    ngaySinh: '2008-08-12',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '33/CV-TSQSB',
    toHop: 'A01',
    diem: 24.75,
    trangThai: 'CHO_BO_SUNG',
    ngayNhan: '2026-04-16',
    cccd: '079208078341',
    diaChi: 'Ấp Bình Hòa, huyện Châu Thành, tỉnh B',
    sucKhoe: 'Loại 2 — Cần bổ sung phiếu đo thị lực chuyên khoa',
    lyLich: 'Thiếu dấu xác nhận của Công an xã trên bản trích ngang',
    ghiChu: 'Đã phát hành Phiếu yêu cầu bổ sung giấy tờ trước ngày 15/05',
    giayToThieu: [
      'Phiếu khám sức khỏe sơ tuyển quân sự',
      'Bản thẩm tra, xác minh lý lịch chính trị',
    ],
  },
  {
    id: 9,
    hoTen: 'Ngô Thanh Tùng',
    ngaySinh: '2006-12-03',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_C',
    soCongVan: '21/CV-TDC',
    toHop: 'A00',
    diem: 26.85,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-19',
    cccd: '036206081194',
    diaChi: 'Đại đội Thông tin, Trung đoàn C',
    sucKhoe: 'Loại 1 — Khám tại Bệnh xá Sư đoàn đạt chuẩn',
    lyLich: 'Đã xác nhận lý lịch của Chính ủy Trung đoàn',
    ghiChu: 'Đủ điều kiện xét tuyển (diện cận ngưỡng dự bị)',
  },
  {
    id: 10,
    hoTen: 'Đặng Tuấn Kiệt',
    ngaySinh: '2008-06-25',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '49/CV-TSQSA',
    toHop: 'A00',
    diem: 27.55,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-22',
    cccd: '079208093215',
    diaChi: 'Số 42 Nguyễn Trãi, TP. tỉnh A',
    sucKhoe: 'Loại 1 — Chiều cao 1m71, nặng 63kg',
    lyLich: 'Đủ tiêu chuẩn chính trị theo xác nhận Ban TSQS tỉnh A',
    ghiChu: 'Đủ điều kiện xét tuyển',
  },
  {
    id: 11,
    hoTen: 'Tạ Văn Mạnh',
    ngaySinh: '2008-02-11',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '49/CV-TSQSA',
    toHop: 'A00',
    diem: 22.1,
    trangThai: 'TRA_LAI',
    ngayNhan: '2026-04-15',
    cccd: '001208098401',
    diaChi: 'Thị trấn Đông Anh, tỉnh A',
    sucKhoe: 'Loại 3 — Mắc tật khúc xạ vượt ngưỡng 3.5 đi-ốp',
    lyLich: 'Bình thường',
    ghiChu: 'Trả lại đơn vị gửi do không đạt tiêu chuẩn sức khỏe sơ tuyển quân sự',
  },

  {
    id: 12,
    hoTen: 'Nguyễn Đức Anh',
    ngaySinh: '2008-05-04',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '45/CV-TSQSA',
    maNganh: 'ATTT',
    toHop: 'A01',
    diem: 28.1,
    trangThai: 'DA_NHAP_HOC',
    ngayNhan: '2026-04-08',
    cccd: '001208102348',
    diaChi: 'Phường Dịch Vọng, tỉnh A',
    sucKhoe: 'Loại 1 — Đạt chuẩn tuyệt đối',
    lyLich: 'Gia đình quân nhân, lý lịch bảo mật đạt chuẩn ngành ATTT',
    ghiChu: 'Đã hoàn tất thủ tục nhập học chính thức',
  },
  {
    id: 13,
    hoTen: 'Trịnh Bảo Ngọc',
    ngaySinh: '2008-10-18',
    gioiTinh: 'Nu',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '46/CV-TSQSA',
    toHop: 'A01',
    diem: 28.65,
    trangThai: 'CHO_PHUC_TRA',
    ngayNhan: '2026-04-09',
    cccd: '001308114502',
    diaChi: 'Phường Nghĩa Đô, tỉnh A',
    sucKhoe: 'Loại 1 — Thể lực đạt chuẩn nữ quân nhân',
    lyLich: 'Lý lịch chính trị bảo đảm tiêu chuẩn đặc thù ngành Cơ yếu / ATTT',
    ghiChu: 'Đã đến nhập học, đang chờ hoàn tất đối chiếu bản gốc học bạ',
  },
  {
    id: 14,
    hoTen: 'Phan Nhật Minh',
    ngaySinh: '2007-08-29',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '31/CV-TSQSB',
    toHop: 'A00',
    diem: 26.95,
    trangThai: 'TRUNG_TUYEN',
    ngayNhan: '2026-04-10',
    cccd: '079207128931',
    diaChi: 'Phường Hiệp Bình Chánh, tỉnh B',
    sucKhoe: 'Loại 1 — Chiều cao 1m72, nặng 64kg',
    lyLich: 'Đủ điều kiện chính trị ngành An toàn thông tin',
    ghiChu: 'Đã phát giấy báo trúng tuyển khu vực Miền Nam',
  },
  {
    id: 15,
    hoTen: 'Lương Văn Hải',
    ngaySinh: '2006-03-21',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_C',
    soCongVan: '19/CV-TDC',
    toHop: 'A00',
    diem: 27.3,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-12',
    cccd: '030206139422',
    diaChi: 'Tiểu đoàn 2, Trung đoàn C',
    sucKhoe: 'Loại 1 — Quân nhân tại ngũ, sức khỏe bền bỉ',
    lyLich: 'Đảng viên chính thức, phẩm chất đạo đức tốt',
    ghiChu: 'Hồ sơ quân nhân đủ điều kiện xét tuyển chính thức',
  },
  {
    id: 16,
    hoTen: 'Võ Thành Đạt',
    ngaySinh: '2008-07-07',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '32/CV-TSQSB',
    toHop: 'A01',
    diem: 26.4,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-14',
    cccd: '079208145677',
    diaChi: 'Phường Phú Mỹ, tỉnh B',
    sucKhoe: 'Loại 1 — Không dị tật, huyết áp ổn định',
    lyLich: 'Đã hoàn thành thẩm tra cấp huyện',
    ghiChu: 'Đủ điều kiện xét tuyển',
  },
  {
    id: 17,
    hoTen: 'Mai Thị Thu Hà',
    ngaySinh: '2008-11-30',
    gioiTinh: 'Nu',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '32/CV-TSQSB',
    toHop: 'A01',
    diem: 27.6,
    trangThai: 'HOP_LE',
    ngayNhan: '2026-04-15',
    cccd: '079308158290',
    diaChi: 'Số 91 Cách Mạng Tháng 8, tỉnh B',
    sucKhoe: 'Loại 1 — Đạt chuẩn sơ tuyển',
    lyLich: 'Rõ ràng, không có yếu tố phức tạp',
    ghiChu: 'Hồ sơ đầy đủ chứng nhận ưu tiên',
  },
  {
    id: 18,
    hoTen: 'Chu Quang Vinh',
    ngaySinh: '2008-02-16',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '48/CV-TSQSA',
    toHop: 'A00',
    diem: 25.4,
    trangThai: 'KHONG_TRUNG_TUYEN',
    ngayNhan: '2026-04-16',
    cccd: '001208164319',
    diaChi: 'Huyện Gia Lâm, tỉnh A',
    sucKhoe: 'Loại 1 — Đạt chuẩn',
    lyLich: 'Đạt yêu cầu chính trị',
    ghiChu: 'Không trúng tuyển do dưới điểm chuẩn',
  },
  {
    id: 19,
    hoTen: 'Trương Công Sơn',
    ngaySinh: '2006-09-14',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_C',
    soCongVan: '21/CV-TDC',
    toHop: 'A00',
    diem: 26.85,
    trangThai: 'DU_BI',
    ngayNhan: '2026-04-18',
    cccd: '033206172844',
    diaChi: 'Đại đội 4, Tiểu đoàn 2, Trung đoàn C',
    sucKhoe: 'Loại 1 — Đạt chuẩn',
    lyLich: 'Đã xác minh bổ sung quê ngoại',
    ghiChu: 'Danh sách dự bị Miền Bắc – Nam',
  },
  {
    id: 20,
    hoTen: 'Huỳnh Tấn Phát',
    ngaySinh: '2008-04-03',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '34/CV-TSQSB',
    toHop: 'A01',
    diem: 24.3,
    trangThai: 'CHO_BO_SUNG',
    ngayNhan: '2026-04-20',
    cccd: '079208186502',
    diaChi: 'Huyện Bến Lức, tỉnh B',
    sucKhoe: 'Loại 2 — Thiếu kết quả điện tâm đồ',
    lyLich: 'Thiếu chữ ký phụ huynh trong bản cam kết',
    ghiChu: 'Yêu cầu bổ sung giấy tờ trong 05 ngày làm việc',
    giayToThieu: [
      'Phiếu khám sức khỏe sơ tuyển quân sự',
      'Bản sao Học bạ THPT (đã công chứng)',
    ],
  },
  {
    id: 21,
    hoTen: 'Đinh Thế Vinh',
    ngaySinh: '2008-12-19',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '52/CV-TSQSA',
    toHop: 'A00',
    diem: 25.85,
    trangThai: 'DA_NHAN',
    ngayNhan: '2026-04-23',
    cccd: '001208194711',
    diaChi: 'Quận Bắc Từ Liêm, tỉnh A',
    sucKhoe: 'Loại 1 — Theo phiếu khám sơ tuyển huyện',
    lyLich: 'Chưa thẩm định',
    ghiChu: 'Hồ sơ mới bàn giao theo công văn 52/CV-TSQSA',
  },

  {
    id: 22,
    hoTen: 'Lê Hoàng Nam',
    ngaySinh: '2008-01-27',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '45/CV-TSQSA',
    toHop: 'A00',
    diem: 27.2,
    trangThai: 'KHONG_NHAP_HOC',
    ngayNhan: '2026-04-08',
    cccd: '001208203418',
    diaChi: 'Quận Đống Đa, tỉnh A',
    sucKhoe: 'Loại 1 sơ tuyển — Phúc tra phát hiện loạn nhịp tim',
    lyLich: 'Chính trị đạt chuẩn, Đoàn viên gương mẫu',
    ghiChu: 'Không đủ điều kiện nhập học sau kết luận phúc tra sức khỏe tại Học viện',
  },
  {
    id: 23,
    hoTen: 'Nguyễn Tiến Dũng',
    ngaySinh: '2006-06-11',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_C',
    soCongVan: '19/CV-TDC',
    maNganh: 'KTDT',
    toHop: 'A00',
    diem: 26.85,
    trangThai: 'DA_NHAP_HOC',
    ngayNhan: '2026-04-10',
    cccd: '035206214908',
    diaChi: 'Đại đội 1, Tiểu đoàn Kỹ thuật, Trung đoàn C',
    sucKhoe: 'Loại 1 — Quân nhân chuyên ngành thông tin - điện tử',
    lyLich: 'Hoàn thành xuất sắc nhiệm vụ năm 2025',
    ghiChu: 'Đã nhập học diện quân nhân tại ngũ',
  },
  {
    id: 24,
    hoTen: 'Trần Văn Phong',
    ngaySinh: '2008-08-05',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '31/CV-TSQSB',
    toHop: 'A00',
    diem: 25.9,
    trangThai: 'TRUNG_TUYEN',
    ngayNhan: '2026-04-11',
    cccd: '079208225634',
    diaChi: 'TP. Thủ Dầu Một, tỉnh B',
    sucKhoe: 'Loại 1 — Thể hình cân đối',
    lyLich: 'Đủ điều kiện chính trị tuyển sinh quân sự',
    ghiChu: 'Trúng tuyển khu vực Miền Nam, chờ ngày tập trung nhập học',
  },
  {
    id: 25,
    hoTen: 'Phạm Thị Kim Ngân',
    ngaySinh: '2008-03-09',
    gioiTinh: 'Nu',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '47/CV-TSQSA',
    toHop: 'A01',
    diem: 27.55,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-13',
    cccd: '001308236115',
    diaChi: 'Phường Cổ Nhuế 1, tỉnh A',
    sucKhoe: 'Loại 1 — Đạt chuẩn sức khỏe nữ',
    lyLich: 'Lý lịch rõ ràng, con gia đình chính sách',
    ghiChu: 'Đủ điều kiện xét tuyển, đã cộng điểm ưu tiên đối tượng',
  },
  {
    id: 26,
    hoTen: 'Dương Minh Hiếu',
    ngaySinh: '2007-10-15',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '32/CV-TSQSB',
    toHop: 'A00',
    diem: 25.35,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-15',
    cccd: '079207247829',
    diaChi: 'Huyện Long Thành, tỉnh B',
    sucKhoe: 'Loại 2 — Đạt yêu cầu khối kỹ thuật',
    lyLich: 'Đạt tiêu chuẩn chính trị',
    ghiChu: 'Đủ điều kiện xét tuyển',
  },
  {
    id: 27,
    hoTen: 'Cao Đức Thắng',
    ngaySinh: '2006-04-20',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_C',
    soCongVan: '21/CV-TDC',
    toHop: 'A00',
    diem: 26.2,
    trangThai: 'DU_DK_XET',
    ngayNhan: '2026-04-17',
    cccd: '037206258391',
    diaChi: 'Đại đội 3, Trung đoàn C',
    sucKhoe: 'Loại 1 — Đạt chuẩn',
    lyLich: 'Đã bổ sung quyết định cử đi thi của cấp Sư đoàn',
    ghiChu: 'Hồ sơ quân nhân đủ điều kiện xét tuyển',
  },
  {
    id: 28,
    hoTen: 'Nguyễn Hữu Phước',
    ngaySinh: '2008-05-24',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_B',
    soCongVan: '34/CV-TSQSB',
    toHop: 'A01',
    diem: 23.8,
    trangThai: 'HOP_LE',
    ngayNhan: '2026-04-19',
    cccd: '079208269402',
    diaChi: 'Phường Tam Hiệp, tỉnh B',
    sucKhoe: 'Loại 2 — Đạt yêu cầu khối kỹ thuật',
    lyLich: 'Đủ thông tin cơ bản',
    ghiChu: 'Hồ sơ hợp lệ, chờ chuyển sang danh sách xét tuyển',
  },
  {
    id: 29,
    hoTen: 'Đoàn Mạnh Hùng',
    ngaySinh: '2008-09-10',
    gioiTinh: 'Nam',
    vung: 'MienBac',
    maDV: 'DV_A',
    soCongVan: '50/CV-TSQSA',
    toHop: 'A00',
    diem: 21.85,
    trangThai: 'TRA_LAI',
    ngayNhan: '2026-04-21',
    cccd: '001208271544',
    diaChi: 'Huyện Hoài Đức, tỉnh A',
    sucKhoe: 'Loại 3 — Huyết áp không đạt chuẩn',
    lyLich: 'Thiếu xác nhận thẩm tra chính trị địa phương',
    ghiChu: 'Trả lại đơn vị do không đạt điều kiện sơ tuyển sức khỏe',
  },
  {
    id: 30,
    hoTen: 'Lý Gia Bảo',
    ngaySinh: '2006-11-28',
    gioiTinh: 'Nam',
    vung: 'MienNam',
    maDV: 'DV_C',
    soCongVan: '22/CV-TDC',
    toHop: 'A00',
    diem: 25.6,
    trangThai: 'DA_NHAN',
    ngayNhan: '2026-04-24',
    cccd: '079206284910',
    diaChi: 'Trung đội Radar, Trung đoàn C',
    sucKhoe: 'Loại 1 — Đạt chuẩn',
    lyLich: 'Đang chờ Ban Thư ký kiểm tra đối chiếu',
    ghiChu: 'Hồ sơ quân nhân vừa tiếp nhận trực tiếp',
  },
];

function buildSeedLifecycleEvents(
  maHS: string,
  spec: SeedCandidateSpec,
  nextId: () => string
): THEODOI_HS[] {
  const events: THEODOI_HS[] = [
    {
      MaTD: nextId(),
      MaHS: maHS,
      ThoiGian: `${spec.ngayNhan} 08:30`,
      TrangThaiMoi: 'DA_NHAN',
      NguoiThucHien: 'Trung tá Trần Minh Tuấn',
      GhiChu: `Tiếp nhận túi hồ sơ từ ${spec.maDV} theo công văn ${spec.soCongVan}`,
    },
  ];

  if (spec.trangThai === 'DA_NHAN') {
    return events;
  }

  if (spec.trangThai === 'CHO_BO_SUNG' || spec.trangThai === 'TRA_LAI') {
    events.push({
      MaTD: nextId(),
      MaHS: maHS,
      ThoiGian: `${spec.ngayNhan} 14:15`,
      TrangThaiMoi: spec.trangThai,
      NguoiThucHien: 'Trung tá Trần Minh Tuấn',
      GhiChu: spec.ghiChu,
    });
    return events;
  }

  // Passed sơ tuyển -> HOP_LE
  events.push({
    MaTD: nextId(),
    MaHS: maHS,
    ThoiGian: `${spec.ngayNhan} 14:15`,
    TrangThaiMoi: 'HOP_LE',
    NguoiThucHien: 'Trung tá Trần Minh Tuấn',
    GhiChu: 'Kiểm tra đủ CCCD, tổ hợp xét tuyển, sức khỏe, lý lịch và danh mục giấy tờ bắt buộc',
  });

  if (spec.trangThai === 'HOP_LE') {
    return events;
  }

  // Qualified for selection -> DU_DK_XET
  events.push({
    MaTD: nextId(),
    MaHS: maHS,
    ThoiGian: '2026-07-25 09:40',
    TrangThaiMoi: 'DU_DK_XET',
    NguoiThucHien: 'Thiếu tá Phạm Thị Lan',
    GhiChu: 'Chốt danh sách đủ điều kiện đưa vào phần mềm xét tuyển đợt 2026',
  });

  if (spec.trangThai === 'DU_DK_XET') {
    return events;
  }

  // Selection result -> TRUNG_TUYEN / DU_BI / KHONG_TRUNG_TUYEN
  const resultStatus: TrangThaiHoSo =
    spec.trangThai === 'DU_BI'
      ? 'DU_BI'
      : spec.trangThai === 'KHONG_TRUNG_TUYEN'
        ? 'KHONG_TRUNG_TUYEN'
        : 'TRUNG_TUYEN';

  events.push({
    MaTD: nextId(),
    MaHS: maHS,
    ThoiGian: '2026-08-18 16:00',
    TrangThaiMoi: resultStatus,
    NguoiThucHien: 'Thiếu tướng Nguyễn Văn Hùng',
    GhiChu:
      resultStatus === 'TRUNG_TUYEN'
        ? 'Đạt điểm chuẩn chính thức đã được Hội đồng Tuyển sinh phê duyệt'
        : spec.ghiChu,
  });

  if (
    spec.trangThai === 'TRUNG_TUYEN' ||
    spec.trangThai === 'DU_BI' ||
    spec.trangThai === 'KHONG_TRUNG_TUYEN'
  ) {
    return events;
  }

  // CHO_PHUC_TRA
  events.push({
    MaTD: nextId(),
    MaHS: maHS,
    ThoiGian: '2026-08-26 10:15',
    TrangThaiMoi: 'CHO_PHUC_TRA',
    NguoiThucHien: 'Đại úy Lê Quang Huy',
    GhiChu: 'Thí sinh đã đến nhập học, chuyển hồ sơ gốc sang Tổ Khám phúc tra & Thẩm tra lý lịch',
  });

  if (spec.trangThai === 'CHO_PHUC_TRA') {
    return events;
  }

  // Terminal enrollment status -> DA_NHAP_HOC / KHONG_NHAP_HOC
  events.push({
    MaTD: nextId(),
    MaHS: maHS,
    ThoiGian: '2026-08-29 15:20',
    TrangThaiMoi: spec.trangThai,
    NguoiThucHien: 'Đại úy Lê Quang Huy',
    GhiChu: spec.ghiChu,
  });

  return events;
}

/** Điểm thi 2026 (Toán, tổng 3 môn) của thí sinh đủ điều kiện xét – giống 03_du_lieu_mau.sql.
 *  Hồ sơ 5 và 7 bằng 27,15 ở vị trí cắt nhóm Nam – Miền Bắc. */
const DIEM_THI_2026: Record<number, [number, number]> = {
  2: [9.4, 27.85], 4: [9.0, 26.8], 5: [8.9, 27.15], 6: [9.2, 27.4], 7: [9.0, 27.05], 9: [8.8, 26.85],
  10: [9.3, 27.55], 15: [9.1, 27.3], 16: [8.8, 26.4], 25: [9.25, 27.55], 26: [8.5, 25.35], 27: [8.7, 26.2],
};

export function createSeedDatabase(): DatabaseState {
  const NGANH: NGANH[] = [
    { MaNganh: 'CNTT', TenNganh: 'Công nghệ thông tin' },
    { MaNganh: 'ATTT', TenNganh: 'An toàn thông tin' },
    { MaNganh: 'KTDT', TenNganh: 'Kỹ thuật điện tử' },
  ];

  const DOTTS: DOTTS[] = [
    { MaDot: 'DOT2026', Nam: 2026, TrangThai: 'DangXetTuyen' },
    { MaDot: 'DOT2025', Nam: 2025, TrangThai: 'DaKetThuc' },
  ];

  const DONVI_ST: DONVI_ST[] = [
    { MaDV: 'DV_A', TenDV: 'Ban TSQS tỉnh A', Tinh: 'Tỉnh A (Miền Bắc)' },
    { MaDV: 'DV_B', TenDV: 'Ban TSQS tỉnh B', Tinh: 'Tỉnh B (Miền Nam)' },
    { MaDV: 'DV_C', TenDV: 'Trung đoàn C', Tinh: 'Đơn vị Quân đội tại ngũ' },
  ];

  // Chỉ tiêu chung của học viện theo Vùng – Giới tính (phân ngành sau khi nhập học)
  const CHITIEU: CHITIEU[] = [
    { MaDot: 'DOT2026', Vung: 'MienBac', GioiTinh: 'Nam', SoChiTieu: 4 },
    { MaDot: 'DOT2026', Vung: 'MienBac', GioiTinh: 'Nu', SoChiTieu: 1 },
    { MaDot: 'DOT2026', Vung: 'MienNam', GioiTinh: 'Nam', SoChiTieu: 2 },
    { MaDot: 'DOT2026', Vung: 'MienNam', GioiTinh: 'Nu', SoChiTieu: 1 },
  ];

  const KEHOACH_TIEPNHAN: KEHOACH_TIEPNHAN[] = [
    { MaDot: 'DOT2026', MaDV: 'DV_A', SoHoSoDuKien: 14, HanGui: '2026-05-15' },
    { MaDot: 'DOT2026', MaDV: 'DV_B', SoHoSoDuKien: 12, HanGui: '2026-05-18' },
    { MaDot: 'DOT2026', MaDV: 'DV_C', SoHoSoDuKien: 10, HanGui: '2026-05-20' },
  ];

  const NGUOIDUNG: NGUOIDUNG[] = [
    {
      MaND: 'ND001',
      TenDangNhap: 'lanhdao_hdts',
      HoTen: 'Thiếu tướng Nguyễn Văn Hùng',
      MaNhom: 'LANH_DAO',
      MaChungThu: 'PKI-BQP-2026-0001A9',
      TrangThai: 'HoatDong',
    },
    {
      MaND: 'ND002',
      TenDangNhap: 'thuky_tiepnhan',
      HoTen: 'Trung tá Trần Minh Tuấn',
      MaNhom: 'THU_KY',
      MaChungThu: 'PKI-BQP-2026-0042C1',
      TrangThai: 'HoatDong',
    },
    {
      MaND: 'ND003',
      TenDangNhap: 'xulydiem_01',
      HoTen: 'Thiếu tá Phạm Thị Lan',
      MaNhom: 'XU_LY_DIEM',
      MaChungThu: 'PKI-BQP-2026-0078D4',
      TrangThai: 'HoatDong',
    },
    {
      MaND: 'ND004',
      TenDangNhap: 'nhaphoc_thamtra',
      HoTen: 'Đại úy Lê Quang Huy',
      MaNhom: 'TIEP_NHAN_NH',
      MaChungThu: 'PKI-BQP-2026-0115E7',
      TrangThai: 'HoatDong',
    },
    {
      MaND: 'ND005',
      TenDangNhap: 'quantri_ht',
      HoTen: 'Thượng úy Vũ Đức Long',
      MaNhom: 'QUAN_TRI',
      MaChungThu: 'PKI-BQP-2026-0009F0',
      TrangThai: 'HoatDong',
    },
  ];

  const THISINH_CB: THISINH_CB[] = [];
  const THISINH_BM: THISINH_BM[] = [];
  const HOSO: HOSO[] = [];
  const THEODOI_HS: THEODOI_HS[] = [];

  let tdSeq = 1;
  const nextTdId = () => `TD${String(tdSeq++).padStart(4, '0')}`;

  for (const spec of CANDIDATE_SPECS) {
    const pad = String(spec.id).padStart(3, '0');
    const maTS = `TS2026${pad}`;
    const maHS = `HS2026${pad}`;

    THISINH_CB.push({
      MaTS: maTS,
      HoTen: spec.hoTen,
      NgaySinh: spec.ngaySinh,
      GioiTinh: spec.gioiTinh,
      Vung: spec.vung,
      MaDV: spec.maDV,
    });

    THISINH_BM.push({
      MaTS: maTS,
      CCCD_Hash: sha256Hex(spec.cccd),
      CCCD_Masked: maskCCCD(spec.cccd),
      DiaChi_Enc: encryptSensitiveField(spec.diaChi),
      SucKhoe_Enc: encryptSensitiveField(spec.sucKhoe),
      LyLich_Enc: encryptSensitiveField(spec.lyLich),
    });

    HOSO.push({
      MaHS: maHS,
      MaTS: maTS,
      MaDot: 'DOT2026',
      MaDV: spec.maDV,
      MaNganh: spec.maNganh ?? null,
      ToHop: spec.toHop,
      DiemXetTuyen: spec.diem,
      DiemToan: DIEM_THI_2026[spec.id]?.[0] ?? null,
      TongDiemThi: DIEM_THI_2026[spec.id]?.[1] ?? null,
      TrangThai: spec.trangThai,
      NgayNhan: spec.ngayNhan,
      SoCongVan: spec.soCongVan,
      GiayToThieu: spec.giayToThieu,
    });

    THEODOI_HS.push(...buildSeedLifecycleEvents(maHS, spec, nextTdId));
  }

  const DIEMCHUAN: DIEMCHUAN[] = [
    { MaDot: 'DOT2026', Vung: 'MienBac', GioiTinh: 'Nam', DiemChuan: 27.15, TrangThai: 'DU_KIEN', TieuChiPhu: 'TOAN' },
    { MaDot: 'DOT2026', Vung: 'MienBac', GioiTinh: 'Nu', DiemChuan: 27.55, TrangThai: 'DU_KIEN', TieuChiPhu: 'TOAN' },
    { MaDot: 'DOT2026', Vung: 'MienNam', GioiTinh: 'Nam', DiemChuan: 26.4, TrangThai: 'DU_KIEN', TieuChiPhu: 'TOAN' },
    { MaDot: 'DOT2026', Vung: 'MienNam', GioiTinh: 'Nu', DiemChuan: 27.4, TrangThai: 'DU_KIEN', TieuChiPhu: 'TOAN' },
  ];

  const NHAPHOC: NHAPHOC[] = [
    {
      MaHS: 'HS2026001',
      NgayDen: '2026-08-26',
      KetQuaHoSoGoc: 'Dat',
      KetQuaThamTra: 'Dat',
      KetQuaPhucTra: 'Dat',
      TrangThai: 'DuDieuKienNhapHoc',
    },
    {
      MaHS: 'HS2026003',
      NgayDen: '2026-08-27',
      KetQuaHoSoGoc: 'Dat',
      KetQuaThamTra: 'ChuaKiemTra',
      KetQuaPhucTra: 'Dat',
      TrangThai: 'DaDenLamThuTuc',
    },
    {
      MaHS: 'HS2026012',
      NgayDen: '2026-08-27',
      KetQuaHoSoGoc: 'Dat',
      KetQuaThamTra: 'Dat',
      KetQuaPhucTra: 'Dat',
      TrangThai: 'DuDieuKienNhapHoc',
    },
    {
      MaHS: 'HS2026013',
      NgayDen: '2026-08-28',
      KetQuaHoSoGoc: 'CanBoSung',
      KetQuaThamTra: 'Dat',
      KetQuaPhucTra: 'Dat',
      TrangThai: 'DaDenLamThuTuc',
    },
    {
      MaHS: 'HS2026014',
      NgayDen: '',
      KetQuaHoSoGoc: 'ChuaKiemTra',
      KetQuaThamTra: 'ChuaKiemTra',
      KetQuaPhucTra: 'ChuaKiemTra',
      TrangThai: 'ChoDen',
    },
    {
      MaHS: 'HS2026022',
      NgayDen: '2026-08-26',
      KetQuaHoSoGoc: 'Dat',
      KetQuaThamTra: 'Dat',
      KetQuaPhucTra: 'KhongDat',
      TrangThai: 'KhongDuDieuKien',
    },
    {
      MaHS: 'HS2026023',
      NgayDen: '2026-08-28',
      KetQuaHoSoGoc: 'Dat',
      KetQuaThamTra: 'Dat',
      KetQuaPhucTra: 'Dat',
      TrangThai: 'DuDieuKienNhapHoc',
    },
    {
      MaHS: 'HS2026024',
      NgayDen: '',
      KetQuaHoSoGoc: 'ChuaKiemTra',
      KetQuaThamTra: 'ChuaKiemTra',
      KetQuaPhucTra: 'ChuaKiemTra',
      TrangThai: 'ChoDen',
    },
  ];

  const seedLogsInput: Array<Omit<NHATKY, 'MaBam'>> = [
    {
      MaNK: 'NK0001',
      MaND: 'ND005',
      ThoiGian: '2026-04-01 07:45:00',
      HanhDong: 'INSERT',
      TenBang: 'DOTTS',
      MaBanGhi: 'DOT2026',
      GiaTriMoi: 'Khởi tạo đợt tuyển sinh năm 2026 — Học viện Kỹ thuật Quân sự',
    },
    {
      MaNK: 'NK0002',
      MaND: 'ND002',
      ThoiGian: '2026-04-08 08:25:12',
      HanhDong: 'LOGIN',
      TenBang: 'NGUOIDUNG',
      MaBanGhi: 'ND002',
      GiaTriMoi: 'Đăng nhập bằng chứng thư số PKI-BQP-2026-0042C1',
    },
    {
      MaNK: 'NK0003',
      MaND: 'ND002',
      ThoiGian: '2026-04-08 08:30:44',
      HanhDong: 'INSERT',
      TenBang: 'HOSO',
      MaBanGhi: 'HS2026001',
      GiaTriMoi: 'Tiếp nhận hồ sơ thí sinh Nguyễn Minh Quân — Công văn 45/CV-TSQSA (DA_NHAN -> HOP_LE)',
    },
    {
      MaNK: 'NK0004',
      MaND: 'ND003',
      ThoiGian: '2026-08-15 10:12:08',
      HanhDong: 'UPDATE',
      TenBang: 'DIEMCHUAN',
      MaBanGhi: 'DOT2026',
      GiaTriMoi: 'Trình phương án điểm chuẩn dự thảo đợt 2026 lên HĐTS',
    },
    {
      MaNK: 'NK0005',
      MaND: 'ND004',
      ThoiGian: '2026-08-29 15:20:30',
      HanhDong: 'UPDATE',
      TenBang: 'NHAPHOC',
      MaBanGhi: 'HS2026001',
      GiaTriMoi: 'Xác nhận đủ điều kiện nhập học (DA_NHAP_HOC)',
    },
  ];

  const NHATKY: NHATKY[] = [];
  let prevHash = 'GENESIS_MTA_TSQS_2026';
  for (const item of seedLogsInput) {
    const hash = computeAuditHash(prevHash, item);
    NHATKY.push({ ...item, MaBam: hash });
    prevHash = hash;
  }

  return {
    NGANH,
    DOTTS,
    DONVI_ST,
    CHITIEU,
    THISINH_CB,
    THISINH_BM,
    HOSO,
    THEODOI_HS,
    DIEMCHUAN,
    NHAPHOC,
    KEHOACH_TIEPNHAN,
    TOHOP: [
      { MaToHop: 'A00', TenToHop: 'Tổ hợp A00', Mon: 'Toán – Hóa học – Vật lý', DungXetTuyen: true },
      { MaToHop: 'A01', TenToHop: 'Tổ hợp A01', Mon: 'Toán – Tiếng Anh – Vật lý', DungXetTuyen: true },
      { MaToHop: 'C00', TenToHop: 'Tổ hợp C00', Mon: 'Địa lý – Lịch sử – Ngữ văn', DungXetTuyen: false },
      { MaToHop: 'D01', TenToHop: 'Tổ hợp D01', Mon: 'Toán – Ngữ văn – Tiếng Anh', DungXetTuyen: false },
    ],
    NGUOIDUNG,
    NHATKY,
  };
}
