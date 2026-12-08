import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAuditHash,
  decryptSensitiveField,
  encryptSensitiveField,
  maskCCCD,
  sha256Hex,
  verifyAuditChain,
} from './crypto';
import {
  LOCKOUT_DURATION_MS,
  MAX_LOGIN_ATTEMPTS,
  canAccessMenu,
  getRemainingLockSeconds,
  getVisibleMenus,
  isLoginLocked,
  recordFailedLogin,
  resetLoginLock,
} from './rbac';
import {
  applyApprovedCutoffs,
  computeDssMetrics,
  deriveEnrollmentOutcome,
  evaluateQuotaGroupSelection,
  simulateCutoffScores,
  validateBackupPayload,
} from './admissionLogic';
import {
  REQUIRED_DOCUMENTS,
  buildSimulatedSignedBatch,
  evaluateIntakeRules,
  getAllowedNextStatuses,
  isValidLifecycleTransition,
} from './intakeValidation';
import {
  classifyDss1Deviation,
  computeDssCommandCenter,
  computeReserveNeeded,
} from './dssEngine';
import { createSeedDatabase } from '../data/seedData';

test('sha256Hex matches standard RFC 6234 test vectors', () => {
  assert.equal(
    sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
  assert.equal(
    sha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );
});

test('maskCCCD and sensitive field encryption round-trip properly', () => {
  assert.equal(maskCCCD('001208014521'), '001******521');
  const plain = 'Số 18 Hoàng Quốc Việt, Cầu Giấy, Hà Nội';
  const enc = encryptSensitiveField(plain);
  assert.ok(enc.startsWith('ENC_AES256::'));
  assert.notEqual(enc, plain);
  assert.equal(decryptSensitiveField(enc), plain);
});

test('seed database has 30 candidates across 3 majors, 3 units, all 7 statuses, and valid SHA-256 audit chain', () => {
  const db = createSeedDatabase();
  assert.equal(db.HOSO.length, 30);
  assert.equal(db.THISINH_CB.length, 30);
  assert.equal(db.THISINH_BM.length, 30);
  assert.equal(db.NGANH.length, 3);
  assert.equal(db.DONVI_ST.length, 3);
  assert.equal(db.NGUOIDUNG.length, 5);

  const statuses = new Set(db.HOSO.map((h) => h.TrangThai));
  assert.equal(statuses.size, 11);

  assert.equal(validateBackupPayload(db), true);
  assert.equal(validateBackupPayload({ NGANH: [] }), false);

  const verify = verifyAuditChain(db.NHATKY);
  assert.equal(verify.valid, true);
  assert.equal(verify.brokenAtMaNK, null);

  // Tampering breaks verification
  const tampered = db.NHATKY.map((entry, idx) =>
    idx === 2 ? { ...entry, GiaTriMoi: 'Dữ liệu bị chỉnh sửa trái phép' } : entry
  );
  const tamperedVerify = verifyAuditChain(tampered);
  assert.equal(tamperedVerify.valid, false);
  assert.equal(tamperedVerify.brokenAtMaNK, db.NHATKY[2].MaNK);
});

test('5 consecutive failed login attempts trigger temporary lockout', () => {
  const now = 1_000_000;
  let state = resetLoginLock();

  for (let i = 1; i < MAX_LOGIN_ATTEMPTS; i++) {
    state = recordFailedLogin(state, now);
    assert.equal(isLoginLocked(state, now), false);
    assert.equal(state.failedAttempts, i);
  }

  state = recordFailedLogin(state, now);
  assert.equal(state.failedAttempts, 5);
  assert.equal(isLoginLocked(state, now), true);
  assert.equal(getRemainingLockSeconds(state, now), LOCKOUT_DURATION_MS / 1000);
  assert.equal(isLoginLocked(state, now + LOCKOUT_DURATION_MS + 1), false);
});

test('RBAC menu visibility matches the 5 admission roles', () => {
  assert.deepEqual(getVisibleMenus('LANH_DAO'), [
    'danh_muc',
    'ho_so',
    'xet_tuyen',
    'nhap_hoc',
    'bao_cao',
  ]);
  assert.equal(canAccessMenu('LANH_DAO', 'quan_tri'), false);
  assert.equal(canAccessMenu('THU_KY', 'ho_so'), true);
  assert.equal(canAccessMenu('THU_KY', 'xet_tuyen'), false);
  assert.equal(canAccessMenu('XU_LY_DIEM', 'xet_tuyen'), true);
  assert.equal(canAccessMenu('XU_LY_DIEM', 'nhap_hoc'), false);
  assert.equal(canAccessMenu('TIEP_NHAN_NH', 'nhap_hoc'), true);
  assert.equal(canAccessMenu('TIEP_NHAN_NH', 'quan_tri'), false);
  assert.equal(canAccessMenu('QUAN_TRI', 'quan_tri'), true);
});

test('cutoff simulation and approval update eligible HOSO and create NHAPHOC records', () => {
  const db = createSeedDatabase();
  const sim = simulateCutoffScores(
    db.CHITIEU,
    db.HOSO,
    db.THISINH_CB,
    db.DIEMCHUAN,
    'DOT2026'
  );
  assert.equal(sim.length, db.CHITIEU.length);

  const approvedCutoffs = sim.map((row) => ({
    MaDot: row.MaDot,
    Vung: row.Vung,
    GioiTinh: row.GioiTinh,
    DiemChuan: row.DiemChuanDeXuat,
    TrangThai: 'DA_DUYET' as const,
  }));

  const applied = applyApprovedCutoffs(
    db.HOSO,
    db.THISINH_CB,
    approvedCutoffs,
    db.NHAPHOC,
    'DOT2026'
  );
  assert.ok(applied.admittedMaHS.length >= 10);
  assert.ok(applied.updatedNhapHocs.length >= db.NHAPHOC.length);

  const dss = computeDssMetrics(db, 'DOT2026');
  assert.equal(dss.totalHoso, 30);
  assert.equal(dss.unitProgress.length, 3);
  assert.equal(dss.groupSummaries.length, 4);

  // Confirm hash chain appends deterministically
  const lastHash = db.NHATKY[db.NHATKY.length - 1].MaBam;
  const nextEntry = {
    MaNK: 'NK0006',
    MaND: 'ND001',
    ThoiGian: '2026-08-29 10:00:00',
    HanhDong: 'UPDATE' as const,
    TenBang: 'DIEMCHUAN',
    MaBanGhi: 'DOT2026',
    GiaTriMoi: 'Phê duyệt điểm chuẩn đợt 2026',
  };
  const nextHash = computeAuditHash(lastHash, nextEntry);
  assert.equal(nextHash.length, 64);
});

test('evaluateIntakeRules enforces 12-digit CCCD, no duplicate in same dot, valid major-combo, docs, and health/background', () => {
  const db = createSeedDatabase();
  const allDocs = REQUIRED_DOCUMENTS.map((d) => d.id);
  const baseDraft = {
    HoTen: 'Nguyễn Văn Kiểm Thử',
    NgaySinh: '2008-05-12',
    GioiTinh: 'Nam' as const,
    Vung: 'MienBac' as const,
    MaDot: 'DOT2026',
    MaDV: 'DV_A',
    SoCongVan: '99/CV-TSQSA',
    ToHop: 'A00' as const,
    DiemXetTuyen: 27.2,
    CCCD: '001208777111',
    DiaChi: 'Hà Nội',
    SucKhoeDat: true,
    SucKhoeMoTa: 'Loại 1',
    LyLichDat: true,
    LyLichMoTa: 'Đạt',
    CheckedDocIds: allDocs,
    GhiChu: 'Test',
  };

  // All valid -> HOP_LE
  const okRes = evaluateIntakeRules(baseDraft, db);
  assert.equal(okRes.canAccept, true);
  assert.equal(okRes.assignedStatus, 'HOP_LE');

  // Missing docs -> CHO_BO_SUNG
  const missingDocRes = evaluateIntakeRules(
    { ...baseDraft, CheckedDocIds: ['PHIEU_DK'] },
    db
  );
  assert.equal(missingDocRes.canAccept, true);
  assert.equal(missingDocRes.assignedStatus, 'CHO_BO_SUNG');
  assert.equal(missingDocRes.missingDocuments.length, 4);

  // Ineligible health/background -> TRA_LAI
  const returnRes = evaluateIntakeRules({ ...baseDraft, SucKhoeDat: false }, db);
  assert.equal(returnRes.canAccept, true);
  assert.equal(returnRes.assignedStatus, 'TRA_LAI');

  // Duplicate CCCD in same dot -> blocked
  const dupRes = evaluateIntakeRules({ ...baseDraft, CCCD: '001208014521' }, db);
  assert.equal(dupRes.canAccept, false);
  assert.ok(dupRes.blockingErrors.some((e) => e.includes('Trùng thí sinh')));

  // Invalid CCCD length -> blocked
  const badCccdRes = evaluateIntakeRules({ ...baseDraft, CCCD: '12345' }, db);
  assert.equal(badCccdRes.canAccept, false);

  // Invalid major-combination -> blocked
  const badComboRes = evaluateIntakeRules({ ...baseDraft, ToHop: 'D01' }, db);
  assert.equal(badComboRes.canAccept, false);

  // Simulated signed batch has 5 records covering HOP_LE, CHO_BO_SUNG, TRA_LAI, and 1 blocked invalid combo
  const batch = buildSimulatedSignedBatch('DOT2026', 'DV_A', 'Ban TSQS tỉnh A', '128/CV-TSQS', 1);
  assert.equal(batch.records.length, 5);
  const batchEvals = batch.records.map((r) => evaluateIntakeRules(r, db));
  assert.equal(batchEvals.filter((e) => e.assignedStatus === 'HOP_LE').length, 2);
  assert.equal(batchEvals.filter((e) => e.assignedStatus === 'CHO_BO_SUNG').length, 1);
  assert.equal(batchEvals.filter((e) => e.assignedStatus === 'TRA_LAI').length, 1);
  assert.equal(batchEvals.filter((e) => !e.canAccept).length, 1);
});

test('lifecycle state machine enforces exact transitions', () => {
  assert.equal(isValidLifecycleTransition('DA_NHAN', 'HOP_LE'), true);
  assert.equal(isValidLifecycleTransition('DA_NHAN', 'CHO_BO_SUNG'), true);
  assert.equal(isValidLifecycleTransition('DA_NHAN', 'TRA_LAI'), true);
  assert.equal(isValidLifecycleTransition('DA_NHAN', 'TRUNG_TUYEN'), false);
  assert.equal(isValidLifecycleTransition('HOP_LE', 'DU_DK_XET'), true);
  assert.equal(isValidLifecycleTransition('DU_DK_XET', 'DU_BI'), true);
  assert.equal(isValidLifecycleTransition('TRUNG_TUYEN', 'CHO_PHUC_TRA'), true);
  assert.equal(isValidLifecycleTransition('CHO_PHUC_TRA', 'DA_NHAP_HOC'), true);
  assert.equal(isValidLifecycleTransition('CHO_PHUC_TRA', 'KHONG_NHAP_HOC'), true);
  assert.deepEqual(getAllowedNextStatuses('DA_NHAP_HOC'), []);
});

test('evaluateQuotaGroupSelection: one academy cutoff per Vung–GioiTinh, tie-break by chosen secondary criterion', () => {
  const db = createSeedDatabase();
  const bacNam = db.CHITIEU.find((c) => c.MaDot === 'DOT2026' && c.Vung === 'MienBac' && c.GioiTinh === 'Nam')!;
  assert.equal(bacNam.SoChiTieu, 4);

  // Auto cutoff = 27.15; HS2026005 và HS2026007 bằng 27.15 tranh 1 chỗ cuối
  const byToan = evaluateQuotaGroupSelection(bacNam, db.HOSO, db.THISINH_CB, db.DIEMCHUAN, undefined, 'TOAN');
  assert.equal(byToan.candidates.length, 7);
  assert.equal(byToan.DiemChuanDeXuatTuDong, 27.15);
  assert.equal(byToan.hasTieBreakerIssue, true);
  assert.equal(byToan.tiedAtCutoffCount, 2);
  assert.equal(byToan.slotsForTied, 1);
  assert.equal(byToan.admittedCount, 4);
  assert.equal(byToan.needsCouncilDecision, false);
  const status = (ev: typeof byToan, maHS: string) => ev.candidates.find((c) => c.MaHS === maHS)?.projectedStatus;
  assert.equal(status(byToan, 'HS2026007'), 'TRUNG_TUYEN'); // Toán 9.0 > 8.9
  assert.equal(status(byToan, 'HS2026005'), 'DU_BI');
  assert.equal(byToan.reserveCount, 2);
  assert.equal(byToan.failedCount, 1);
  for (let i = 1; i < byToan.candidates.length; i++) {
    assert.ok(byToan.candidates[i - 1].DiemXetTuyen >= byToan.candidates[i].DiemXetTuyen);
  }

  const byTong = evaluateQuotaGroupSelection(bacNam, db.HOSO, db.THISINH_CB, db.DIEMCHUAN, undefined, 'TONG');
  assert.equal(status(byTong, 'HS2026005'), 'TRUNG_TUYEN'); // tổng thi 27.15 > 27.05
  assert.equal(status(byTong, 'HS2026007'), 'DU_BI');

  const takeAll = evaluateQuotaGroupSelection(bacNam, db.HOSO, db.THISINH_CB, db.DIEMCHUAN, undefined, 'LAY_CA');
  assert.equal(takeAll.admittedCount, 5);
  assert.equal(takeAll.needsCouncilDecision, true);

  // Nâng điểm chuẩn lên 27.3: hết bằng điểm, 3 trúng tuyển, 3 dự bị, 1 không trúng tuyển
  const raised = evaluateQuotaGroupSelection(bacNam, db.HOSO, db.THISINH_CB, db.DIEMCHUAN, 27.3);
  assert.equal(raised.admittedCount, 3);
  assert.equal(raised.hasTieBreakerIssue, false);
  assert.equal(raised.reserveCount, 3);
  assert.equal(raised.failedCount, 1);
});

test('deriveEnrollmentOutcome computes CHO_PHUC_TRA, DA_NHAP_HOC, and KHONG_NHAP_HOC from 3 boards & no-show', () => {
  const afterReception = deriveEnrollmentOutcome({
    KetQuaHoSoGoc: 'Dat',
    KetQuaThamTra: 'ChuaKiemTra',
    KetQuaPhucTra: 'ChuaKiemTra',
  });
  assert.equal(afterReception.hoSoStatus, 'CHO_PHUC_TRA');

  const allPassed = deriveEnrollmentOutcome({
    KetQuaHoSoGoc: 'Dat',
    KetQuaThamTra: 'Dat',
    KetQuaPhucTra: 'Dat',
  });
  assert.equal(allPassed.hoSoStatus, 'DA_NHAP_HOC');
  assert.equal(allPassed.nhapHocStatus, 'DuDieuKienNhapHoc');

  const healthFailed = deriveEnrollmentOutcome({
    KetQuaHoSoGoc: 'Dat',
    KetQuaThamTra: 'Dat',
    KetQuaPhucTra: 'KhongDat',
  });
  assert.equal(healthFailed.hoSoStatus, 'KHONG_NHAP_HOC');

  const noShow = deriveEnrollmentOutcome({
    KetQuaHoSoGoc: 'ChuaKiemTra',
    KetQuaThamTra: 'ChuaKiemTra',
    KetQuaPhucTra: 'ChuaKiemTra',
    isNoShow: true,
  });
  assert.equal(noShow.hoSoStatus, 'KHONG_NHAP_HOC');
  assert.equal(noShow.nhapHocStatus, 'KhongDuDieuKien');
});

test('DSS1 classifies exact report baseline deviations (-1.7% NORMAL, -17.5% WARNING, -45.0% CRITICAL)', () => {
  assert.equal(classifyDss1Deviation(-0.017).alertLevel, 'NORMAL');
  assert.equal(classifyDss1Deviation(-0.1).alertLevel, 'WARNING');
  assert.equal(classifyDss1Deviation(-0.175).alertLevel, 'WARNING');
  assert.equal(classifyDss1Deviation(-0.25).alertLevel, 'CRITICAL');
  assert.equal(classifyDss1Deviation(-0.45).alertLevel, 'CRITICAL');

  const db = createSeedDatabase();
  const report = computeDssCommandCenter(db, 'DOT2026', {
    dss1Mode: 'REPORT_SAMPLE',
    predictedAttendanceRate: 0.85,
    referenceDate: '2026-05-02',
  });

  const dvA = report.dss1Rows.find((r) => r.MaDV === 'DV_A')!;
  const dvB = report.dss1Rows.find((r) => r.MaDV === 'DV_B')!;
  const dvC = report.dss1Rows.find((r) => r.MaDV === 'DV_C')!;

  assert.equal(dvA.keHoach, 120);
  assert.equal(dvA.thucTe, 118);
  assert.equal(dvA.doLechPercent, -1.7);
  assert.equal(dvA.alertLevel, 'NORMAL');

  assert.equal(dvB.keHoach, 80);
  assert.equal(dvB.thucTe, 66);
  assert.equal(dvB.doLechPercent, -17.5);
  assert.equal(dvB.alertLevel, 'WARNING');

  assert.equal(dvC.keHoach, 40);
  assert.equal(dvC.thucTe, 22);
  assert.equal(dvC.doLechPercent, -45.0);
  assert.equal(dvC.alertLevel, 'CRITICAL');
});

test('DSS2, DSS3, DSS5, and DSS6 compute overdue records, low source alerts, reserve formula, and live enrollment progress', () => {
  const db = createSeedDatabase();
  const report = computeDssCommandCenter(db, 'DOT2026', {
    dss1Mode: 'REPORT_SAMPLE',
    predictedAttendanceRate: 0.85,
    referenceDate: '2026-05-02',
  });

  // DSS2: 4 overdue records in seed data at 2026-05-02 (2 DA_NHAN > 3 days, 2 CHO_BO_SUNG > 5 days)
  assert.equal(report.dss2Overdue.length, 4);
  assert.ok(report.dss2Overdue.some((r) => r.TrangThai === 'DA_NHAN' && r.soNgayQuaHan > 0));
  assert.ok(report.dss2Overdue.some((r) => r.TrangThai === 'CHO_BO_SUNG' && r.soNgayQuaHan > 0));

  // DSS3: source ratios < 1.5 trigger low source red alert
  assert.equal(report.dss3SourceRatios.length, 4);
  for (const row of report.dss3SourceRatios) {
    assert.equal(row.isLowSourceAlert, row.tyLeNguonTuyen < 1.5);
  }
  assert.equal(report.dss3AlertCount, 1);

  // DSS5: exact formula ceil(ChiTieu * (1 - p) * 1.2)
  assert.equal(computeReserveNeeded(7, 0.85), 2); // ceil(7 * 0.15 * 1.2) = ceil(1.26) = 2
  assert.equal(computeReserveNeeded(6, 0.85), 2); // ceil(6 * 0.15 * 1.2) = ceil(1.08) = 2
  assert.equal(computeReserveNeeded(5, 0.85), 1); // ceil(5 * 0.15 * 1.2) = ceil(0.90) = 1
  assert.equal(computeReserveNeeded(100, 0.85), 18); // ceil(100 * 0.15 * 1.2) = 18 (no float drift)
  assert.equal(computeReserveNeeded(7, 0.7), 3); // ceil(7 * 0.30 * 1.2) = ceil(2.52) = 3
  assert.equal(report.dss5TotalReserveNeeded, 4);

  // DSS6: DaNhapHoc + ChiTieuConTrong = ChiTieu (when DaNhapHoc <= ChiTieu)
  assert.equal(report.dss6Progress.length, 4);
  assert.equal(report.dss6Totals.chiTieu, 8);
  assert.equal(report.dss6Totals.daNhapHoc, 3);
  assert.equal(report.dss6Totals.chiTieuConTrong, 5);
  for (const row of report.dss6Progress) {
    assert.equal(row.daNhapHoc + row.chiTieuConTrong, row.chiTieu);
  }
});




