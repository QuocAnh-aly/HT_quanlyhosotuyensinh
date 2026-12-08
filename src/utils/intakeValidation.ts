import type {
  DatabaseState,
  GioiTinh,
  ToHopXetTuyen,
  TrangThaiHoSo,
  VungTuyenSinh,
} from '../types/schema';
import { sha256Hex } from './crypto';

export interface RequiredDocumentItem {
  id: string;
  label: string;
}

export const REQUIRED_DOCUMENTS: RequiredDocumentItem[] = [
  { id: 'PHIEU_DK', label: 'Phiếu đăng ký sơ tuyển (có dấu Ban TSQS)' },
  { id: 'HOC_BA', label: 'Bản sao Học bạ THPT (đã công chứng)' },
  { id: 'SUC_KHOE', label: 'Phiếu khám sức khỏe sơ tuyển quân sự' },
  { id: 'LY_LICH', label: 'Bản thẩm tra, xác minh lý lịch chính trị' },
  { id: 'GIAY_KS_ANH', label: 'Bản sao Giấy khai sinh & 04 ảnh 4×6 nền xanh' },
];

/** Tổ hợp được nhận hồ sơ: lấy từ danh mục TOHOP (Quản trị bật "Dùng xét tuyển") */
export function toHopXetTuyen(db: DatabaseState): ToHopXetTuyen[] {
  return (db.TOHOP ?? []).filter((t) => t.DungXetTuyen).map((t) => t.MaToHop);
}

/** Lý do tổ hợp không dùng được, hoặc null nếu hợp lệ */
export function loiToHop(maToHop: string, db: DatabaseState): string | null {
  const ds = db.TOHOP ?? [];
  if (ds.length === 0) return null; // chưa tải danh mục: để máy chủ kiểm tra
  const th = ds.find((t) => t.MaToHop === maToHop);
  if (!th) return `Tổ hợp ${maToHop} không có trong danh mục.`;
  if (!th.DungXetTuyen) return `Tổ hợp ${maToHop} không dùng để xét tuyển (đang nhận: ${toHopXetTuyen(db).join(', ')}).`;
  return null;
}

export interface IntakeCandidateDraft {
  HoTen: string;
  NgaySinh: string;
  GioiTinh: GioiTinh;
  Vung: VungTuyenSinh;
  MaDot: string;
  MaDV: string;
  SoCongVan: string;
  ToHop: ToHopXetTuyen;
  CCCD: string;
  DiaChi: string;
  SoDienThoai?: string;
  SucKhoeDat: boolean;
  SucKhoeMoTa: string;
  LyLichDat: boolean;
  LyLichMoTa: string;
  CheckedDocIds: string[];
  GhiChu: string;
}

export interface IntakeValidationResult {
  canAccept: boolean;
  blockingErrors: string[];
  missingDocuments: RequiredDocumentItem[];
  assignedStatus: Extract<TrangThaiHoSo, 'HOP_LE' | 'CHO_BO_SUNG' | 'TRA_LAI'> | null;
  summaryReason: string;
}

/**
 * Runs deterministic military admission intake rules:
 * 1) Required fields & CCCD exact 12 digits
 * 2) No duplicate candidate (CCCD_Hash) in the same MaDot
 * 3) Valid ToHop of the academy
 * 4) Health / political background eligibility -> TRA_LAI
 * 5) Required documents completeness -> CHO_BO_SUNG vs HOP_LE
 */
