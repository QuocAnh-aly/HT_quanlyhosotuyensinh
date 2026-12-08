import type {
  CHITIEU,
  DIEMCHUAN,
  DatabaseState,
  GioiTinh,
  HOSO,
  KetQuaKiemTra,
  NHAPHOC,
  THISINH_CB,
  TieuChiPhu,
  TrangThaiDiemChuan,
  TrangThaiHoSo,
  TrangThaiNhapHoc,
  VungTuyenSinh,
} from '../types/schema';

/** Kém điểm chuẩn không quá mức này thì vào danh sách dự bị */
export const RESERVE_SCORE_MARGIN = 0.5;

const EPS = 0.0001;

export type KetQuaDuKien = 'TRUNG_TUYEN' | 'DU_BI' | 'KHONG_TRUNG_TUYEN';

export interface QuotaGroupCandidate {
  MaHS: string;
  MaTS: string;
  HoTen: string;
  NgaySinh: string;
  GioiTinh: GioiTinh;
  Vung: VungTuyenSinh;
  MaDV: string;
  ToHop: string;
  DiemXetTuyen: number;
  DiemToan: number | null;
  TongDiemThi: number | null;
  TrangThaiHienTai: TrangThaiHoSo;
  projectedStatus: KetQuaDuKien;
  /** Bằng điểm chuẩn và nhóm bằng điểm vượt số chỗ còn lại */
  isTiedAtCutoff: boolean;
  /** Thứ hạng theo tiêu chí phụ trong nhóm bằng điểm (1 = cao nhất) */
  tieRank: number | null;
  /** Vẫn bằng nhau sau tiêu chí phụ và vượt chỉ tiêu: HĐTS quyết định */
  needsCouncilDecision: boolean;
  rank: number;
}

export interface QuotaGroupEvaluation {
  groupKey: string;
  MaDot: string;
  Vung: VungTuyenSinh;
  GioiTinh: GioiTinh;
  SoChiTieu: number;
  DiemChuanApDung: number;
  DiemChuanDeXuatTuDong: number;
  TrangThaiDiemChuan: TrangThaiDiemChuan;
  TieuChiPhu: TieuChiPhu;
  candidates: QuotaGroupCandidate[];
  admittedCount: number;
  /** Số thí sinh bằng điểm chuẩn (khi có tranh chấp chỗ) */
  tiedAtCutoffCount: number;
  /** Số chỗ còn lại cho nhóm bằng điểm */
  slotsForTied: number;
  /** Có tranh chấp bằng điểm ở vị trí cắt (phải dùng tiêu chí phụ) */
  hasTieBreakerIssue: boolean;
  /** Tiêu chí phụ không phân định được hoặc chọn "lấy hết": vượt chỉ tiêu */
  needsCouncilDecision: boolean;
  reserveCount: number;
  failedCount: number;
  fillRate: number;
}

export interface CutoffSimulationRow {
  MaDot: string;
  Vung: VungTuyenSinh;
  GioiTinh: GioiTinh;
  SoChiTieu: number;
  SoHoSoDuDieuKien: number;
  DiemChuanDeXuat: number;
  SoTrungTuyenDuKien: number;
  SoBangDiemNguong: number;
  CanTieuChiPhu: boolean;
  SoDuBiDuKien: number;
  TyLeDatChiTieu: number;
  TrangThaiHienTai: TrangThaiDiemChuan;
  DiemChuanDaLuu: number | null;
}

export interface CutoffPlan {
  slot: 1 | 2 | 3;
  tenPhuongAn: string;
  maDot: string;
  createdAt: string;
  createdBy: string;
  ghiChu: string;
  trangThai: TrangThaiDiemChuan;
  /** Tiêu chí phụ áp dụng khi bằng điểm */
  tieuChiPhu?: TieuChiPhu;
  /** Key: `${Vung}|${GioiTinh}` -> điểm chuẩn */
  cutoffs: Record<string, number>;
}

