import { createHash, randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { exec, getPool, query, sql } from './db';
import { RESOURCES } from './resources';

const PORT = Number(process.env.API_PORT ?? 3001);
const HOST = process.env.API_HOST ?? '127.0.0.1';
// Chế độ DEMO: cho phép đăng nhập nhanh và đặt lại khóa. Đặt DEMO_MODE=0 khi dùng thật.
const DEMO_MODE = process.env.DEMO_MODE !== '0';
const SESSION_IDLE_MS = 15 * 60 * 1000; // KS08

type Role = 'LANH_DAO' | 'THU_KY' | 'XU_LY_DIEM' | 'TIEP_NHAN_NH' | 'QUAN_TRI';
interface User {
  MaND: string;
  TenDangNhap: string;
  HoTen: string;
  MaNhom: Role;
  MaChungThu: string;
  TrangThai: string;
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const sessions = new Map<string, { username: string; lastSeen: number }>();
const app = express();
app.use(express.json({ limit: '5mb' }));
const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

/* ---------- Tiện ích ---------- */
const str = (v: unknown, max = 200): string => {
  if (typeof v !== 'string') throw new HttpError(400, 'Dữ liệu gửi lên không hợp lệ.');
  const s = v.trim();
  if (s.length > max) throw new HttpError(400, `Dữ liệu vượt quá ${max} ký tự.`);
  return s;
};
const num = (v: unknown, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new HttpError(400, `Giá trị số phải từ ${min} đến ${max}.`);
  }
  return v;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T => {
  if (!list.includes(v as T)) throw new HttpError(400, 'Giá trị không nằm trong danh mục cho phép.');
  return v as T;
};
const vung = (v: unknown) => (oneOf(v, ['MienBac', 'MienNam']) === 'MienBac' ? 'MB' : 'MN');
const gioiTinh = (v: unknown) => (oneOf(v, ['Nam', 'Nu']) === 'Nam' ? 'M' : 'F');
const dotStatus = (v: unknown) =>
  ({ DangMo: 'MO', DangXetTuyen: 'XET', DaKetThuc: 'KHOA' })[oneOf(v, ['DangMo', 'DangXetTuyen', 'DaKetThuc'])];

const handle =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res)
      .then((data) => res.json(data ?? { ok: true }))
      .catch(next);
  };

async function findUser(username: string): Promise<User | undefined> {
  const rows = await query<User>('SELECT * FROM vw_APP_NGUOIDUNG WHERE TenDangNhap = @u', { u: username });
  return rows[0];
}

/** Xác thực phiên; đọc lại người dùng mỗi lần để khóa tài khoản có hiệu lực ngay. */
function authed(fn: (req: Request, user: User) => Promise<unknown>) {
  return handle(async (req) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    const session = sessions.get(token);
    if (!session || Date.now() - session.lastSeen > SESSION_IDLE_MS) {
      sessions.delete(token);
      throw new HttpError(401, 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.');
    }
    const user = await findUser(session.username);
    if (!user || user.TrangThai !== 'HoatDong') {
      sessions.delete(token);
      throw new HttpError(401, 'Tài khoản đã bị khóa.');
    }
    session.lastSeen = Date.now();
    return fn(req, user);
  });
}

/* ---------- Đăng nhập ---------- */
app.get(
  '/api/demo-users',
  handle(async () => (DEMO_MODE ? query('SELECT * FROM vw_APP_NGUOIDUNG ORDER BY MaND') : []))
);

app.post(
  '/api/login',
  handle(async (req) => {
    const username = str(req.body.username, 50);
    const password = str(req.body.password, 128);
    const pki = typeof req.body.pkiSerial === 'string' ? req.body.pkiSerial.trim() : '';
    const [result] = await exec<{ KetQua: string }>('sp_DangNhap', {
      TenDangNhap: username,
      MatKhau: password,
      DiaChiIP: req.ip ?? '127.0.0.1',
    });
    if (result.KetQua === 'KHOA') {
      throw new HttpError(423, 'Đã nhập sai 5 lần liên tiếp. Tài khoản bị khóa tạm thời trong 30 phút.');
    }
    const user = result.KetQua === 'OK' ? await findUser(username) : undefined;
    if (!user) throw new HttpError(401, 'Tên đăng nhập hoặc mật khẩu không chính xác.');
    if (req.body.usePkiToken && pki && pki !== user.MaChungThu) {
      throw new HttpError(401, 'Mã chứng thư số Token PKI không khớp với tài khoản.');
    }
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { username: user.TenDangNhap, lastSeen: Date.now() });
    return { token, user };
  })
);

app.post(
  '/api/logout',
  authed(async (req, user) => {
    await exec('sp_DangXuat', { TenDangNhap: user.TenDangNhap });
    sessions.delete(req.headers.authorization!.replace(/^Bearer /, ''));
  })
);

app.post(
  '/api/demo/unlock',
  handle(async () => {
    if (!DEMO_MODE) throw new HttpError(404, 'Không hỗ trợ.');
    await exec('sp_MoKhoaDemo');
  })
);

