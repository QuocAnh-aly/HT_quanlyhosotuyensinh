import type { DatabaseState, TrangThaiHoSo } from '../types/schema';
import { LABELS_GIOITINH, LABELS_VUNG } from '../types/schema';

export type DssAlertLevel = 'NORMAL' | 'WARNING' | 'CRITICAL';

export interface Dss1UnitDeviationRow {
  MaDV: string;
  TenDV: string;
  Tinh: string;
  HanGui: string;
  keHoach: number;
  thucTe: number;
  chenhLech: number;
  /** Deviation ratio: (thucTe - keHoach) / keHoach, e.g. -0.175 for -17.5% */
  doLechRatio: number;
  /** Percentage rounded to 1 decimal, e.g. -17.5 */
  doLechPercent: number;
  alertLevel: DssAlertLevel;
  statusLabel: string;
}

export interface Dss2OverdueRecord {
  MaHS: string;
  MaTS: string;
  HoTen: string;
  MaDV: string;
  TenDV: string;
  TrangThai: Extract<TrangThaiHoSo, 'DA_NHAN' | 'CHO_BO_SUNG'>;
  NgayNhan: string;
  hanXuLy: string;
  soNgayQuaHan: number;
  lyDoCanhBao: string;
  giayToThieu: string[];
}

export interface Dss3SourceRatioRow {
  /** Nhóm xét tuyển Vùng – Giới tính */
  MaNhom: string;
  TenNhom: string;
  chiTieu: number;
  soHoSoDuDkXet: number;
  tyLeNguonTuyen: number;
  isLowSourceAlert: boolean;
  khuyenNghi: string;
}

export interface Dss5ReserveSuggestionRow {
  /** Nhóm xét tuyển Vùng – Giới tính */
  MaNhom: string;
  TenNhom: string;
  chiTieu: number;
  duKienDenNhapHoc: number;
  duBiCanChuanBi: number;
  duBiHienCo: number;
  thieuDuBi: number;
}

export interface Dss6EnrollmentProgressRow {
  /** Nhóm xét tuyển Vùng – Giới tính */
  MaNhom: string;
  TenNhom: string;
  chiTieu: number;
  daNhapHoc: number;
  choPhucTra: number;
  trungTuyenChoDen: number;
  chiTieuConTrong: number;
  tyLeNhapHocPercent: number;
}

export interface DssCommandCenterReport {
  maDot: string;
  referenceDate: string;
  predictedAttendanceRate: number;
  dss1Mode: 'REPORT_SAMPLE' | 'LIVE_DB';
  dss1Rows: Dss1UnitDeviationRow[];
  dss1Totals: {
    keHoach: number;
    thucTe: number;
    doLechPercent: number;
    warningCount: number;
    criticalCount: number;
  };
  dss2Overdue: Dss2OverdueRecord[];
  dss3SourceRatios: Dss3SourceRatioRow[];
  dss3AlertCount: number;
  dss5Suggestions: Dss5ReserveSuggestionRow[];
  dss5TotalReserveNeeded: number;
  dss6Progress: Dss6EnrollmentProgressRow[];
  dss6Totals: {
    chiTieu: number;
    daNhapHoc: number;
    choPhucTra: number;
    chiTieuConTrong: number;
  };
}

/**
 * Report-aligned baseline figures for DSS1 (matching thesis report Table:
 * Ban TSQS tỉnh A: KH 120, TT 118 -> -1.7% Bình thường;
 * Ban TSQS tỉnh B: KH 80, TT 66 -> -17.5% Vàng;
 * Trung đoàn C: KH 40, TT 22 -> -45.0% Đỏ).
 */
export const DSS1_REPORT_BASELINE: Record<string, { keHoach: number; thucTe: number }> = {
  DV_A: { keHoach: 120, thucTe: 118 },
  DV_B: { keHoach: 80, thucTe: 66 },
  DV_C: { keHoach: 40, thucTe: 22 },
};

export const DSS2_DA_NHAN_LIMIT_DAYS = 3;
export const DSS2_CHO_BO_SUNG_LIMIT_DAYS = 5;
export const DSS3_MIN_SOURCE_RATIO = 1.5;

const QUALIFIED_FOR_SELECTION = new Set<TrangThaiHoSo>([
  'DU_DK_XET',
  'TRUNG_TUYEN',
  'DU_BI',
  'KHONG_TRUNG_TUYEN',
  'CHO_PHUC_TRA',
  'DA_NHAP_HOC',
  'KHONG_NHAP_HOC',
]);