const ELIGIBLE_FOR_SELECTION = new Set<HOSO['TrangThai']>([
  'HOP_LE',
  'DU_DK_XET',
  'TRUNG_TUYEN',
  'DU_BI',
  'KHONG_TRUNG_TUYEN',
  'CHO_PHUC_TRA',
  'DA_NHAP_HOC',
  'KHONG_NHAP_HOC',
]);

const ADMITTED_FAMILY = new Set<HOSO['TrangThai']>([
  'TRUNG_TUYEN',
  'CHO_PHUC_TRA',
  'DA_NHAP_HOC',
]);

/** Nhóm xét tuyển: một điểm chuẩn chung của học viện cho mỗi Vùng – Giới tính */
export function makeQuotaKey(vung: VungTuyenSinh, gioiTinh: GioiTinh): string {
  return `${vung}|${gioiTinh}`;
}

/** Điểm chuẩn đề xuất: điểm của thí sinh ở vị trí bằng chỉ tiêu. */
export function computeAutoProposedCutoff(sortedScoresDesc: number[], quota: number): number {
  if (sortedScoresDesc.length === 0) return 24.0;
  const idx = Math.min(Math.max(1, quota), sortedScoresDesc.length) - 1;
  return Number(sortedScoresDesc[idx].toFixed(2));
}

/** Khóa so sánh theo tiêu chí phụ (giống sp_DuyetDiemChuan): thiếu điểm thi tính là 0 */
function tieKeys(c: { DiemToan: number | null; TongDiemThi: number | null }, tcp: TieuChiPhu): [number, number] {
  const toan = c.DiemToan ?? 0;
  const tong = c.TongDiemThi ?? 0;
  return tcp === 'TONG' ? [tong, toan] : [toan, tong];
}

/**
 * Xét một nhóm Vùng – Giới tính với một mức điểm chuẩn:
 * trên điểm chuẩn thì trúng tuyển; bằng điểm chuẩn mà vượt chỉ tiêu thì xếp theo tiêu chí phụ;
 * kém không quá 0,5 điểm thì dự bị. Cùng quy tắc với sp_DuyetDiemChuan.
 */