/* ---------- Đọc toàn bộ dữ liệu theo dạng DatabaseState ---------- */
const HIDDEN = 'Đã mã hóa trong CSDL';

const ADMITTED = ['TRUNG_TUYEN', 'CHO_PHUC_TRA', 'DA_NHAP_HOC', 'KHONG_NHAP_HOC'];

app.get(
  '/api/db',
  authed(async (_req, user) => {
    const all = (view: string, order: string) => query(`SELECT * FROM ${view} ORDER BY ${order}`);
    const isAdmin = user.MaNhom === 'QUAN_TRI';
    const [NGANH, DOTTS, DONVI_ST, CHITIEU, THISINH_CB, bm, hoso, THEODOI_HS, DIEMCHUAN, NHAPHOC, KEHOACH_TIEPNHAN, tohop] =
      await Promise.all([
        all('vw_APP_NGANH', 'MaNganh'),
        all('vw_APP_DOTTS', 'MaDot DESC'),
        all('vw_APP_DONVI_ST', 'MaDV'),
        all('vw_APP_CHITIEU', 'MaDot, Vung, GioiTinh DESC'),
        all('vw_APP_THISINH_CB', 'MaTS'),
        query<{ MaTS: string; CCCD_Masked: string }>('SELECT MaTS, CCCD_Masked FROM vw_APP_THISINH_BM'),
        query<Record<string, unknown>>('SELECT * FROM vw_APP_HOSO ORDER BY LEN(MaHS), MaHS'),
        all('vw_APP_THEODOI_HS', 'LEN(MaTD), MaTD'),
        all('vw_APP_DIEMCHUAN', 'MaDot, Vung, GioiTinh DESC'),
        all('vw_APP_NHAPHOC', 'MaHS'),
        all('vw_APP_KEHOACH_TIEPNHAN', 'MaDot, MaDV'),
        query<{ MaToHop: string; TenToHop: string; DungXetTuyen: boolean | number; Mon: string | null; SoMon: number }>(
          `SELECT t.MaToHop, t.TenToHop, t.DungXetTuyen, COUNT(m.MaMon) AS SoMon,
                  STRING_AGG(m.TenMon, N' – ') WITHIN GROUP (ORDER BY IIF(m.MaMon = 'TOAN', 0, 1), m.TenMon) AS Mon
           FROM TOHOP t LEFT JOIN TOHOP_MON x ON x.MaToHop = t.MaToHop LEFT JOIN MONTHI m ON m.MaMon = x.MaMon
           GROUP BY t.MaToHop, t.TenToHop, t.DungXetTuyen ORDER BY t.MaToHop`
        ),
      ]);

    // Ban Tiếp nhận / Khám / Thẩm tra chỉ nhận dữ liệu của hồ sơ đã trúng tuyển
    const limited = user.MaNhom === 'TIEP_NHAN_NH';
    const visible = limited ? hoso.filter((h) => ADMITTED.includes(String(h.TrangThai))) : hoso;
    const maHS = new Set(visible.map((h) => h.MaHS));
    const maTS = new Set(visible.map((h) => h.MaTS));
    const bySheet = <T,>(rows: T[]) => (limited ? rows.filter((r) => maHS.has((r as { MaHS: string }).MaHS)) : rows);
    const byPerson = <T,>(rows: T[]) => (limited ? rows.filter((r) => maTS.has((r as { MaTS: string }).MaTS)) : rows);

    const NGUOIDUNG = isAdmin ? await all('vw_APP_NGUOIDUNG', 'MaND') : [user];
    const NHATKY = isAdmin
      ? (await query('SELECT TOP 1000 * FROM vw_APP_NHATKY ORDER BY LEN(MaNK) DESC, MaNK DESC')).reverse()
      : [];
    const broken = isAdmin ? await exec<{ MaNK: number }>('sp_KiemTraNhatKy') : [];

    return {
      user,
      auditCheck: { valid: broken.length === 0, brokenAtMaNK: broken[0] ? `NK${broken[0].MaNK}` : null },
      db: {
        NGANH,
        DOTTS,
        DONVI_ST,
        CHITIEU,
        THISINH_CB: byPerson(THISINH_CB),
        THISINH_BM: byPerson(bm).map((b) => ({
          ...b,
          CCCD_Hash: '',
          DiaChi_Enc: HIDDEN,
          SucKhoe_Enc: HIDDEN,
          LyLich_Enc: HIDDEN,
        })),
        HOSO: visible.map((h) => ({
          ...h,
          DiemXetTuyen: h.DiemXetTuyen == null ? null : Number(h.DiemXetTuyen),
          DiemToan: h.DiemToan == null ? null : Number(h.DiemToan),
          TongDiemThi: h.TongDiemThi == null ? null : Number(h.TongDiemThi),
          GiayToThieu: typeof h.GiayToThieu === 'string' ? h.GiayToThieu.split(';') : undefined,
        })),
        THEODOI_HS: bySheet(THEODOI_HS),
        DIEMCHUAN,
        NHAPHOC: bySheet(NHAPHOC),
        KEHOACH_TIEPNHAN,
        TOHOP: tohop.map((t) => ({
          MaToHop: t.MaToHop.trim(),
          TenToHop: t.TenToHop,
          Mon: t.Mon ?? '',
          DungXetTuyen: Boolean(t.DungXetTuyen) && t.SoMon === 3,
        })),
        NGUOIDUNG,
        NHATKY,
      },
    };
  })
);