export function evaluateIntakeRules(
  draft: IntakeCandidateDraft,
  db: DatabaseState,
  extraBatchCccdHashes: Set<string> = new Set()
): IntakeValidationResult {
  const blockingErrors: string[] = [];

  if (!draft.HoTen.trim() || draft.HoTen.trim().length < 3) {
    blockingErrors.push('Thiếu họ và tên thí sinh (tối thiểu 3 ký tự).');
  }

  if (!draft.SoCongVan.trim()) {
    blockingErrors.push('Thiếu số công văn gửi hồ sơ.');
  }

  const cccdClean = draft.CCCD.replace(/\s+/g, '');
  if (!/^\d{12}$/.test(cccdClean)) {
    blockingErrors.push('Số CCCD không hợp lệ (phải gồm đúng 12 chữ số).');
  } else {
    const hash = sha256Hex(cccdClean);
    const bmMap = new Map(db.THISINH_BM.map((b) => [b.MaTS, b.CCCD_Hash]));
    const duplicateInDot = db.HOSO.some(
      (h) => h.MaDot === draft.MaDot && bmMap.get(h.MaTS) === hash
    );
    if (duplicateInDot || extraBatchCccdHashes.has(hash)) {
      blockingErrors.push(
        `Trùng thí sinh (CCCD đã tồn tại trong đợt tuyển sinh ${draft.MaDot}).`
      );
    }
  }

  if (!draft.NgaySinh) {
    blockingErrors.push('Thiếu ngày sinh thí sinh.');
  }

  const sdt = (draft.SoDienThoai ?? '').replace(/[\s.]/g, '');
  if (sdt && !/^0\d{9}$/.test(sdt)) {
    blockingErrors.push('Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0.');
  }
  if (!draft.DiaChi.trim()) {
    blockingErrors.push('Thiếu địa chỉ thường trú.');
  }

  const saiToHop = loiToHop(draft.ToHop, db);
  if (saiToHop) blockingErrors.push(saiToHop);

  const checkedSet = new Set(draft.CheckedDocIds);
  const missingDocuments = REQUIRED_DOCUMENTS.filter((doc) => !checkedSet.has(doc.id));

  if (blockingErrors.length > 0) {
    return {
      canAccept: false,
      blockingErrors,
      missingDocuments,
      assignedStatus: null,
      summaryReason: blockingErrors[0],
    };
  }

  if (!draft.SucKhoeDat || !draft.LyLichDat) {
    const reasons: string[] = [];
    if (!draft.SucKhoeDat) reasons.push('không đạt tiêu chuẩn sức khỏe');
    if (!draft.LyLichDat) reasons.push('không đạt tiêu chuẩn lý lịch chính trị');
    return {
      canAccept: true,
      blockingErrors: [],
      missingDocuments,
      assignedStatus: 'TRA_LAI',
      summaryReason: `Tự động chuyển TRA_LAI do ${reasons.join(' và ')}.`,
    };
  }

  if (missingDocuments.length > 0) {
    return {
      canAccept: true,
      blockingErrors: [],
      missingDocuments,
      assignedStatus: 'CHO_BO_SUNG',
      summaryReason: `Tự động chuyển CHO_BO_SUNG do thiếu ${missingDocuments.length} giấy tờ bắt buộc.`,
    };
  }

  return {
    canAccept: true,
    blockingErrors: [],
    missingDocuments: [],
    assignedStatus: 'HOP_LE',
    summaryReason: 'Đủ 100% quy tắc hợp lệ và giấy tờ bắt buộc -> tự động chuyển HOP_LE.',
  };
}

/**
 * Exact lifecycle state machine for HOSO:
 * DA_NHAN -> HOP_LE / CHO_BO_SUNG / TRA_LAI
 *         -> DU_DK_XET
 *         -> TRUNG_TUYEN / DU_BI / KHONG_TRUNG_TUYEN
 *         -> CHO_PHUC_TRA
 *         -> DA_NHAP_HOC / KHONG_NHAP_HOC
 */
export const LIFECYCLE_TRANSITIONS: Record<TrangThaiHoSo, TrangThaiHoSo[]> = {
  DA_NHAN: ['HOP_LE', 'CHO_BO_SUNG', 'TRA_LAI'],
  CHO_BO_SUNG: ['HOP_LE', 'TRA_LAI'],
  HOP_LE: ['DU_DK_XET', 'CHO_BO_SUNG', 'TRA_LAI'],
  TRA_LAI: [],
  DU_DK_XET: ['TRUNG_TUYEN', 'DU_BI', 'KHONG_TRUNG_TUYEN'],
  TRUNG_TUYEN: ['CHO_PHUC_TRA'],
  DU_BI: ['TRUNG_TUYEN', 'KHONG_TRUNG_TUYEN'],
  KHONG_TRUNG_TUYEN: [],
  CHO_PHUC_TRA: ['DA_NHAP_HOC', 'KHONG_NHAP_HOC'],
  DA_NHAP_HOC: [],
  KHONG_NHAP_HOC: [],
};