export function evaluateQuotaGroupSelection(
  chiTieu: CHITIEU,
  hosos: HOSO[],
  thisinhs: THISINH_CB[],
  existingDiemChuans: DIEMCHUAN[],
  cutoffOverride?: number,
  tieuChiPhu?: TieuChiPhu
): QuotaGroupEvaluation {
  const tsMap = new Map(thisinhs.map((t) => [t.MaTS, t]));
  const existing = existingDiemChuans.find(
    (d) => d.MaDot === chiTieu.MaDot && d.Vung === chiTieu.Vung && d.GioiTinh === chiTieu.GioiTinh
  );
  const tcp: TieuChiPhu = tieuChiPhu ?? existing?.TieuChiPhu ?? 'TOAN';

  const matching = hosos
    .filter((hs) => {
      if (hs.MaDot !== chiTieu.MaDot || hs.TrangThai !== 'DU_DK_XET') return false;
      const ts = tsMap.get(hs.MaTS);
      return !!ts && ts.Vung === chiTieu.Vung && ts.GioiTinh === chiTieu.GioiTinh;
    })
    // chưa có điểm (chưa nạp tệp điểm) thì chưa đưa vào xếp hạng
    .flatMap((hs) =>
      hs.DiemXetTuyen === null
        ? []
        : [{ ...hs, DiemXetTuyen: hs.DiemXetTuyen, DiemToan: hs.DiemToan ?? null, TongDiemThi: hs.TongDiemThi ?? null }]
    )
    .sort((a, b) => {
      if (b.DiemXetTuyen !== a.DiemXetTuyen) return b.DiemXetTuyen - a.DiemXetTuyen;
      const [a1, a2] = tieKeys(a, tcp);
      const [b1, b2] = tieKeys(b, tcp);
      if (b1 !== a1) return b1 - a1;
      if (b2 !== a2) return b2 - a2;
      return a.MaHS.localeCompare(b.MaHS);
    });

  const autoCutoff = computeAutoProposedCutoff(
    matching.map((h) => h.DiemXetTuyen),
    chiTieu.SoChiTieu
  );
  const appliedCutoff =
    cutoffOverride !== undefined && !Number.isNaN(cutoffOverride)
      ? Number(cutoffOverride.toFixed(2))
      : existing
        ? Number(existing.DiemChuan.toFixed(2))
        : autoCutoff;

  const isTied = (d: number) => Math.abs(d - appliedCutoff) < EPS;
  const above = matching.filter((h) => h.DiemXetTuyen > appliedCutoff + EPS).length;
  const tied = matching.filter((h) => isTied(h.DiemXetTuyen));
  const slotsForTied = Math.max(0, chiTieu.SoChiTieu - above);
  const hasTieBreakerIssue = tied.length >= 2 && tied.length > slotsForTied;

  // RANK() theo tiêu chí phụ trong nhóm bằng điểm
  const tieRankOf = new Map<string, number>();
  for (const h of tied) {
    const [k1, k2] = tieKeys(h, tcp);
    const better = tied.filter((o) => {
      const [o1, o2] = tieKeys(o, tcp);
      return o1 > k1 || (o1 === k1 && o2 > k2);
    }).length;
    tieRankOf.set(h.MaHS, better + 1);
  }
  const tiedAdmitted = tied.filter((h) => tcp === 'LAY_CA' || (tieRankOf.get(h.MaHS) ?? 1) <= slotsForTied);
  const needsCouncilDecision = tiedAdmitted.length > slotsForTied;
  const maxAdmittedTieRank = Math.max(0, ...tiedAdmitted.map((h) => tieRankOf.get(h.MaHS) ?? 0));

  let admittedCount = 0;
  let reserveCount = 0;
  let failedCount = 0;

  const candidates: QuotaGroupCandidate[] = matching.map((hs, index) => {
    const ts = tsMap.get(hs.MaTS)!;
    const tieRank = tieRankOf.get(hs.MaHS) ?? null;
    let projectedStatus: KetQuaDuKien;
    if (hs.DiemXetTuyen > appliedCutoff + EPS) projectedStatus = 'TRUNG_TUYEN';
    else if (tieRank !== null && (tcp === 'LAY_CA' || tieRank <= slotsForTied)) projectedStatus = 'TRUNG_TUYEN';
    else if (hs.DiemXetTuyen >= Number((appliedCutoff - RESERVE_SCORE_MARGIN).toFixed(2)) - EPS) projectedStatus = 'DU_BI';
    else projectedStatus = 'KHONG_TRUNG_TUYEN';

    if (projectedStatus === 'TRUNG_TUYEN') admittedCount += 1;
    else if (projectedStatus === 'DU_BI') reserveCount += 1;
    else failedCount += 1;

    return {
      MaHS: hs.MaHS,
      MaTS: hs.MaTS,
      HoTen: ts.HoTen,
      NgaySinh: ts.NgaySinh,
      GioiTinh: ts.GioiTinh,
      Vung: ts.Vung,
      MaDV: hs.MaDV,
      ToHop: hs.ToHop,
      DiemXetTuyen: hs.DiemXetTuyen,
      DiemToan: hs.DiemToan,
      TongDiemThi: hs.TongDiemThi,
      TrangThaiHienTai: hs.TrangThai,
      projectedStatus,
      isTiedAtCutoff: hasTieBreakerIssue && tieRank !== null,
      tieRank: hasTieBreakerIssue ? tieRank : null,
      needsCouncilDecision:
        needsCouncilDecision &&
        projectedStatus === 'TRUNG_TUYEN' &&
        tieRank !== null &&
        (tcp === 'LAY_CA' || tieRank === maxAdmittedTieRank),
      rank: index + 1,
    };
  });

  const fillRate =
    chiTieu.SoChiTieu > 0 ? Math.round((admittedCount / chiTieu.SoChiTieu) * 1000) / 10 : 0;

  return {
    groupKey: makeQuotaKey(chiTieu.Vung, chiTieu.GioiTinh),
    MaDot: chiTieu.MaDot,
    Vung: chiTieu.Vung,
    GioiTinh: chiTieu.GioiTinh,
    SoChiTieu: chiTieu.SoChiTieu,
    DiemChuanApDung: appliedCutoff,
    DiemChuanDeXuatTuDong: autoCutoff,
    TrangThaiDiemChuan: existing ? existing.TrangThai : 'DU_KIEN',
    TieuChiPhu: tcp,
    candidates,
    admittedCount,
    tiedAtCutoffCount: hasTieBreakerIssue ? tied.length : 0,
    slotsForTied,
    hasTieBreakerIssue,
    needsCouncilDecision,
    reserveCount,
    failedCount,
    fillRate,
  };
}