app.get(
  '/api/hoso/:maHS/mat',
  authed(async (req, user) => {
    if (user.MaNhom === 'TIEP_NHAN_NH') {
      const found = await query<{ TrangThai: string }>('SELECT TrangThai FROM HOSO WHERE MaHS = @MaHS', {
        MaHS: str(req.params.maHS, 12),
      });
      if (!ADMITTED.includes(found[0]?.TrangThai ?? '')) throw new HttpError(403, 'Chỉ được xem hồ sơ đã trúng tuyển.');
    }
    const rows = await exec('sp_XemThongTinMat', {
      TenDangNhap: user.TenDangNhap,
      MaHS: str(req.params.maHS, 12),
    });
    if (!rows[0]) throw new HttpError(404, 'Không tìm thấy hồ sơ.');
    return rows[0];
  })
);

/* ---------- Danh mục, kế hoạch (quyền được kiểm tra trong thủ tục) ---------- */
app.post(
  '/api/nganh',
  authed(async (req, u) => {
    await exec('sp_ThemNganh', {
      TenDangNhap: u.TenDangNhap,
      MaNganh: str(req.body.MaNganh, 10).toUpperCase(),
      TenNganh: str(req.body.TenNganh, 150),
    });
  })
);
app.post(
  '/api/dot',
  authed(async (req, u) => {
    await exec('sp_ThemDotTS', {
      TenDangNhap: u.TenDangNhap,
      MaDot: str(req.body.MaDot, 10).toUpperCase(),
      Nam: num(req.body.Nam, 2000, 2100),
      TrangThai: dotStatus(req.body.TrangThai),
    });
  })
);
app.post(
  '/api/dot/trang-thai',
  authed(async (req, u) => {
    await exec('sp_CapNhatDotTS', {
      TenDangNhap: u.TenDangNhap,
      MaDot: str(req.body.maDot, 10),
      TrangThai: dotStatus(req.body.trangThai),
    });
  })
);
app.post(
  '/api/don-vi',
  authed(async (req, u) => {
    await exec('sp_ThemDonVi', {
      TenDangNhap: u.TenDangNhap,
      MaDV: str(req.body.MaDV, 10).toUpperCase(),
      TenDV: str(req.body.TenDV, 150),
      Tinh: str(req.body.Tinh, 200),
    });
  })
);
app.post(
  '/api/chi-tieu',
  authed(async (req, u) => {
    await exec('sp_LuuChiTieu', {
      TenDangNhap: u.TenDangNhap,
      MaDot: str(req.body.MaDot, 10),
      MaVung: vung(req.body.Vung),
      GioiTinh: gioiTinh(req.body.GioiTinh),
      SoLuong: num(req.body.SoChiTieu, 1, 9999),
    });
  })
);
app.post(
  '/api/ke-hoach',
  authed(async (req, u) => {
    await exec('sp_LuuKeHoach', {
      TenDangNhap: u.TenDangNhap,
      MaDot: str(req.body.MaDot, 10),
      MaDV: str(req.body.MaDV, 10),
      SoHoSoDuKien: num(req.body.SoHoSoDuKien, 0, 32000),
      HanGui: str(req.body.HanGui, 10),
    });
  })
);

/* ---------- Hồ sơ ---------- */
const DOC_CODES: Record<string, string> = {
  PHIEU_DK: 'GT01',
  HOC_BA: 'GT02',
  SUC_KHOE: 'GT03',
  LY_LICH: 'GT04',
  GIAY_KS_ANH: 'GT05',
};