export function getAllowedNextStatuses(current: TrangThaiHoSo): TrangThaiHoSo[] {
  return LIFECYCLE_TRANSITIONS[current] ?? [];
}

export function isValidLifecycleTransition(
  from: TrangThaiHoSo,
  to: TrangThaiHoSo
): boolean {
  return getAllowedNextStatuses(from).includes(to);
}

export interface LifecycleStageDescriptor {
  stepNumber: number;
  title: string;
  statuses: TrangThaiHoSo[];
}

export const LIFECYCLE_STAGES: LifecycleStageDescriptor[] = [
  { stepNumber: 1, title: 'Tiếp nhận', statuses: ['DA_NHAN'] },
  { stepNumber: 2, title: 'Kiểm tra sơ tuyển', statuses: ['HOP_LE', 'CHO_BO_SUNG', 'TRA_LAI'] },
  { stepNumber: 3, title: 'Xét tuyển', statuses: ['DU_DK_XET'] },
  {
    stepNumber: 4,
    title: 'Kết quả xét tuyển',
    statuses: ['TRUNG_TUYEN', 'DU_BI', 'KHONG_TRUNG_TUYEN'],
  },
  {
    stepNumber: 5,
    title: 'Phúc tra & Nhập học',
    statuses: ['CHO_PHUC_TRA', 'DA_NHAP_HOC', 'KHONG_NHAP_HOC'],
  },
];

export function getLifecycleStageIndex(status: TrangThaiHoSo): number {
  const idx = LIFECYCLE_STAGES.findIndex((s) => s.statuses.includes(status));
  return idx === -1 ? 0 : idx;
}

export interface SimulatedSignedBatchPackage {
  fileName: string;
  signerOrg: string;
  certSerial: string;
  signedAt: string;
  signatureDigest: string;
  records: IntakeCandidateDraft[];
}

/**
 * Generates a realistic 5-candidate digitally-signed batch from the selected unit
 * covering all validation rules:
 *  #1: Fully valid -> HOP_LE
 *  #2: Fully valid -> HOP_LE
 *  #3: Missing 2 required documents -> CHO_BO_SUNG
 *  #4: Health/Background ineligible -> TRA_LAI
 *  #5: Invalid major-combination pair (KTDT - D01) -> Blocked with error
 */