/**
 * Tổng hợp kết quả mô phỏng cho mọi nhóm Vùng – Giới tính của một đợt.
 * overrides: khóa `${Vung}|${GioiTinh}` -> điểm chuẩn thử.
 */
export function simulateCutoffScores(
  chitieus: CHITIEU[],
  hosos: HOSO[],
  thisinhs: THISINH_CB[],
  existingDiemChuans: DIEMCHUAN[],
  maDot: string,
  overrides: Record<string, number> = {},
  tieuChiPhu?: TieuChiPhu
): CutoffSimulationRow[] {
  const existingMap = new Map(
    existingDiemChuans.filter((d) => d.MaDot === maDot).map((d) => [makeQuotaKey(d.Vung, d.GioiTinh), d])
  );

  return chitieus
    .filter((ct) => ct.MaDot === maDot)
    .map((ct) => {
      const key = makeQuotaKey(ct.Vung, ct.GioiTinh);
      const evalGroup = evaluateQuotaGroupSelection(ct, hosos, thisinhs, existingDiemChuans, overrides[key], tieuChiPhu);
      const existing = existingMap.get(key);
      return {
        MaDot: ct.MaDot,
        Vung: ct.Vung,
        GioiTinh: ct.GioiTinh,
        SoChiTieu: ct.SoChiTieu,
        SoHoSoDuDieuKien: evalGroup.candidates.length,
        DiemChuanDeXuat: evalGroup.DiemChuanApDung,
        SoTrungTuyenDuKien: evalGroup.admittedCount,
        SoBangDiemNguong: evalGroup.tiedAtCutoffCount,
        CanTieuChiPhu: evalGroup.hasTieBreakerIssue,
        SoDuBiDuKien: evalGroup.reserveCount,
        TyLeDatChiTieu: evalGroup.fillRate,
        TrangThaiHienTai: existing ? existing.TrangThai : 'DU_KIEN',
        DiemChuanDaLuu: existing ? existing.DiemChuan : null,
      };
    });
}

/**
 * Applies approved cutoff scores (DA_DUYET) to DU_DK_XET / selection-stage HOSO rows
 * and seeds missing NHAPHOC records for newly TRUNG_TUYEN candidates.
 */