app.post(
  '/api/hoso',
  authed(async (req, u) => {
    const d = req.body ?? {};
    const maDV = str(d.MaDV, 10);
    const sucKhoeDat = d.SucKhoeDat === true;
    const lyLichDat = d.LyLichDat === true;
    const sucKhoe = str(d.SucKhoeMoTa ?? '', 350);
    const loai = /Loại ([1-6])/.exec(sucKhoe)?.[1];
    const docs: unknown[] = Array.isArray(d.CheckedDocIds) ? d.CheckedDocIds : [];
    const [donVi] = await query<{ LoaiDV: string }>('SELECT LoaiDV FROM DONVI_ST WHERE MaDV = @dv', { dv: maDV });

    const [created] = await exec<{ MaHS: string; TrangThai: string }>('sp_TiepNhanHoSo', {
      TenDangNhap: u.TenDangNhap,
      HoTen: str(d.HoTen, 100),
      NgaySinh: str(d.NgaySinh, 10),
      GioiTinh: gioiTinh(d.GioiTinh),
      MaTinh: vung(d.Vung) === 'MB' ? '01' : '02',
      SoCCCD: str(d.CCCD, 20).replace(/\s+/g, ''),
      DiaChi: str(d.DiaChi, 200),
      MaDot: str(d.MaDot, 10),
      MaDV: maDV,
      SoCongVan: str(d.SoCongVan, 30),
      MaToHop: str(d.ToHop, 3).trim().toUpperCase(),
      DiemXetTuyen: null, // chưa có điểm khi tiếp nhận; lấy từ tệp điểm của hệ thống đào tạo
      SucKhoeDat: sucKhoeDat,
      PhanLoaiSK: loai ? Number(loai) : null,
      SucKhoeMoTa: `${sucKhoeDat ? 'Đạt chuẩn' : 'Không đạt'} — ${sucKhoe}`,
      LyLichDat: lyLichDat,
      LyLichMoTa: `${lyLichDat ? 'Đạt chuẩn' : 'Không đạt'} — ${str(d.LyLichMoTa ?? '', 350)}`,
      GiayToCo: docs.map((id) => DOC_CODES[String(id)]).filter(Boolean).join(','),
      LaQuanNhan: donVi?.LoaiDV === 'DONVI',
      GhiChu: str(d.GhiChu ?? '', 250),
      SoDienThoai: str(d.SoDienThoai ?? '', 15) || null,
    });

    const [row] = await query<Record<string, string>>(
      `SELECT h.MaHS, h.MaTS, t.HoTen, b.CCCD_Masked, h.MaDot, h.MaDV, h.SoCongVan, h.ToHop,
              h.DiemXetTuyen, h.TrangThai, h.NgayNhan, h.GiayToThieu,
              (SELECT TOP 1 GhiChu FROM THEODOI_HS x WHERE x.MaHS = h.MaHS ORDER BY ThoiDiem DESC) AS LyDo
       FROM vw_APP_HOSO h
       JOIN vw_APP_THISINH_CB t ON t.MaTS = h.MaTS
       JOIN vw_APP_THISINH_BM b ON b.MaTS = h.MaTS
       WHERE h.MaHS = @maHS`,
      { maHS: created.MaHS }
    );
    return { ...row, GiayToThieu: row.GiayToThieu ? row.GiayToThieu.split(';') : [] };
  })
);

app.post(
  '/api/hoso/:maHS/trang-thai',
  authed(async (req, u) => {
    await exec('sp_API_ChuyenTrangThai', {
      MaHS: str(req.params.maHS, 12),
      TrangThaiMoi: str(req.body.trangThai, 20),
      TenDangNhap: u.TenDangNhap,
      GhiChu: str(req.body.ghiChu ?? '', 300) || `Chuyển trạng thái sang ${req.body.trangThai}`,
    });
  })
);

/* ---------- Điểm chuẩn: một điểm chung của học viện cho mỗi Vùng – Giới tính ---------- */
const TIEU_CHI_PHU = ['TOAN', 'TONG', 'LAY_CA'] as const;

async function saveCutoffs(
  user: User,
  maDot: string,
  cutoffs: unknown,
  tieuChiPhu: unknown,
  tx: InstanceType<typeof sql.Transaction>
) {
  if (!cutoffs || typeof cutoffs !== 'object') throw new HttpError(400, 'Thiếu điểm chuẩn.');
  const tcp = oneOf(tieuChiPhu ?? 'TOAN', TIEU_CHI_PHU);
  const quotas = await query<{ Vung: string; GioiTinh: string }>(
    'SELECT Vung, GioiTinh FROM vw_APP_CHITIEU WHERE MaDot = @d',
    { d: maDot }
  );
  if (quotas.length === 0) throw new HttpError(400, 'Đợt này chưa có chỉ tiêu.');
  for (const q of quotas) {
    // khóa trùng với makeQuotaKey() ở phía giao diện
    const value = (cutoffs as Record<string, unknown>)[`${q.Vung}|${q.GioiTinh}`];
    await exec(
      'sp_LuuDiemChuan',
      {
        TenDangNhap: user.TenDangNhap,
        MaDot: maDot,
        MaVung: vung(q.Vung),
        GioiTinh: gioiTinh(q.GioiTinh),
        Diem: num(value ?? 25, 0, 33),
        TieuChiPhu: tcp,
      },
      tx
    );
  }
}

async function inTransaction<T>(work: (tx: InstanceType<typeof sql.Transaction>) => Promise<T>): Promise<T> {
  const tx = new sql.Transaction(await getPool());
  await tx.begin();
  try {
    const result = await work(tx);
    await tx.commit();
    return result;
  } catch (err) {
    // XACT_ABORT có thể đã tự hủy giao dịch
    await tx.rollback().catch(() => {});
    throw err;
  }
}

/** Mỗi lần chạy lưu mã lần chạy, tham số và mã băm dữ liệu đầu vào (mục 6.2.4) */
async function logRun(u: User, maDot: string, cutoffs: unknown) {
  const input = await query('SELECT MaHS, DiemXetTuyen FROM vw_APP_HOSO WHERE MaDot = @d AND TrangThai = @t ORDER BY MaHS', {
    d: maDot,
    t: 'DU_DK_XET',
  });
  const maLan = randomUUID();
  await exec('sp_GhiNhatKyApp', {
    TenDangNhap: u.TenDangNhap,
    HanhDong: 'RUN',
    TenBang: 'DIEMCHUAN',
    MaBanGhi: maLan,
    GiaTriMoi: JSON.stringify({ maDot, maBamDauVao: sha256(JSON.stringify(input)), thamSo: cutoffs }).slice(0, 4000),
  });
  return maLan;
}

