import { useCallback, useEffect, useState } from 'react';
import type {
  CHITIEU,
  DONVI_ST,
  DOTTS,
  DatabaseState,
  KEHOACH_TIEPNHAN,
  KetQuaKiemTra,
  LoginLockState,
  MaNhomQuyen,
  NGANH,
  NGUOIDUNG,
  TieuChiPhu,
  TrangThaiDot,
  TrangThaiHoSo,
  TrangThaiNguoiDung,
} from '../types/schema';
import { type CutoffPlan, makeQuotaKey } from '../utils/admissionLogic';
import type { IntakeCandidateDraft } from '../utils/intakeValidation';
import { LOCKOUT_DURATION_MS, MAX_LOGIN_ATTEMPTS, resetLoginLock } from '../utils/rbac';
import { ApiError, apiGet, apiPost, getToken, setToken } from '../api/client';

// v2: khóa phương án đổi sang Vùng|Giới tính (không theo ngành)
const PLANS_STORAGE_KEY = 'mta_tsqs_cutoff_plans_v2';
const SESSION_STORAGE_KEY = 'mta_tsqs_session_v1';

export interface ActiveSession {
  MaND: string;
  usedPkiToken: boolean;
  loggedInAt: string;
}

export interface ReceivedApplicationSummary {
  MaHS: string;
  MaTS: string;
  HoTen: string;
  CCCD_Masked: string;
  MaDot: string;
  MaDV: string;
  SoCongVan: string;
  ToHop: string;
  DiemXetTuyen: number | null;
  TrangThai: TrangThaiHoSo;
  NgayNhan: string;
  GiayToThieu: string[];
  LyDo: string;
}

function buildDefaultPlansFromDb(db: DatabaseState): CutoffPlan[] {
  const cutoffs: Record<string, number> = {};
  for (const dc of db.DIEMCHUAN.filter((d) => d.MaDot === 'DOT2026')) {
    cutoffs[makeQuotaKey(dc.Vung, dc.GioiTinh)] = dc.DiemChuan;
  }
  return [
    {
      slot: 1,
      tenPhuongAn: 'Phương án 1',
      maDot: 'DOT2026',
      createdAt: '2026-08-15 10:12',
      createdBy: 'Thiếu tá Phạm Thị Lan',
      ghiChu: 'Điểm chuẩn dự kiến đang lưu',
      tieuChiPhu: db.DIEMCHUAN.find((d) => d.MaDot === 'DOT2026')?.TieuChiPhu ?? 'TOAN',
      trangThai: db.DIEMCHUAN.some((d) => d.MaDot === 'DOT2026' && d.TrangThai === 'DA_DUYET')
        ? 'DA_DUYET'
        : 'DU_KIEN',
      cutoffs,
    },
  ];
}

const EMPTY_DB: DatabaseState = {
  NGANH: [], DOTTS: [], DONVI_ST: [], CHITIEU: [], THISINH_CB: [], THISINH_BM: [], HOSO: [],
  THEODOI_HS: [], DIEMCHUAN: [], NHAPHOC: [], KEHOACH_TIEPNHAN: [], TOHOP: [], NGUOIDUNG: [], NHATKY: [],
};

export interface AuditCheck {
  valid: boolean;
  brokenAtMaNK: string | null;
}