export function applyApprovedCutoffs(
  hosos: HOSO[],
  thisinhs: THISINH_CB[],
  approvedCutoffs: DIEMCHUAN[],
  existingNhapHocs: NHAPHOC[],
  maDot: string
): {
  updatedHosos: HOSO[];
  updatedNhapHocs: NHAPHOC[];
  admittedMaHS: string[];
  reserveMaHS: string[];
  failedMaHS: string[];
} {
  const tsMap = new Map(thisinhs.map((t) => [t.MaTS, t]));
  const cutoffMap = new Map(
    approvedCutoffs
      .filter((dc) => dc.MaDot === maDot && dc.TrangThai === 'DA_DUYET')
      .map((dc) => [makeQuotaKey(dc.Vung, dc.GioiTinh), dc.DiemChuan])
  );

  const admittedMaHS: string[] = [];
  const reserveMaHS: string[] = [];
  const failedMaHS: string[] = [];

  const updatedHosos = hosos.map((hs) => {
    if (
      hs.MaDot !== maDot ||
      !['DU_DK_XET', 'TRUNG_TUYEN', 'DU_BI', 'KHONG_TRUNG_TUYEN'].includes(hs.TrangThai)
    ) {
      if (hs.MaDot === maDot && ADMITTED_FAMILY.has(hs.TrangThai)) {
        admittedMaHS.push(hs.MaHS);
      }
      return hs;
    }

    const ts = tsMap.get(hs.MaTS);
    if (!ts) return hs;
    const cutoff = cutoffMap.get(makeQuotaKey(ts.Vung, ts.GioiTinh));
    const diem = hs.DiemXetTuyen;
    if (cutoff === undefined || diem === null) return hs;

    if (diem >= cutoff) {
      admittedMaHS.push(hs.MaHS);
      return { ...hs, TrangThai: 'TRUNG_TUYEN' as const };
    }
    if (diem >= Number((cutoff - RESERVE_SCORE_MARGIN).toFixed(2))) {
      reserveMaHS.push(hs.MaHS);
      return { ...hs, TrangThai: 'DU_BI' as const };
    }
    failedMaHS.push(hs.MaHS);
    return { ...hs, TrangThai: 'KHONG_TRUNG_TUYEN' as const };
  });

  const existingNHSet = new Set(existingNhapHocs.map((n) => n.MaHS));
  const nextNhapHocs = [...existingNhapHocs];
  for (const maHS of admittedMaHS) {
    if (!existingNHSet.has(maHS)) {
      nextNhapHocs.push({
        MaHS: maHS,
        NgayDen: '',
        KetQuaHoSoGoc: 'ChuaKiemTra',
        KetQuaThamTra: 'ChuaKiemTra',
        KetQuaPhucTra: 'ChuaKiemTra',
        TrangThai: 'ChoDen',
      });
    }
  }

  return {
    updatedHosos,
    updatedNhapHocs: nextNhapHocs,
    admittedMaHS,
    reserveMaHS,
    failedMaHS,
  };
}

/**
 * Pure rule engine deriving both NHAPHOC.TrangThai and HOSO.TrangThai
 * from the 3 Enrollment Boards (Ban Tiếp nhận, Ban Thẩm tra, Ban Khám phúc tra)
 * plus the "Quá hạn không đến" action.
 */