app.post(
  '/api/diem-chuan',
  authed(async (req, u) => {
    const maDot = str(req.body.maDot, 10);
    await inTransaction((tx) => saveCutoffs(u, maDot, req.body.cutoffs, req.body.tieuChiPhu, tx));
    return { maLan: await logRun(u, maDot, req.body.cutoffs) };
  })
);

/* KS04: ghi nhật ký mỗi lần mở màn hình mô phỏng điểm chuẩn */
app.post(
  '/api/nhat-ky/xem',
  authed(async (_req, u) => {
    if (u.MaNhom !== 'XU_LY_DIEM' && u.MaNhom !== 'LANH_DAO') throw new HttpError(403, 'Không có quyền.');
    await exec('sp_GhiNhatKyApp', { TenDangNhap: u.TenDangNhap, HanhDong: 'VIEW', TenBang: 'DIEMCHUAN' });
  })
);

app.post(
  '/api/diem-chuan/duyet',
  authed(async (req, u) => {
    if (u.MaNhom !== 'LANH_DAO') throw new HttpError(403, 'Chỉ lãnh đạo HĐTS được phê duyệt điểm chuẩn.');
    const maDot = str(req.body.maDot, 10);
    const summary = await inTransaction(async (tx) => {
      await saveCutoffs(u, maDot, req.body.cutoffs, req.body.tieuChiPhu, tx);
      return exec<{ KetQua: string; SoLuong: number }>(
        'sp_DuyetDiemChuan',
        { TenDangNhap: u.TenDangNhap, MaDot: maDot, SoQD: `QD-${maDot}` },
        tx
      );
    });
    await logRun(u, maDot, req.body.cutoffs);
    return { summary };
  })
);

/* ---------- Nhập học ---------- */
const KQ: Record<string, string | null> = {
  ChuaKiemTra: null,
  Dat: 'DAT',
  CanBoSung: 'THIEU',
  KhongDat: 'KHONG_DAT',
};
const ketQua = (v: unknown) => KQ[oneOf(v, ['ChuaKiemTra', 'Dat', 'CanBoSung', 'KhongDat'])];

app.post(
  '/api/nhap-hoc/:maHS',
  authed(async (req, u) => {
    const maHS = str(req.params.maHS, 12);
    await exec('sp_CapNhatNhapHoc', {
      TenDangNhap: u.TenDangNhap,
      MaHS: maHS,
      KQDoiChieu: ketQua(req.body.KetQuaHoSoGoc),
      KQThamTra: ketQua(req.body.KetQuaThamTra),
      KQPhucTra: ketQua(req.body.KetQuaPhucTra),
      KhongDen: req.body.isNoShow === true,
      GhiChu: str(req.body.ghiChu ?? '', 300) || null,
    });
    const [row] = await query<{ TrangThai: string }>('SELECT TrangThai FROM vw_APP_HOSO WHERE MaHS = @m', { m: maHS });
    return { trangThai: row.TrangThai };
  })
);

/* ---------- Người dùng ---------- */
const ROLES = ['LANH_DAO', 'THU_KY', 'XU_LY_DIEM', 'TIEP_NHAN_NH', 'QUAN_TRI'] as const;

app.post(
  '/api/nguoi-dung',
  authed(async (req, u) => {
    await exec('sp_ThemNguoiDung', {
      TenDangNhap: u.TenDangNhap,
      TenMoi: str(req.body.TenDangNhap, 50),
      HoTen: str(req.body.HoTen, 100),
      MaNhomApp: oneOf(req.body.MaNhom, ROLES),
      MaChungThu: str(req.body.MaChungThu ?? '', 100) || `PKI-BQP-${randomBytes(4).toString('hex').toUpperCase()}`,
      MatKhau: process.env.DEFAULT_PASSWORD ?? 'Mta@2026',
    });
  })
);
app.post(
  '/api/nguoi-dung/:maND',
  authed(async (req, u) => {
    const { MaNhom, TrangThai } = req.body;
    await exec('sp_CapNhatNguoiDung', {
      TenDangNhap: u.TenDangNhap,
      MaNDSua: num(Number(String(req.params.maND).replace(/^ND/, '')), 1, 1e9),
      MaNhomApp: MaNhom === undefined ? null : oneOf(MaNhom, ROLES),
      HoatDong: TrangThai === undefined ? null : oneOf(TrangThai, ['HoatDong', 'TamKhoa']) === 'HoatDong',
    });
  })
);