/**
 * Classifies DSS1 deviation ratio:
 * - Red (CRITICAL): deviation <= -25% (-0.25)
 * - Yellow (WARNING): -25% < deviation <= -10% (-0.10)
 * - Green (NORMAL): deviation > -10%
 */
export function classifyDss1Deviation(doLechRatio: number): {
  alertLevel: DssAlertLevel;
  statusLabel: string;
} {
  if (doLechRatio <= -0.25) {
    return { alertLevel: 'CRITICAL', statusLabel: 'Cảnh báo Đỏ (Chậm nghiêm trọng)' };
  }
  if (doLechRatio <= -0.1) {
    return { alertLevel: 'WARNING', statusLabel: 'Cảnh báo Vàng (Chậm tiến độ)' };
  }
  return { alertLevel: 'NORMAL', statusLabel: 'Bình thường (Đạt tiến độ)' };
}

/**
 * Pure DSS5 formula: ceil(ChiTieu * (1 - p) * 1.2)
 */
export function computeReserveNeeded(chiTieu: number, attendanceRateP: number): number {
  const safeP = Math.max(0, Math.min(1, attendanceRateP));
  if (chiTieu <= 0 || safeP >= 1) return 0;
  // Avoid IEEE-754 floating point artifacts like 0.15 * 1.2 = 0.18000000000000002
  const raw = Number((chiTieu * (1 - safeP) * 1.2).toFixed(6));
  return Math.ceil(raw);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const start = Date.parse(`${fromIso}T00:00:00Z`);
  const end = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.floor((end - start) / (1000 * 60 * 60 * 24));
}