export function deriveEnrollmentOutcome(input: {
  KetQuaHoSoGoc: KetQuaKiemTra;
  KetQuaThamTra: KetQuaKiemTra;
  KetQuaPhucTra: KetQuaKiemTra;
  isNoShow?: boolean;
}): {
  nhapHocStatus: TrangThaiNhapHoc;
  hoSoStatus: Extract<TrangThaiHoSo, 'TRUNG_TUYEN' | 'CHO_PHUC_TRA' | 'DA_NHAP_HOC' | 'KHONG_NHAP_HOC'>;
  reason: string;
} {
  if (input.isNoShow) {
    return {
      nhapHocStatus: 'KhongDuDieuKien',
      hoSoStatus: 'KHONG_NHAP_HOC',
      reason: 'Thí sinh quá hạn tập trung không đến làm thủ tục nhập học -> KHONG_NHAP_HOC.',
    };
  }

  if (
    input.KetQuaHoSoGoc === 'KhongDat' ||
    input.KetQuaThamTra === 'KhongDat' ||
    input.KetQuaPhucTra === 'KhongDat'
  ) {
    const failedBoards: string[] = [];
    if (input.KetQuaHoSoGoc === 'KhongDat') failedBoards.push('Hồ sơ gốc');
    if (input.KetQuaThamTra === 'KhongDat') failedBoards.push('Thẩm tra lý lịch');
    if (input.KetQuaPhucTra === 'KhongDat') failedBoards.push('Khám phúc tra sức khỏe');
    return {
      nhapHocStatus: 'KhongDuDieuKien',
      hoSoStatus: 'KHONG_NHAP_HOC',
      reason: `Không đạt tiêu chuẩn tại ${failedBoards.join(', ')} -> KHONG_NHAP_HOC.`,
    };
  }

  if (
    input.KetQuaHoSoGoc === 'Dat' &&
    input.KetQuaThamTra === 'Dat' &&
    input.KetQuaPhucTra === 'Dat'
  ) {
    return {
      nhapHocStatus: 'DuDieuKienNhapHoc',
      hoSoStatus: 'DA_NHAP_HOC',
      reason:
        'Cả 3 ban (Tiếp nhận hồ sơ gốc, Thẩm tra lý lịch, Khám phúc tra sức khỏe) đều Đạt -> DA_NHAP_HOC.',
    };
  }

  if (input.KetQuaHoSoGoc === 'Dat') {
    return {
      nhapHocStatus: 'DaDenLamThuTuc',
      hoSoStatus: 'CHO_PHUC_TRA',
      reason:
        'Ban Tiếp nhận đã đối chiếu đủ hồ sơ gốc -> chuyển CHO_PHUC_TRA chờ kết luận Thẩm tra & Phúc tra.',
    };
  }

  if (input.KetQuaHoSoGoc === 'CanBoSung') {
    return {
      nhapHocStatus: 'DaDenLamThuTuc',
      hoSoStatus: 'TRUNG_TUYEN',
      reason: 'Hồ sơ gốc còn thiếu giấy tờ cần hoàn thiện tại Ban Tiếp nhận.',
    };
  }

  return {
    nhapHocStatus: 'ChoDen',
    hoSoStatus: 'TRUNG_TUYEN',
    reason: 'Thí sinh trúng tuyển chưa đối chiếu hồ sơ gốc tại Ban Tiếp nhận.',
  };
}

export interface UnitProgressRow {
  MaDV: string;
  TenDV: string;
  Tinh: string;
  SoHoSoDuKien: number;
  SoHoSoDaNhan: number;
  SoHopLe: number;
  HanGui: string;
  TiLeHoanThanh: number;
}

/** Tổng hợp theo nhóm xét tuyển Vùng – Giới tính */
export interface GroupSummaryRow {
  Vung: VungTuyenSinh;
  GioiTinh: GioiTinh;
  TongChiTieu: number;
  TongHoSo: number;
  SoHopLe: number;
  SoTrungTuyen: number;
  DiemTrungBinh: number;
  DiemCaoNhat: number;
}

export interface ScoreBucket {
  label: string;
  min: number;
  max: number;
  count: number;
}