export function buildSimulatedSignedBatch(
  maDot: string,
  maDV: string,
  tenDV: string,
  soCongVan: string,
  batchSeed = 1
): SimulatedSignedBatchPackage {
  const allDocIds = REQUIRED_DOCUMENTS.map((d) => d.id);
  const vungDefault: VungTuyenSinh = maDV === 'DV_B' ? 'MienNam' : 'MienBac';
  const suffix = String(batchSeed).padStart(2, '0');
  const dispatchNo = soCongVan.trim() || `128/CV-${maDV}`;

  const records: IntakeCandidateDraft[] = [
    {
      HoTen: 'Nguyễn Trọng Nghĩa',
      NgaySinh: '2008-03-19',
      GioiTinh: 'Nam',
      Vung: vungDefault,
      MaDot: maDot,
      MaDV: maDV,
      SoCongVan: dispatchNo,
      ToHop: 'A00',
      CCCD: `00120881${suffix}01`,
      DiaChi: `Số 12 Lê Hồng Phong, địa bàn ${tenDV}`,
      SucKhoeDat: true,
      SucKhoeMoTa: 'Loại 1 — Thị lực 10/10, chiều cao 1m73',
      LyLichDat: true,
      LyLichMoTa: 'Đủ tiêu chuẩn chính trị theo quy định Bộ Quốc phòng',
      CheckedDocIds: allDocIds,
      GhiChu: `Tiếp nhận theo lô ký số (${dispatchNo})`,
    },
    {
      HoTen: 'Phạm Minh Châu',
      NgaySinh: '2008-07-08',
      GioiTinh: 'Nu',
      Vung: vungDefault,
      MaDot: maDot,
      MaDV: maDV,
      SoCongVan: dispatchNo,
      ToHop: 'A01',
      CCCD: `00130882${suffix}02`,
      DiaChi: `Phường Quang Trung, địa bàn ${tenDV}`,
      SucKhoeDat: true,
      SucKhoeMoTa: 'Loại 1 — Đạt chuẩn nữ quân nhân',
      LyLichDat: true,
      LyLichMoTa: 'Lý lịch gia đình 3 đời rõ ràng, đạt chuẩn',
      CheckedDocIds: allDocIds,
      GhiChu: `Tiếp nhận theo lô ký số (${dispatchNo})`,
    },
    {
      HoTen: 'Lê Văn Hoàng',
      NgaySinh: '2008-05-11',
      GioiTinh: 'Nam',
      Vung: vungDefault,
      MaDot: maDot,
      MaDV: maDV,
      SoCongVan: dispatchNo,
      ToHop: 'A00',
      CCCD: `00120883${suffix}03`,
      DiaChi: `Xã Tân Lập, địa bàn ${tenDV}`,
      SucKhoeDat: true,
      SucKhoeMoTa: 'Loại 2 — Đạt yêu cầu khối kỹ thuật',
      LyLichDat: true,
      LyLichMoTa: 'Đã xác minh cấp xã/phường',
      CheckedDocIds: ['PHIEU_DK', 'SUC_KHOE', 'LY_LICH'], // Thiếu Học bạ & Giấy khai sinh/ảnh
      GhiChu: `Thiếu bản sao học bạ THPT công chứng và ảnh 4x6 (${dispatchNo})`,
    },
    {
      HoTen: 'Vũ Quang Huy',
      NgaySinh: '2008-09-24',
      GioiTinh: 'Nam',
      Vung: vungDefault,
      MaDot: maDot,
      MaDV: maDV,
      SoCongVan: dispatchNo,
      ToHop: 'A00',
      CCCD: `00120884${suffix}04`,
      DiaChi: `Thị trấn Thắng, địa bàn ${tenDV}`,
      SucKhoeDat: false,
      SucKhoeMoTa: 'Loại 3 — Cận thị 4.0 đi-ốp, vượt giới hạn cho phép',
      LyLichDat: true,
      LyLichMoTa: 'Bình thường',
      CheckedDocIds: allDocIds,
      GhiChu: `Không đạt tiêu chuẩn sức khỏe sơ tuyển (${dispatchNo})`,
    },
    {
      HoTen: 'Đỗ Hải Đăng',
      NgaySinh: '2008-11-03',
      GioiTinh: 'Nam',
      Vung: vungDefault,
      MaDot: maDot,
      MaDV: maDV,
      SoCongVan: dispatchNo,
      ToHop: 'D01', // Tổ hợp không thuộc khối kỹ thuật để kiểm thử quy tắc
      CCCD: `00120885${suffix}05`,
      DiaChi: `Phường Hòa Bình, địa bàn ${tenDV}`,
      SucKhoeDat: true,
      SucKhoeMoTa: 'Loại 1 — Đạt chuẩn',
      LyLichDat: true,
      LyLichMoTa: 'Đủ điều kiện chính trị',
      CheckedDocIds: allDocIds,
      GhiChu: `Sai tổ hợp xét tuyển D01 (${dispatchNo})`,
    },
  ];

  const fileName = `HS_SoTuyen_${maDV}_${maDot}_Lo${suffix}.signed.json`;
  const signatureDigest = sha256Hex(`${fileName}|${dispatchNo}|${records.length}`);

  return {
    fileName,
    signerOrg: tenDV,
    certSerial: `PKI-TSQS-${maDV}-2026-88A${suffix}`,
    signedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    signatureDigest,
    records,
  };
}