/* ---------- Màn hình bảng + biểu mẫu (server/resources.ts) ---------- */
function resourceFor(name: unknown, user: User) {
  const key = String(name);
  const resource = Object.hasOwn(RESOURCES, key) ? RESOURCES[key] : undefined;
  if (!resource) throw new HttpError(404, 'Không có màn hình này.');
  if (!resource.roles.includes(user.MaNhom)) throw new HttpError(403, 'Bạn không có quyền xem màn hình này.');
  return resource;
}

app.get(
  '/api/r/:name',
  authed(async (req, user) => {
    const r = resourceFor(req.params.name, user);
    const rows = r.procedure ? await exec(r.procedure, { TenDangNhap: user.TenDangNhap }) : await query(r.query!);
    if (r.logView) await exec('sp_GhiNhatKyApp', { TenDangNhap: user.TenDangNhap, HanhDong: 'VIEW', TenBang: r.logView });
    const actions = await Promise.all(
      r.actions
        .filter((a) => a.roles.includes(user.MaNhom))
        .map(async ({ proc: _proc, roles: _roles, fields, ...action }) => ({
          ...action,
          fields: await Promise.all(
            (fields ?? []).map(async (field) => ({
              ...field,
              options:
                typeof field.options === 'string'
                  ? await query(field.options)
                  : field.options?.map((v) => ({ value: v, label: v })),
            }))
          ),
        }))
    );
    return { title: r.title, note: r.note, empty: r.empty, columns: r.columns, rows, actions };
  })
);

app.post(
  '/api/r/:name/:action',
  authed(async (req, user) => {
    const r = resourceFor(req.params.name, user);
    const action = r.actions.find((a) => a.id === req.params.action && a.roles.includes(user.MaNhom));
    if (!action) throw new HttpError(403, 'Bạn không có quyền thực hiện thao tác này.');
    // Chỉ nhận đúng các tham số đã khai báo
    const params: Record<string, unknown> = { TenDangNhap: user.TenDangNhap, ...action.fixed };
    for (const key of action.keys ?? []) {
      const [column, param = column] = key.split(':');
      params[param] = str(String(req.body.row?.[column] ?? ''), 50);
    }
    for (const field of action.fields ?? []) {
      const value = str(String(req.body.values?.[field.name] ?? ''), 4000);
      if (!value && field.required) throw new HttpError(400, `Thiếu: ${field.label}.`);
      if (value && field.type === 'number' && !Number.isFinite(Number(value))) {
        throw new HttpError(400, `${field.label} phải là số.`);
      }
      if (value && field.type === 'select' && field.options) {
        const allowed =
          typeof field.options === 'string'
            ? (await query<{ value: unknown }>(field.options)).map((o) => String(o.value))
            : field.options;
        if (!allowed.includes(value)) throw new HttpError(400, `${field.label}: giá trị không có trong danh mục.`);
      }
      params[field.name] = value || null;
    }
    // Thủ tục có thể trả một dòng ThongBao để hiện cho người dùng
    const [result] = await exec<{ ThongBao?: string }>(action.proc, params);
    return result?.ThongBao ? { thongBao: result.ThongBao } : undefined;
  })
);

/* ---------- Xuất dữ liệu có kiểm soát (Bảng 4.5) ---------- */
app.post(
  '/api/xuat',
  authed(async (req, u) => {
    const loai = oneOf(req.body.loai, ['TOAN_BO', 'BANGIAO'] as const);
    const soBanGhi =
      loai === 'TOAN_BO'
        ? (await query<{ n: number }>('SELECT COUNT(*) AS n FROM HOSO'))[0].n
        : num(req.body.soBanGhi, 0, 100000);
    await exec('sp_KiemTraXuat', { TenDangNhap: u.TenDangNhap, Loai: loai, SoBanGhi: soBanGhi, LyDo: str(req.body.lyDo ?? '', 300) });
    return { nguoiXuat: `${u.HoTen} (${u.TenDangNhap})`, thoiDiem: new Date().toISOString(), soBanGhi };
  })
);