function addDaysIso(fromIso: string, days: number): string {
  const ts = Date.parse(`${fromIso}T00:00:00Z`);
  if (Number.isNaN(ts)) return fromIso;
  const dt = new Date(ts + days * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function computeDssCommandCenter(
  db: DatabaseState,
  maDot: string,
  options: {
    dss1Mode?: 'REPORT_SAMPLE' | 'LIVE_DB';
    predictedAttendanceRate?: number;
    referenceDate?: string;
  } = {}
): DssCommandCenterReport {
  const dss1Mode = options.dss1Mode ?? 'REPORT_SAMPLE';
  const predictedAttendanceRate = Math.max(
    0.5,
    Math.min(1, options.predictedAttendanceRate ?? 0.85)
  );
  const referenceDate = options.referenceDate ?? '2026-05-02';

  const dotHosos = db.HOSO.filter((h) => h.MaDot === maDot);
  const dotChiTieus = db.CHITIEU.filter((c) => c.MaDot === maDot);
  const tsMap = new Map(db.THISINH_CB.map((t) => [t.MaTS, t]));
  const dvMap = new Map(db.DONVI_ST.map((d) => [d.MaDV, d]));

  // DSS1: Kế hoạch vs Thực tế theo Đơn vị Sơ tuyển
  const dss1Rows: Dss1UnitDeviationRow[] = db.DONVI_ST.map((dv) => {
    const plan = db.KEHOACH_TIEPNHAN.find((k) => k.MaDot === maDot && k.MaDV === dv.MaDV);
    const liveActual = dotHosos.filter((h) => h.MaDV === dv.MaDV).length;
    const baseline = DSS1_REPORT_BASELINE[dv.MaDV];

    const keHoach =
      dss1Mode === 'REPORT_SAMPLE' && baseline
        ? baseline.keHoach
        : plan?.SoHoSoDuKien ?? 0;
    const thucTe =
      dss1Mode === 'REPORT_SAMPLE' && baseline ? baseline.thucTe : liveActual;

    const chenhLech = thucTe - keHoach;
    const doLechRatio = keHoach > 0 ? chenhLech / keHoach : 0;
    const doLechPercent = Math.round(doLechRatio * 1000) / 10;
    const { alertLevel, statusLabel } = classifyDss1Deviation(doLechRatio);

    return {
      MaDV: dv.MaDV,
      TenDV: dv.TenDV,
      Tinh: dv.Tinh,
      HanGui: plan?.HanGui ?? '2026-05-15',
      keHoach,
      thucTe,
      chenhLech,
      doLechRatio,
      doLechPercent,
      alertLevel,
      statusLabel,
    };
  });

  const totalKH = dss1Rows.reduce((s, r) => s + r.keHoach, 0);
  const totalTT = dss1Rows.reduce((s, r) => s + r.thucTe, 0);
  const totalRatio = totalKH > 0 ? (totalTT - totalKH) / totalKH : 0;

  // DSS2: Hồ sơ DA_NHAN quá 3 ngày hoặc CHO_BO_SUNG quá hạn (5 ngày)
  const dss2Overdue: Dss2OverdueRecord[] = [];
  for (const hs of dotHosos) {
    if (hs.TrangThai !== 'DA_NHAN' && hs.TrangThai !== 'CHO_BO_SUNG') continue;
    const ts = tsMap.get(hs.MaTS);
    const dv = dvMap.get(hs.MaDV);
    const elapsedDays = diffDaysIso(hs.NgayNhan, referenceDate);

    if (hs.TrangThai === 'DA_NHAN' && elapsedDays > DSS2_DA_NHAN_LIMIT_DAYS) {
      dss2Overdue.push({
        MaHS: hs.MaHS,
        MaTS: hs.MaTS,
        HoTen: ts?.HoTen ?? hs.MaTS,
        MaDV: hs.MaDV,
        TenDV: dv?.TenDV ?? hs.MaDV,
        TrangThai: 'DA_NHAN',
        NgayNhan: hs.NgayNhan,
        hanXuLy: addDaysIso(hs.NgayNhan, DSS2_DA_NHAN_LIMIT_DAYS),
        soNgayQuaHan: elapsedDays - DSS2_DA_NHAN_LIMIT_DAYS,
        lyDoCanhBao: `Tồn đọng DA_NHAN ${elapsedDays} ngày (quá hạn chuẩn ${DSS2_DA_NHAN_LIMIT_DAYS} ngày chưa kiểm tra phân loại)`,
        giayToThieu: hs.GiayToThieu ?? [],
      });
    } else if (hs.TrangThai === 'CHO_BO_SUNG' && elapsedDays > DSS2_CHO_BO_SUNG_LIMIT_DAYS) {
      dss2Overdue.push({
        MaHS: hs.MaHS,
        MaTS: hs.MaTS,
        HoTen: ts?.HoTen ?? hs.MaTS,
        MaDV: hs.MaDV,
        TenDV: dv?.TenDV ?? hs.MaDV,
        TrangThai: 'CHO_BO_SUNG',
        NgayNhan: hs.NgayNhan,
        hanXuLy: addDaysIso(hs.NgayNhan, DSS2_CHO_BO_SUNG_LIMIT_DAYS),
        soNgayQuaHan: elapsedDays - DSS2_CHO_BO_SUNG_LIMIT_DAYS,
        lyDoCanhBao: `Quá hạn bổ sung giấy tờ ${elapsedDays - DSS2_CHO_BO_SUNG_LIMIT_DAYS} ngày (hạn ${DSS2_CHO_BO_SUNG_LIMIT_DAYS} ngày kể từ ${hs.NgayNhan})`,
        giayToThieu: hs.GiayToThieu ?? [],
      });
    }
  }
  dss2Overdue.sort((a, b) => b.soNgayQuaHan - a.soNgayQuaHan);

  // Nhóm xét tuyển: chỉ tiêu chung của học viện theo Vùng – Giới tính
  const groups = dotChiTieus.map((ct) => ({
    MaNhom: `${ct.Vung}|${ct.GioiTinh}`,
    TenNhom: `${LABELS_GIOITINH[ct.GioiTinh]} – ${LABELS_VUNG[ct.Vung]}`,
    chiTieu: ct.SoChiTieu,
    hosos: dotHosos.filter((h) => {
      const ts = tsMap.get(h.MaTS);
      return ts?.Vung === ct.Vung && ts.GioiTinh === ct.GioiTinh;
    }),
  }));

  // DSS3: Tỷ lệ nguồn tuyển = Số hồ sơ đủ ĐK xét / Chỉ tiêu theo từng nhóm (đỏ nếu < 1.5)
  const dss3SourceRatios: Dss3SourceRatioRow[] = groups.map((ng) => {
    const chiTieu = ng.chiTieu;
    const soHoSoDuDkXet = ng.hosos.filter((h) => QUALIFIED_FOR_SELECTION.has(h.TrangThai)).length;
    const tyLe = chiTieu > 0 ? Math.round((soHoSoDuDkXet / chiTieu) * 100) / 100 : 0;
    const isLowSourceAlert = chiTieu > 0 && tyLe < DSS3_MIN_SOURCE_RATIO;

    return {
      MaNhom: ng.MaNhom,
      TenNhom: ng.TenNhom,
      chiTieu,
      soHoSoDuDkXet,
      tyLeNguonTuyen: tyLe,
      isLowSourceAlert,
      khuyenNghi: isLowSourceAlert
        ? `Cảnh báo thiếu nguồn (< ${DSS3_MIN_SOURCE_RATIO.toFixed(1)}): Đôn đốc Ban TSQS đẩy nhanh hoàn thiện hồ sơ HOP_LE / CHO_BO_SUNG.`
        : 'Nguồn tuyển đạt ngưỡng an toàn để xét tuyển cạnh tranh.',
    };
  });

  // DSS5: Đề xuất số lượng thí sinh dự bị = ceil(Chỉ tiêu * (1 - p) * 1.2)
  const dss5Suggestions: Dss5ReserveSuggestionRow[] = groups.map((ng) => {
    const chiTieu = ng.chiTieu;
    const duKienDenNhapHoc = Math.floor(chiTieu * predictedAttendanceRate);
    const duBiCanChuanBi = computeReserveNeeded(chiTieu, predictedAttendanceRate);
    const duBiHienCo = ng.hosos.filter((h) => h.TrangThai === 'DU_BI').length;
    const thieuDuBi = Math.max(0, duBiCanChuanBi - duBiHienCo);

    return {
      MaNhom: ng.MaNhom,
      TenNhom: ng.TenNhom,
      chiTieu,
      duKienDenNhapHoc,
      duBiCanChuanBi,
      duBiHienCo,
      thieuDuBi,
    };
  });

  // DSS6: Tiến độ nhập học thời gian thực (Đã nhập học vs Chỉ tiêu còn trống theo từng nhóm)
  const dss6Progress: Dss6EnrollmentProgressRow[] = groups.map((ng) => {
    const chiTieu = ng.chiTieu;
    const ngHosos = ng.hosos;
    const daNhapHoc = ngHosos.filter((h) => h.TrangThai === 'DA_NHAP_HOC').length;
    const choPhucTra = ngHosos.filter((h) => h.TrangThai === 'CHO_PHUC_TRA').length;
    const trungTuyenChoDen = ngHosos.filter((h) => h.TrangThai === 'TRUNG_TUYEN').length;
    const chiTieuConTrong = Math.max(0, chiTieu - daNhapHoc);
    const tyLeNhapHocPercent =
      chiTieu > 0 ? Math.round((daNhapHoc / chiTieu) * 1000) / 10 : 0;

    return {
      MaNhom: ng.MaNhom,
      TenNhom: ng.TenNhom,
      chiTieu,
      daNhapHoc,
      choPhucTra,
      trungTuyenChoDen,
      chiTieuConTrong,
      tyLeNhapHocPercent,
    };
  });

  return {
    maDot,
    referenceDate,
    predictedAttendanceRate,
    dss1Mode,
    dss1Rows,
    dss1Totals: {
      keHoach: totalKH,
      thucTe: totalTT,
      doLechPercent: Math.round(totalRatio * 1000) / 10,
      warningCount: dss1Rows.filter((r) => r.alertLevel === 'WARNING').length,
      criticalCount: dss1Rows.filter((r) => r.alertLevel === 'CRITICAL').length,
    },
    dss2Overdue,
    dss3SourceRatios,
    dss3AlertCount: dss3SourceRatios.filter((r) => r.isLowSourceAlert).length,
    dss5Suggestions,
    dss5TotalReserveNeeded: dss5Suggestions.reduce((s, r) => s + r.duBiCanChuanBi, 0),
    dss6Progress,
    dss6Totals: {
      chiTieu: dss6Progress.reduce((s, r) => s + r.chiTieu, 0),
      daNhapHoc: dss6Progress.reduce((s, r) => s + r.daNhapHoc, 0),
      choPhucTra: dss6Progress.reduce((s, r) => s + r.choPhucTra, 0),
      chiTieuConTrong: dss6Progress.reduce((s, r) => s + r.chiTieuConTrong, 0),
    },
  };
}