export function computeDssMetrics(db: DatabaseState, maDot: string) {
  const dotHosos = db.HOSO.filter((h) => h.MaDot === maDot);
  const totalHoso = dotHosos.length;
  const hopLeCount = dotHosos.filter((h) => ELIGIBLE_FOR_SELECTION.has(h.TrangThai)).length;
  const trungTuyenCount = dotHosos.filter((h) => ADMITTED_FAMILY.has(h.TrangThai)).length;
  const canBoSungCount = dotHosos.filter((h) => h.TrangThai === 'CHO_BO_SUNG').length;
  const totalQuota = db.CHITIEU.filter((c) => c.MaDot === maDot).reduce(
    (sum, c) => sum + c.SoChiTieu,
    0
  );

  const unitProgress: UnitProgressRow[] = db.DONVI_ST.map((dv) => {
    const plan = db.KEHOACH_TIEPNHAN.find((k) => k.MaDot === maDot && k.MaDV === dv.MaDV);
    const dvHosos = dotHosos.filter((h) => h.MaDV === dv.MaDV);
    const dvHopLe = dvHosos.filter((h) => ELIGIBLE_FOR_SELECTION.has(h.TrangThai)).length;
    const expected = plan?.SoHoSoDuKien ?? 0;
    return {
      MaDV: dv.MaDV,
      TenDV: dv.TenDV,
      Tinh: dv.Tinh,
      SoHoSoDuKien: expected,
      SoHoSoDaNhan: dvHosos.length,
      SoHopLe: dvHopLe,
      HanGui: plan?.HanGui ?? '—',
      TiLeHoanThanh: expected > 0 ? Math.round((dvHosos.length / expected) * 1000) / 10 : 0,
    };
  });

  const tsMap = new Map(db.THISINH_CB.map((t) => [t.MaTS, t]));
  const groupSummaries: GroupSummaryRow[] = db.CHITIEU.filter((c) => c.MaDot === maDot).map((ct) => {
    const ngHosos = dotHosos.filter((h) => {
      const ts = tsMap.get(h.MaTS);
      return ts?.Vung === ct.Vung && ts.GioiTinh === ct.GioiTinh;
    });
    const ngQuota = ct.SoChiTieu;
    const scores = ngHosos.flatMap((h) => (h.DiemXetTuyen === null ? [] : [h.DiemXetTuyen]));
    const avg =
      scores.length > 0
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100
        : 0;
    const maxScore = scores.length > 0 ? Math.max(...scores) : 0;

    return {
      Vung: ct.Vung,
      GioiTinh: ct.GioiTinh,
      TongChiTieu: ngQuota,
      TongHoSo: ngHosos.length,
      SoHopLe: ngHosos.filter((h) => ELIGIBLE_FOR_SELECTION.has(h.TrangThai)).length,
      SoTrungTuyen: ngHosos.filter((h) => ADMITTED_FAMILY.has(h.TrangThai)).length,
      DiemTrungBinh: avg,
      DiemCaoNhat: maxScore,
    };
  });

  const buckets: ScoreBucket[] = [
    { label: '< 23.0', min: 0, max: 22.99, count: 0 },
    { label: '23.0 – 24.49', min: 23.0, max: 24.49, count: 0 },
    { label: '24.5 – 25.99', min: 24.5, max: 25.99, count: 0 },
    { label: '26.0 – 27.49', min: 26.0, max: 27.49, count: 0 },
    { label: '≥ 27.5', min: 27.5, max: 30.5, count: 0 },
  ];

  for (const h of dotHosos) {
    const diem = h.DiemXetTuyen;
    if (diem === null) continue;
    const bucket = buckets.find((b) => diem >= b.min && diem <= b.max);
    if (bucket) bucket.count += 1;
  }

  const nhapHocEligible = db.NHAPHOC.filter((n) => n.TrangThai === 'DuDieuKienNhapHoc').length;
  const nhapHocArrived = db.NHAPHOC.filter(
    (n) => n.TrangThai === 'DaDenLamThuTuc' || n.TrangThai === 'DuDieuKienNhapHoc'
  ).length;

  return {
    totalHoso,
    hopLeCount,
    trungTuyenCount,
    canBoSungCount,
    totalQuota,
    nhapHocTotal: db.NHAPHOC.length,
    nhapHocArrived,
    nhapHocEligible,
    unitProgress,
    groupSummaries,
    scoreDistribution: buckets,
  };
}

export function validateBackupPayload(parsed: unknown): parsed is DatabaseState {
  if (!parsed || typeof parsed !== 'object') return false;
  const obj = parsed as Record<string, unknown>;
  const requiredTables: Array<keyof DatabaseState> = [
    'NGANH',
    'DOTTS',
    'DONVI_ST',
    'CHITIEU',
    'THISINH_CB',
    'THISINH_BM',
    'HOSO',
    'THEODOI_HS',
    'DIEMCHUAN',
    'NHAPHOC',
    'KEHOACH_TIEPNHAN',
    'NGUOIDUNG',
    'NHATKY',
  ];
  return requiredTables.every((key) => Array.isArray(obj[key]));
}