/* ---------- Nhận tệp điểm thi, nguyện vọng (CN3.1, KS03) ---------- */
app.post(
  '/api/tep',
  authed(async (req, u) => {
    if (u.MaNhom !== 'XU_LY_DIEM') throw new HttpError(403, 'Chỉ Tổ xử lý điểm được nhận tệp.');
    const loai = oneOf(req.body.loai, ['DIEM', 'NGUYENVONG'] as const);
    const noiDung = typeof req.body.noiDung === 'string' ? req.body.noiDung.replace(/^\uFEFF/, '') : '';
    const maBam = sha256(noiDung);
    const lines = noiDung.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
    const header = (lines.shift() ?? '').toLowerCase().replace(/\s/g, '');
    const expected = loai === 'DIEM' ? 'cccd,mamon,namthi,diem' : 'cccd,madot,thutu,matohop';
    if (header !== expected) throw new HttpError(400, `Dòng tiêu đề phải là: ${expected}`);
    const errors: string[] = [];
    const rows = lines.map((line: string, i: number) => {
      const c = line.split(',').map((x) => x.trim());
      const bad = (msg: string) => errors.length < 10 && errors.push(`dòng ${i + 2}: ${msg}`);
      if (!/^\d{12}$/.test(c[0] ?? '')) bad('CCCD phải gồm 12 chữ số');
      if (loai === 'DIEM') {
        const diem = Number(c[3]);
        if (!(diem >= 0 && diem <= 10) || Math.abs(Math.round(diem * 100) % 5) !== 0) bad('điểm phải 0–10, bước 0,05');
        if (!/^\d{4}$/.test(c[2] ?? '')) bad('năm thi sai');
        return { cccd: c[0], mon: (c[1] ?? '').toUpperCase(), nam: Number(c[2]), diem };
      }
      if (!/^\d{1,2}$/.test(c[2] ?? '')) bad('thứ tự nguyện vọng sai');
      return { cccd: c[0], dot: c[1], thuTu: Number(c[2]), toHop: (c[3] ?? '').toUpperCase() };
    });
    if (errors.length) throw new HttpError(400, `Tệp có lỗi – ${errors.join('; ')}`);
    if (rows.length === 0) throw new HttpError(400, 'Tệp không có dòng dữ liệu nào.');
    // Số bản ghi và tổng điểm do hệ thống tự đếm, lưu lại cùng mã băm để tra soát
    const soBanGhi = rows.length;
    const tongDiem =
      loai === 'DIEM' ? Math.round(rows.reduce((s: number, r: { diem?: number }) => s + (r.diem ?? 0), 0) * 100) / 100 : null;
    const [res] = await exec<{ MaLan: number }>('sp_NapTep', {
      TenDangNhap: u.TenDangNhap,
      Loai: loai,
      TenTep: str(req.body.tenTep ?? 'tep.csv', 200),
      MaBam: maBam,
      SoBanGhi: soBanGhi,
      TongDiem: tongDiem,
      DuLieu: JSON.stringify(rows),
    });
    return { maLan: res.MaLan, soBanGhi, tongDiem, maBam };
  })
);

/* ---------- Màn hình Xử lý điểm: bảng điểm thí sinh của một đợt ---------- */
app.get(
  '/api/xu-ly-diem',
  authed(async (req, u) => {
    if (!['XU_LY_DIEM', 'LANH_DAO'].includes(u.MaNhom)) throw new HttpError(403, 'Bạn không có quyền xem màn hình này.');
    const d = str(req.query.maDot ?? '', 10);
    const [dot] = await query<{ MaDot: string; NamTS: number; TrangThai: string }>(
      'SELECT MaDot, NamTS, TrangThai FROM DOTTS WHERE MaDot = @d',
      { d }
    );
    if (!dot) throw new HttpError(404, 'Không tìm thấy đợt tuyển sinh.');
    const [thiSinh, diem, monThi, lanNap, vanDe, [dem]] = await Promise.all([
      query(
        `SELECT h.MaHS, t.HoTen, h.MaToHop, h.TrangThai, v.DiemXetTuyen
         FROM HOSO h JOIN THISINH_CB t ON t.MaTS = h.MaTS
         LEFT JOIN NGUYENVONG v ON v.MaHS = h.MaHS AND v.ThuTu = 1
         WHERE h.MaDot = @d AND h.TrangThai <> 'TRA_LAI' ORDER BY h.MaHS`,
        { d }
      ),
      query(
        `SELECT h.MaHS, m.MaMon, x.Diem
         FROM HOSO h JOIN TOHOP_MON m ON m.MaToHop = h.MaToHop
         LEFT JOIN DIEMTHI x ON x.MaTS = h.MaTS AND x.MaMon = m.MaMon AND x.NamThi = @nam
         WHERE h.MaDot = @d AND h.TrangThai <> 'TRA_LAI'`,
        { d, nam: dot.NamTS }
      ),
      query('SELECT MaMon, TenMon FROM MONTHI'),
      query(
        `SELECT TOP 6 l.MaLan, l.Loai, l.TenTep, l.SoBanGhi, l.TongDiem, CONVERT(CHAR(16), l.ThoiDiem, 120) AS ThoiDiem
         FROM LANNHAP_TEP l ORDER BY l.MaLan DESC`
      ),
      query(
        `SELECT TOP 200 * FROM (
           SELECT N'Điểm thi' AS Loai, x.MaLan, x.Dong, CONCAT(x.MaMon, N' ', x.NamThi, N' = ', x.Diem) AS NoiDung, x.KetQua,
                  ISNULL(h.MaHS, N'') AS MaHS
           FROM TAM_DIEMTHI x LEFT JOIN THISINH_BM b ON b.SoCCCD_Bam = x.SoCCCD_Bam
           OUTER APPLY (SELECT TOP 1 MaHS FROM HOSO WHERE MaTS = b.MaTS ORDER BY NgayNhan DESC) h
           WHERE x.KetQua IS NOT NULL AND x.KetQua <> N'Đã nạp'
           UNION ALL
           SELECT N'Nguyện vọng', x.MaLan, x.Dong, CONCAT(N'NV', x.ThuTu, N' – ', x.MaToHop), x.KetQua, ISNULL(x.MaHS, N'')
           FROM TAM_NGUYENVONG x WHERE x.MaDot = @d AND x.KetQua IS NOT NULL AND x.KetQua <> N'Hợp lệ') r
         ORDER BY MaLan DESC, Dong`,
        { d }
      ),
      query(
        `SELECT (SELECT COUNT(*) FROM TAM_DIEMTHI WHERE KetQua IS NULL)
              + (SELECT COUNT(*) FROM TAM_NGUYENVONG WHERE KetQua IS NULL AND MaDot = @d) AS ChuaDoiChieu`,
        { d }
      ),
    ]);
    return { dot, thiSinh, diem, monThi, lanNap, vanDe, chuaDoiChieu: (dem as { ChuaDoiChieu: number }).ChuaDoiChieu };
  })
);