function readJson<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Dữ liệu nằm trong SQL Server; mọi thao tác đi qua API rồi tải lại. */
export function useAdmissionStore() {
  const [db, setDb] = useState<DatabaseState>(EMPTY_DB);
  const [auditCheck, setAuditCheck] = useState<AuditCheck>({ valid: true, brokenAtMaNK: null });
  const [currentUser, setCurrentUser] = useState<NGUOIDUNG | null>(null);
  const [demoUsers, setDemoUsers] = useState<NGUOIDUNG[]>([]);
  const [cutoffPlans, setCutoffPlans] = useState<CutoffPlan[]>(
    () => readJson<CutoffPlan[]>(localStorage, PLANS_STORAGE_KEY) ?? []
  );
  const [session, setSession] = useState<ActiveSession | null>(() =>
    getToken() ? readJson<ActiveSession>(sessionStorage, SESSION_STORAGE_KEY) : null
  );
  const [lockState, setLockState] = useState<LoginLockState>(resetLoginLock);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );

  useEffect(() => {
    try {
      localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(cutoffPlans));
    } catch {
      // Ignore storage errors
    }
  }, [cutoffPlans]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const clearSession = useCallback(() => {
    setToken(null);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setSession(null);
    setCurrentUser(null);
    setDb(EMPTY_DB);
  }, []);

  const fail = useCallback(
    (err: unknown): string => {
      const message = err instanceof Error ? err.message : 'Đã xảy ra lỗi.';
      if (err instanceof ApiError && err.status === 401) clearSession();
      notify('error', message);
      return message;
    },
    [clearSession, notify]
  );

  const reload = useCallback(async () => {
    const data = await apiGet<{ db: DatabaseState; user: NGUOIDUNG; auditCheck: AuditCheck }>('/db');
    setDb(data.db);
    setAuditCheck(data.auditCheck);
    setCurrentUser(data.user);
    setCutoffPlans((prev) =>
      prev.length > 0 || data.db.DIEMCHUAN.length === 0 ? prev : buildDefaultPlansFromDb(data.db)
    );
  }, []);

  useEffect(() => {
    if (session) {
      reload().catch(fail);
    } else {
      apiGet<NGUOIDUNG[]>('/demo-users').then(setDemoUsers).catch(fail);
    }
  }, [session, reload, fail]);

  /** Ghi lên máy chủ, tải lại dữ liệu, thông báo kết quả. */
  const mutate = useCallback(
    async (path: string, body: unknown, success: string): Promise<boolean> => {
      try {
        await apiPost(path, body);
        await reload();
        notify('success', success);
        return true;
      } catch (err) {
        fail(err);
        return false;
      }
    },
    [reload, notify, fail]
  );

  const login = useCallback(
    async (username: string, password: string, usePkiToken: boolean, pkiSerial?: string) => {
      try {
        const res = await apiPost<{ token: string; user: NGUOIDUNG }>('/login', {
          username,
          password,
          usePkiToken,
          pkiSerial,
        });
        setToken(res.token);
        const next: ActiveSession = {
          MaND: res.user.MaND,
          usedPkiToken: usePkiToken,
          loggedInAt: new Date().toISOString(),
        };
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
        setLockState(resetLoginLock());
        setSession(next);
        notify('success', `Xin chào ${res.user.HoTen}. Phiên làm việc đã được ghi nhật ký kiểm toán.`);
        return { ok: true as const, user: res.user };
      } catch (err) {
        if (err instanceof ApiError && err.status === 423) {
          setLockState({ failedAttempts: MAX_LOGIN_ATTEMPTS, lockedUntil: Date.now() + LOCKOUT_DURATION_MS });
        }
        return { ok: false as const, error: err instanceof Error ? err.message : 'Không đăng nhập được.' };
      }
    },
    [notify]
  );

  const logout = useCallback(async () => {
    await apiPost('/logout').catch(() => {});
    clearSession();
  }, [clearSession]);

  const unlockLoginForDemo = useCallback(async () => {
    try {
      await apiPost('/demo/unlock');
      setLockState(resetLoginLock());
      notify('info', 'Đã đặt lại bộ đếm khóa đăng nhập.');
    } catch (err) {
      fail(err);
    }
  }, [notify, fail]);

  /** Bảng 4.5: chỉ Quản trị, phải nêu lý do, ghi nhật ký; không xuất điểm chuẩn chưa duyệt (KS04) */
  const exportBackupJson = useCallback(async () => {
    const lyDo = window.prompt('Lý do xuất dữ liệu có định danh (bắt buộc, được ghi nhật ký):')?.trim();
    if (!lyDo) return;
    let info: { nguoiXuat: string; thoiDiem: string; soBanGhi: number };
    try {
      info = await apiPost('/xuat', { loai: 'TOAN_BO', lyDo });
    } catch (err) {
      fail(err);
      return;
    }
    const data = {
      _xuatBoi: info.nguoiXuat,
      _thoiDiem: info.thoiDiem,
      _lyDo: lyDo,
      ...db,
      DIEMCHUAN: db.DIEMCHUAN.filter((d) => d.TrangThai === 'DA_DUYET'),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mta-tsqs-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('success', `Đã xuất ${info.soBanGhi} hồ sơ (đã ghi nhật ký, không gồm trường mật và điểm chuẩn dự kiến).`);
  }, [db, notify, fail]);

  const addNganh = useCallback(
    (item: NGANH) => mutate('/nganh', item, `Đã thêm ngành ${item.TenNganh}.`),
    [mutate]
  );
  const addDotTS = useCallback(
    (item: DOTTS) => mutate('/dot', item, `Đã tạo đợt tuyển sinh ${item.MaDot}.`),
    [mutate]
  );
  const updateDotStatus = useCallback(
    (maDot: string, trangThai: TrangThaiDot) =>
      mutate('/dot/trang-thai', { maDot, trangThai }, `Đã cập nhật trạng thái đợt ${maDot}.`),
    [mutate]
  );
  const addDonVi = useCallback(
    (item: DONVI_ST) => mutate('/don-vi', item, `Đã thêm đơn vị ${item.TenDV}.`),
    [mutate]
  );
  const upsertChiTieu = useCallback(
    (item: CHITIEU) => mutate('/chi-tieu', item, `Đã lưu chỉ tiêu ${item.MaDot}.`),
    [mutate]
  );
  const upsertKeHoach = useCallback(
    (item: KEHOACH_TIEPNHAN) => mutate('/ke-hoach', item, `Đã cập nhật kế hoạch đơn vị ${item.MaDV}.`),
    [mutate]
  );

  const receiveSingleApplication = useCallback(
    async (
      draft: IntakeCandidateDraft
    ): Promise<{ ok: boolean; error?: string; received?: ReceivedApplicationSummary }> => {
      try {
        const received = await apiPost<ReceivedApplicationSummary>('/hoso', draft);
        await reload();
        notify('success', `Đã tiếp nhận ${received.MaHS} (${received.HoTen}) — Trạng thái: ${received.TrangThai}.`);
        return { ok: true, received };
      } catch (err) {
        return { ok: false, error: fail(err) };
      }
    },
    [reload, notify, fail]
  );

  const receiveBatchApplications = useCallback(
    async (drafts: IntakeCandidateDraft[], batchFileName: string): Promise<ReceivedApplicationSummary[]> => {
      const accepted: ReceivedApplicationSummary[] = [];
      let lastError = '';
      for (const draft of drafts) {
        try {
          accepted.push(
            await apiPost<ReceivedApplicationSummary>('/hoso', {
              ...draft,
              GhiChu: `Lô ký số ${batchFileName}`,
            })
          );
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Lỗi không xác định.';
          if (err instanceof ApiError && err.status !== 400) break;
        }
      }
      await reload().catch(fail);
      if (accepted.length === 0) {
        notify('error', `Không tiếp nhận được hồ sơ nào. ${lastError}`);
      } else {
        notify('success', `Đã tiếp nhận ${accepted.length}/${drafts.length} hồ sơ từ tệp ${batchFileName}.`);
      }
      return accepted;
    },
    [reload, notify, fail]
  );

  const updateApplicationStatus = useCallback(
    (maHS: string, nextStatus: TrangThaiHoSo, ghiChu: string) =>
      mutate(
        `/hoso/${encodeURIComponent(maHS)}/trang-thai`,
        { trangThai: nextStatus, ghiChu },
        `Đã chuyển hồ sơ ${maHS} sang ${nextStatus}.`
      ),
    [mutate]
  );

  // Phương án so sánh lưu trên trình duyệt; mức điểm DU_KIEN ghi vào bảng DIEMCHUAN
  const saveCutoffPlanSlot = useCallback(
    async (
      slot: 1 | 2 | 3,
      maDot: string,
      cutoffs: Record<string, number>,
      tieuChiPhu: TieuChiPhu,
      ghiChu?: string
    ) => {
      if (!currentUser) return;
      const ok = await mutate('/diem-chuan', { maDot, cutoffs, tieuChiPhu }, `Đã lưu Phương án ${slot}.`);
      if (!ok) return;
      const newPlan: CutoffPlan = {
        slot,
        tenPhuongAn: `Phương án ${slot}`,
        maDot,
        createdAt: new Date().toLocaleString('sv-SE').slice(0, 16),
        createdBy: currentUser.HoTen,
        ghiChu: ghiChu?.trim() || '',
        trangThai: 'DU_KIEN',
        tieuChiPhu,
        cutoffs: { ...cutoffs },
      };
      setCutoffPlans((prev) =>
        [...prev.filter((p) => !(p.maDot === maDot && p.slot === slot)), newPlan].sort(
          (a, b) => a.slot - b.slot
        )
      );
    },
    [currentUser, mutate]
  );

  const approveCutoffPlan = useCallback(
    async (
      maDot: string,
      cutoffs: Record<string, number>,
      tieuChiPhu: TieuChiPhu,
      planLabel = 'Phương án hiện hành',
      approvedSlot?: 1 | 2 | 3
    ) => {
      const ok = await mutate(
        '/diem-chuan/duyet',
        { maDot, cutoffs, tieuChiPhu },
        `Đã phê duyệt ${planLabel}. Chờ Ban Thư ký đề nghị công bố.`
      );
      if (!ok) return;
      setCutoffPlans((prev) =>
        prev.map((p) =>
          p.maDot === maDot ? { ...p, trangThai: p.slot === approvedSlot ? 'DA_DUYET' : 'DU_KIEN' } : p
        )
      );
    },
    [mutate]
  );

  const updateNhapHoc = useCallback(
    (
      maHS: string,
      payload: {
        NgayDen: string;
        KetQuaHoSoGoc: KetQuaKiemTra;
        KetQuaThamTra: KetQuaKiemTra;
        KetQuaPhucTra: KetQuaKiemTra;
        isNoShow?: boolean;
        ghiChu?: string;
      }
    ) => mutate(`/nhap-hoc/${encodeURIComponent(maHS)}`, payload, `Đã cập nhật nhập học hồ sơ ${maHS}.`),
    [mutate]
  );

  const addUser = useCallback(
    (input: { TenDangNhap: string; HoTen: string; MaNhom: MaNhomQuyen; MaChungThu: string }) =>
      mutate('/nguoi-dung', input, `Đã tạo tài khoản ${input.TenDangNhap} (mật khẩu mặc định: Mta@2026).`),
    [mutate]
  );
  const updateUserRoleOrStatus = useCallback(
    (maND: string, patch: { MaNhom?: MaNhomQuyen; TrangThai?: TrangThaiNguoiDung }) =>
      mutate(`/nguoi-dung/${encodeURIComponent(maND)}`, patch, `Đã cập nhật tài khoản ${maND}.`),
    [mutate]
  );

  return {
    db,
    auditCheck,
    demoUsers,
    cutoffPlans,
    session,
    currentUser,
    lockState,
    toast,
    clearToast: () => setToast(null),
    login,
    logout,
    unlockLoginForDemo,
    exportBackupJson,
    addNganh,
    addDotTS,
    updateDotStatus,
    addDonVi,
    upsertChiTieu,
    upsertKeHoach,
    receiveSingleApplication,
    receiveBatchApplications,
    updateApplicationStatus,
    saveCutoffPlanSlot,
    approveCutoffPlan,
    updateNhapHoc,
    addUser,
    updateUserRoleOrStatus,
    reload,
    fail,
    notify,
  };
}