/* Đối chiếu rồi tính điểm xét tuyển của cả đợt trong một lần bấm */
app.post(
  '/api/xu-ly-diem/chay',
  authed(async (req, u) => {
    if (u.MaNhom !== 'XU_LY_DIEM') throw new HttpError(403, 'Chỉ Tổ xử lý điểm được chạy.');
    const maDot = str(req.body.maDot ?? '', 10);
    await exec('sp_DoiChieu', { TenDangNhap: u.TenDangNhap, MaDot: maDot });
    await exec('sp_TinhDiemLo', { TenDangNhap: u.TenDangNhap, MaDot: maDot });
  })
);

/* Sửa (hoặc thêm) điểm một môn, rồi tính lại điểm xét tuyển của hồ sơ nếu đủ môn */
app.post(
  '/api/diem-thi',
  authed(async (req, u) => {
    if (u.MaNhom !== 'XU_LY_DIEM') throw new HttpError(403, 'Chỉ Tổ xử lý điểm được sửa điểm.');
    const maHS = str(req.body.maHS ?? '', 12);
    const maMon = str(req.body.maMon ?? '', 5);
    const diem = num(req.body.diem, 0, 10);
    const [hs] = await query<{ NamTS: number; TrangThai: string }>(
      'SELECT d.NamTS, d.TrangThai FROM HOSO h JOIN DOTTS d ON d.MaDot = h.MaDot WHERE h.MaHS = @maHS',
      { maHS }
    );
    if (!hs) throw new HttpError(404, 'Không tìm thấy hồ sơ.');
    if (hs.TrangThai !== 'MO') throw new HttpError(400, 'Đợt đã khóa, điểm chỉ sửa qua yêu cầu thay đổi.');
    await exec('sp_LuuDiemThi', { TenDangNhap: u.TenDangNhap, MaHS: maHS, MaMon: maMon, NamThi: hs.NamTS, Diem: diem });
    try {
      await exec('sp_TinhDiemXetTuyen', { TenDangNhap: u.TenDangNhap, MaHS: maHS, NamThi: hs.NamTS });
    } catch {
      // chưa đủ môn hoặc hồ sơ chưa ở trạng thái tính điểm: giữ nguyên, bảng sẽ báo thiếu
    }
  })
);

/* ---------- Cổng tra cứu cho thí sinh (KS07): không cần đăng nhập, giới hạn tần suất ---------- */
const lookups = new Map<string, number[]>();
app.get(
  '/api/tra-cuu',
  handle(async (req) => {
    const ip = req.ip ?? '';
    const now = Date.now();
    const recent = (lookups.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 10) throw new HttpError(429, 'Tra cứu quá nhiều lần, thử lại sau 1 phút.');
    lookups.set(ip, [...recent, now]);
    const maHS = str(req.query.maHS ?? '', 12).toUpperCase();
    const [row] = await exec('sp_TraCuuKetQua', { MaHS: maHS });
    if (!row) throw new HttpError(404, 'Chưa có kết quả công bố cho mã hồ sơ này.');
    return row;
  })
);

/* ---------- Lỗi ---------- */
app.use((err: Error & { number?: number; status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  // Lỗi nghiệp vụ do thủ tục THROW (>= 50000) được trả nguyên văn
  if ((err.number ?? 0) >= 50000) {
    const message = err.message.replace(/^(\[[^\]]*\])+/, '');
    return res.status(err.number === 50003 ? 403 : 400).json({ error: message });
  }
  if ([241, 242, 245, 8114, 8115].includes(err.number ?? 0)) {
    return res.status(400).json({ error: 'Dữ liệu nhập sai định dạng.' });
  }
  if ([547, 2627, 2601].includes(err.number ?? 0)) {
    return res.status(400).json({ error: 'Dữ liệu bị trùng hoặc không thỏa ràng buộc của CSDL.' });
  }
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Yêu cầu không hợp lệ.' });
  console.error(err);
  return res.status(500).json({ error: 'Lỗi máy chủ hoặc không kết nối được CSDL.' });
});

app.listen(PORT, HOST, () => {
  console.log(`API: http://${HOST}:${PORT}  (DEMO_MODE=${DEMO_MODE ? 'bật' : 'tắt'})`);
  getPool()
    .then(() => console.log('Đã kết nối SQL Server.'))
    .catch((e) => console.error('Không kết nối được SQL Server:', e.message));
});
