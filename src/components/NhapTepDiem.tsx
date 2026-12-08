/* CN3.1–3.3 – Xử lý điểm: nạp tệp → đối chiếu và tính điểm → bảng điểm thí sinh (sửa điểm tại chỗ) */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Download, FileUp, Lock, Play, RefreshCw, Search, X } from 'lucide-react';
import { apiGet, apiPost } from '../api/client';
import { LABELS_TRANGTHAI_HOSO, type DatabaseState, type TrangThaiHoSo } from '../types/schema';

interface Props {
  db: DatabaseState;
  onChanged: () => Promise<void>;
  onError: (err: unknown) => void;
  onDone: (message: string) => void;
}

type Loai = 'DIEM' | 'NGUYENVONG';

interface ThiSinhRow {
  MaHS: string;
  HoTen: string;
  MaToHop: string;
  TrangThai: TrangThaiHoSo;
  DiemXetTuyen: number | null;
}
interface DuLieu {
  dot: { MaDot: string; NamTS: number; TrangThai: 'MO' | 'XET' | 'KHOA' };
  thiSinh: ThiSinhRow[];
  diem: Array<{ MaHS: string; MaMon: string; Diem: number | null }>;
  monThi: Array<{ MaMon: string; TenMon: string }>;
  lanNap: Array<{ MaLan: number; Loai: Loai; TenTep: string; SoBanGhi: number; TongDiem: number | null; ThoiDiem: string }>;
  vanDe: Array<{ Loai: string; MaLan: number; Dong: number; NoiDung: string; KetQua: string; MaHS: string }>;
  chuaDoiChieu: number;
}

interface TepDaChon {
  ten: string;
  noiDung: string;
  soDong: number;
  soThiSinh: number;
  tongDiem: number;
  loi: string | null;
}

const TEP: Record<Loai, { ten: string; tieuDe: string; mau: string; tenMau: string }> = {
  DIEM: {
    ten: 'Điểm thi',
    tieuDe: 'CCCD,MaMon,NamThi,Diem',
    mau: 'CCCD,MaMon,NamThi,Diem\r\n001208111111,TOAN,2026,9\r\n001208111111,LY,2026,8.5\r\n001208111111,HOA,2026,8.75\r\n',
    tenMau: 'mau_diem_thi.csv',
  },
  NGUYENVONG: {
    ten: 'Nguyện vọng',
    tieuDe: 'CCCD,MaDot,ThuTu,MaToHop',
    mau: 'CCCD,MaDot,ThuTu,MaToHop\r\n001208111111,DOT2026,1,A00\r\n',
    tenMau: 'mau_nguyen_vong.csv',
  },
};

type TinhTrang = { nhan: string; loai: 'ok' | 'warn' | 'muted' };
type Loc = 'TAT_CA' | 'CAN_XU_LY' | 'SAN_SANG';

const fmt = (n: number | null | undefined) => (n == null ? '' : Number(n).toFixed(2).replace('.', ','));
const fmtDiem = (n: number) => String(Number(n)).replace('.', ',');

/** Đưa tệp về dạng chuẩn "a,b,c,d". Chấp nhận tệp lưu từ Excel tiếng Việt: có BOM, ngăn cách bằng ";" hoặc tab,
 *  số thập phân dùng dấu phẩy, CCCD bị mất số 0 ở đầu, ô có dấu ngoặc kép. */
function chuanHoa(goc: string): { dong: string[][]; loi: string | null } {
  const lines = goc
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^[,;\t\s]*$/.test(l));
  const head = lines[0] ?? '';
  const sep = head.includes(';') ? ';' : head.includes('\t') ? '\t' : ',';
  const dong = lines.map((l) => l.split(sep).map((x) => x.trim().replace(/^"(.*)"$/, '$1').trim()));
  for (const c of dong.slice(1)) {
    if (/e\+/i.test(c[0] ?? '')) {
      return { dong, loi: 'Excel đã đổi CCCD sang dạng số mũ (1,2E+11). Định dạng cột CCCD là Text rồi lưu lại.' };
    }
    if (/^\d{9,11}$/.test(c[0] ?? '')) c[0] = c[0].padStart(12, '0'); // Excel bỏ số 0 ở đầu
    if (sep !== ',') for (let i = 1; i < c.length; i++) c[i] = c[i].replace(/^(\d+),(\d+)$/, '$1.$2');
  }
  return { dong, loi: null };
}

function docTep(loai: Loai, ten: string, goc: string): TepDaChon {
  const chuan = chuanHoa(goc);
  const tieuDe = (chuan.dong[0] ?? []).join(',').toLowerCase().replace(/\s/g, '').replace(/,+$/, '');
  const cot = chuan.dong.slice(1).map((c) => c.slice(0, 4));
  let loi: string | null = chuan.loi;
  if (!loi && tieuDe !== TEP[loai].tieuDe.toLowerCase()) {
    loi = `Dòng đầu phải là ${TEP[loai].tieuDe}. Có thể bạn chọn nhầm ô (điểm thi / nguyện vọng).`;
  } else if (!loi && cot.length === 0) {
    loi = 'Tệp không có dòng dữ liệu.';
  } else if (!loi) {
    const sai = cot.findIndex((c) => !/^\d{12}$/.test(c[0] ?? ''));
    if (sai >= 0) loi = `Dòng ${sai + 2}: CCCD "${cot[sai][0] ?? ''}" phải gồm 12 chữ số.`;
    else if (loai === 'DIEM') {
      const d = cot.findIndex((c) => (c[3] ?? '') === '' || !(Number(c[3]) >= 0 && Number(c[3]) <= 10));
      if (d >= 0) loi = `Dòng ${d + 2}: điểm "${cot[d][3] ?? ''}" phải là số từ 0 đến 10.`;
    }
  }
  // Gửi lên máy chủ bản đã chuẩn hóa
  const noiDung = [TEP[loai].tieuDe, ...cot.map((c) => c.join(','))].join('\r\n') + '\r\n';
  return {
    ten,
    noiDung,
    soDong: cot.length,
    soThiSinh: new Set(cot.map((c) => c[0])).size,
    tongDiem: Math.round(cot.reduce((s, c) => s + (Number(c[3]) || 0), 0) * 100) / 100,
    loi,
  };
}

function taiMau(loai: Loai) {
  const url = URL.createObjectURL(new Blob([TEP[loai].mau], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = TEP[loai].tenMau;
  a.click();
  URL.revokeObjectURL(url);
}

function Buoc({ n, title, children, aside }: { n: number; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 shrink-0 rounded-full bg-teal-700 text-white flex items-center justify-center text-xs font-bold">{n}</span>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/* Ô chọn và nạp một loại tệp */
function NapTep({
  loai,
  khoa,
  lanCuoi,
  onNap,
}: {
  loai: Loai;
  khoa: boolean;
  lanCuoi?: DuLieu['lanNap'][number];
  onNap: (loai: Loai, tep: TepDaChon) => Promise<boolean>;
}) {
  const [tep, setTep] = useState<TepDaChon | null>(null);
  const [keoTha, setKeoTha] = useState(false);
  const [dangNap, setDangNap] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const chon = async (file?: File) => {
    if (!file) return;
    setTep(docTep(loai, file.name, await file.text()));
  };

  const nap = async () => {
    if (!tep || tep.loi) return;
    setDangNap(true);
    const ok = await onNap(loai, tep);
    setDangNap(false);
    if (ok) {
      setTep(null);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="border border-slate-200 rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800">Tệp {TEP[loai].ten.toLowerCase()}</span>
        <button
          type="button"
          onClick={() => taiMau(loai)}
          className="text-xs font-medium text-teal-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Tệp mẫu
        </button>
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setKeoTha(true);
        }}
        onDragLeave={() => setKeoTha(false)}
        onDrop={(e) => {
          e.preventDefault();
          setKeoTha(false);
          void chon(e.dataTransfer.files?.[0]);
        }}
        className={`rounded-lg border-2 border-dashed px-4 py-5 text-center cursor-pointer transition-colors ${
          khoa ? 'opacity-50 pointer-events-none' : ''
        } ${keoTha ? 'border-teal-600 bg-teal-50' : 'border-slate-300 hover:bg-slate-50'}`}
      >
        <FileUp className="w-5 h-5 mx-auto text-teal-700" />
        <span className="block mt-1.5 text-sm text-slate-700">{tep ? tep.ten : 'Bấm để chọn hoặc kéo tệp CSV vào đây'}</span>
        <input ref={input} type="file" accept=".csv,text/csv" disabled={khoa} onChange={(e) => void chon(e.target.files?.[0])} className="sr-only" />
      </label>

      {tep &&
        (tep.loi ? (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex gap-1.5">
            <X className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {tep.loi}
          </p>
        ) : (
          <p className="text-xs text-slate-600">
            <b>{tep.soDong}</b> dòng · <b>{tep.soThiSinh}</b> thí sinh
            {loai === 'DIEM' && <> · tổng điểm {fmtDiem(tep.tongDiem)}</>}
          </p>
        ))}

      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500 truncate">
          {lanCuoi ? `Lần nạp gần nhất: ${lanCuoi.SoBanGhi} dòng, ${lanCuoi.ThoiDiem}` : 'Chưa nạp lần nào'}
        </span>
        <button
          type="button"
          onClick={nap}
          disabled={!tep || !!tep.loi || dangNap || khoa}
          className="h-9 px-4 shrink-0 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-40 cursor-pointer"
        >
          {dangNap ? 'Đang nạp…' : 'Nạp tệp'}
        </button>
      </div>
    </div>
  );
}

/* Một ô điểm, bấm để sửa */
function ODiem({
  ten,
  diem,
  sua,
  onLuu,
}: {
  ten: string;
  diem: number | null;
  sua: boolean;
  onLuu: (diem: number) => Promise<void>;
}) {
  const [dangSua, setDangSua] = useState(false);
  const [giaTri, setGiaTri] = useState('');

  const luu = async () => {
    const so = Number(giaTri.replace(',', '.'));
    if (giaTri.trim() === '' || !(so >= 0 && so <= 10)) return setDangSua(false);
    await onLuu(so);
    setDangSua(false);
  };

  if (dangSua) {
    return (
      <span className="inline-flex items-center gap-1 text-xs">
        <span className="text-slate-500">{ten}</span>
        <input
          autoFocus
          inputMode="decimal"
          value={giaTri}
          onChange={(e) => setGiaTri(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void luu();
            if (e.key === 'Escape') setDangSua(false);
          }}
          onBlur={() => void luu()}
          className="w-14 h-7 px-1.5 border border-teal-600 rounded text-sm text-center"
        />
      </span>
    );
  }
  return (
    <button
      type="button"
      disabled={!sua}
      title={sua ? 'Bấm để sửa điểm' : undefined}
      onClick={() => {
        setGiaTri(diem == null ? '' : String(diem));
        setDangSua(true);
      }}
      className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs border ${
        diem == null ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 bg-slate-50 text-slate-800'
      } ${sua ? 'hover:border-teal-600 cursor-pointer' : 'cursor-default'}`}
    >
      <span className="text-slate-500">{ten}</span>
      <b className="font-semibold">{diem == null ? '—' : fmtDiem(diem)}</b>
    </button>
  );
}

export function NhapTepDiem({ db, onChanged, onError, onDone }: Props) {
  const dots = useMemo(() => [...db.DOTTS].sort((a, b) => b.MaDot.localeCompare(a.MaDot)), [db.DOTTS]);
  const [maDot, setMaDot] = useState(() => (dots.find((d) => d.TrangThai === 'DangMo') ?? dots[0])?.MaDot ?? '');
  const [duLieu, setDuLieu] = useState<DuLieu | null>(null);
  const [dangChay, setDangChay] = useState(false);
  const [loc, setLoc] = useState<Loc>('TAT_CA');
  const [tim, setTim] = useState('');
  const [moVanDe, setMoVanDe] = useState(false);

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const tai = useCallback(async () => {
    if (!maDot) return;
    try {
      setDuLieu(await apiGet<DuLieu>(`/xu-ly-diem?maDot=${encodeURIComponent(maDot)}`));
    } catch (err) {
      onErrorRef.current(err);
    }
  }, [maDot]);

  useEffect(() => {
    void tai();
  }, [tai]);

  const moDot = duLieu?.dot.TrangThai === 'MO';
  const tenMon = useMemo(() => new Map(duLieu?.monThi.map((m) => [m.MaMon, m.TenMon]) ?? []), [duLieu]);

  const bang = useMemo(() => {
    if (!duLieu) return [];
    const theoHS = new Map<string, Array<{ MaMon: string; Diem: number | null }>>();
    for (const d of duLieu.diem) theoHS.set(d.MaHS, [...(theoHS.get(d.MaHS) ?? []), d]);
    return duLieu.thiSinh.map((t) => {
      const mon = (theoHS.get(t.MaHS) ?? []).sort((a, b) => (a.MaMon === 'TOAN' ? -1 : b.MaMon === 'TOAN' ? 1 : a.MaMon.localeCompare(b.MaMon)));
      const thieu = mon.filter((m) => m.Diem == null).map((m) => tenMon.get(m.MaMon) ?? m.MaMon);
      const tong = mon.length && !thieu.length ? mon.reduce((s, m) => s + Number(m.Diem), 0) : null;
      let tinhTrang: TinhTrang;
      if (['DA_NHAN', 'CHO_BO_SUNG'].includes(t.TrangThai)) tinhTrang = { nhan: 'Hồ sơ chưa hợp lệ', loai: 'muted' };
      else if (t.TrangThai === 'HOP_LE') tinhTrang = { nhan: 'Chờ đối chiếu nguyện vọng', loai: 'warn' };
      else if (thieu.length) tinhTrang = { nhan: `Thiếu điểm ${thieu.join(', ')}`, loai: 'warn' };
      else if (t.TrangThai === 'DU_DK_XET' && t.DiemXetTuyen == null) tinhTrang = { nhan: 'Chưa tính điểm', loai: 'warn' };
      else if (t.TrangThai === 'DU_DK_XET') tinhTrang = { nhan: 'Sẵn sàng xét', loai: 'ok' };
      else tinhTrang = { nhan: LABELS_TRANGTHAI_HOSO[t.TrangThai] ?? t.TrangThai, loai: 'muted' };
      return { ...t, mon, tong, tinhTrang };
    });
  }, [duLieu, tenMon]);

  const dem = useMemo(
    () => ({
      tong: bang.length,
      sanSang: bang.filter((b) => b.tinhTrang.loai === 'ok').length,
      canXuLy: bang.filter((b) => b.tinhTrang.loai === 'warn').length,
    }),
    [bang]
  );

  const hienThi = bang.filter((b) => {
    if (loc === 'CAN_XU_LY' && b.tinhTrang.loai !== 'warn') return false;
    if (loc === 'SAN_SANG' && b.tinhTrang.loai !== 'ok') return false;
    const q = tim.trim().toLowerCase();
    return !q || b.MaHS.toLowerCase().includes(q) || b.HoTen.toLowerCase().includes(q);
  });

  const lanCuoi = (loai: Loai) => duLieu?.lanNap.find((l) => l.Loai === loai);

  const nap = async (loai: Loai, tep: TepDaChon) => {
    try {
      const res = await apiPost<{ maLan: number; soBanGhi: number }>('/tep', { loai, tenTep: tep.ten, noiDung: tep.noiDung });
      onDone(`Đã nạp ${res.soBanGhi} dòng ${TEP[loai].ten.toLowerCase()}. Bấm “Đối chiếu và tính điểm” để áp vào hồ sơ.`);
      await tai();
      return true;
    } catch (err) {
      onError(err);
      return false;
    }
  };

  const chay = async () => {
    setDangChay(true);
    try {
      await apiPost('/xu-ly-diem/chay', { maDot });
      await Promise.all([tai(), onChanged()]);
      onDone('Đã đối chiếu và tính điểm xét tuyển.');
    } catch (err) {
      onError(err);
    } finally {
      setDangChay(false);
    }
  };

  const suaDiem = async (maHS: string, maMon: string, diem: number) => {
    try {
      await apiPost('/diem-thi', { maHS, maMon, diem });
      await Promise.all([tai(), onChanged()]);
      onDone(`Đã lưu điểm ${tenMon.get(maMon) ?? maMon} của ${maHS}.`);
    } catch (err) {
      onError(err);
    }
  };

  const nhomVanDe = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of duLieu?.vanDe ?? []) m.set(v.KetQua, (m.get(v.KetQua) ?? 0) + 1);
    return [...m.entries()];
  }, [duLieu]);

  return (
    <div className="space-y-4 max-w-5xl">
      {/* Đầu trang: đợt + tình trạng */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Xử lý điểm</h2>
          <p className="text-sm text-slate-500 mt-1">Nạp tệp → đối chiếu và tính điểm → kiểm tra bảng điểm.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Đợt tuyển sinh"
            value={maDot}
            onChange={(e) => setMaDot(e.target.value)}
            className="h-9 px-3 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {dots.map((d) => (
              <option key={d.MaDot} value={d.MaDot}>
                {d.MaDot}
                {d.TrangThai === 'DangMo' ? ' (đang mở)' : d.TrangThai === 'DangXetTuyen' ? ' (đang xét)' : ' (đã khóa)'}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void tai()}
            title="Tải lại"
            className="h-9 w-9 flex items-center justify-center border border-slate-300 rounded-lg bg-white hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-slate-600" />
          </button>
        </div>
      </div>

      {duLieu && !moDot && (
        <div className="flex items-start gap-2 text-sm text-slate-700 bg-slate-100 border border-slate-200 rounded-xl px-4 py-3">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" />
          Đợt {duLieu.dot.MaDot} đã khóa dữ liệu: chỉ xem, không nạp tệp hay sửa điểm. Muốn sửa phải lập yêu cầu thay đổi.
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        {[
          { nhan: 'Hồ sơ trong đợt', so: dem.tong, mau: 'text-slate-900' },
          { nhan: 'Sẵn sàng xét tuyển', so: dem.sanSang, mau: 'text-emerald-700' },
          { nhan: 'Cần xử lý', so: dem.canXuLy, mau: dem.canXuLy ? 'text-amber-700' : 'text-slate-900' },
        ].map((o) => (
          <div key={o.nhan} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <div className="text-xs text-slate-500">{o.nhan}</div>
            <div className={`text-2xl font-bold tabular-nums ${o.mau}`}>{o.so}</div>
          </div>
        ))}
      </div>

      {/* Bước 1 */}
      <Buoc n={1} title="Nạp tệp từ hệ thống thi">
        <div className="grid md:grid-cols-2 gap-3">
          {(['DIEM', 'NGUYENVONG'] as Loai[]).map((l) => (
            <NapTep key={l} loai={l} khoa={!!duLieu && !moDot} lanCuoi={lanCuoi(l)} onNap={nap} />
          ))}
        </div>
      </Buoc>

      {/* Bước 2 */}
      <Buoc n={2} title="Đối chiếu và tính điểm xét tuyển">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={chay}
            disabled={!moDot || dangChay}
            className="h-10 px-5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-2 disabled:opacity-40 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {dangChay ? 'Đang chạy…' : 'Đối chiếu và tính điểm'}
          </button>
          <span className="text-sm text-slate-600">
            {duLieu && duLieu.chuaDoiChieu > 0 ? (
              <>
                Có <b>{duLieu.chuaDoiChieu}</b> dòng vừa nạp chưa đối chiếu.
              </>
            ) : (
              'Ghép dòng trong tệp với hồ sơ theo CCCD, rồi tính điểm 3 môn + ưu tiên.'
            )}
          </span>
        </div>

        {duLieu && duLieu.vanDe.length > 0 && (
          <div className="mt-4 border border-amber-200 bg-amber-50/60 rounded-xl">
            <button
              type="button"
              onClick={() => setMoVanDe(!moVanDe)}
              className="w-full px-4 py-2.5 flex flex-wrap items-center gap-2 text-left text-sm cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <span className="font-semibold text-amber-900">{duLieu.vanDe.length} dòng trong tệp không dùng được:</span>
              {nhomVanDe.map(([k, n]) => (
                <span key={k} className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-xs text-amber-900">
                  {k}: {n}
                </span>
              ))}
              <ChevronDown className={`w-4 h-4 ml-auto text-amber-800 transition-transform ${moVanDe ? 'rotate-180' : ''}`} />
            </button>
            {moVanDe && (
              <div className="max-h-64 overflow-auto border-t border-amber-200 bg-white rounded-b-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 sticky top-0">
                    <tr>
                      <th className="px-3 py-1.5 text-left font-semibold">Tệp</th>
                      <th className="px-3 py-1.5 text-left font-semibold">Dòng</th>
                      <th className="px-3 py-1.5 text-left font-semibold">Nội dung</th>
                      <th className="px-3 py-1.5 text-left font-semibold">Hồ sơ</th>
                      <th className="px-3 py-1.5 text-left font-semibold">Lý do</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {duLieu.vanDe.map((v) => (
                      <tr key={`${v.Loai}-${v.MaLan}-${v.Dong}`}>
                        <td className="px-3 py-1.5">{v.Loai}</td>
                        <td className="px-3 py-1.5 tabular-nums">
                          {v.Dong} <span className="text-slate-400">(lần {v.MaLan})</span>
                        </td>
                        <td className="px-3 py-1.5 font-mono">{v.NoiDung}</td>
                        <td className="px-3 py-1.5 font-mono">{v.MaHS || '—'}</td>
                        <td className="px-3 py-1.5 text-amber-800">{v.KetQua}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Buoc>

      {/* Bước 3 */}
      <Buoc
        n={3}
        title="Bảng điểm thí sinh"
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label="Lọc" className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
              {(
                [
                  ['TAT_CA', `Tất cả (${dem.tong})`],
                  ['CAN_XU_LY', `Cần xử lý (${dem.canXuLy})`],
                  ['SAN_SANG', `Sẵn sàng (${dem.sanSang})`],
                ] as Array<[Loc, string]>
              ).map(([k, nhan]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={loc === k}
                  onClick={() => setLoc(k)}
                  className={`h-8 px-3 font-semibold cursor-pointer ${loc === k ? 'bg-teal-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                >
                  {nhan}
                </button>
              ))}
            </div>
            <label className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                value={tim}
                onChange={(e) => setTim(e.target.value)}
                placeholder="Tìm tên, mã HS"
                className="h-8 w-40 pl-8 pr-2 text-xs border border-slate-300 rounded-lg"
              />
            </label>
          </div>
        }
      >
        {moDot && <p className="text-xs text-slate-500 -mt-2 mb-3">Bấm vào ô điểm để sửa, Enter để lưu. Điểm xét tuyển tự tính lại.</p>}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Thí sinh</th>
                <th className="px-3 py-2 text-left font-semibold">Tổ hợp</th>
                <th className="px-3 py-2 text-left font-semibold">Điểm thi</th>
                <th className="px-3 py-2 text-right font-semibold">Tổng 3 môn</th>
                <th className="px-3 py-2 text-right font-semibold">Điểm XT</th>
                <th className="px-3 py-2 text-left font-semibold">Tình trạng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hienThi.map((r) => (
                <tr key={r.MaHS} className="hover:bg-slate-50/60">
                  <td className="px-3 py-2">
                    <div className="font-medium text-slate-900">{r.HoTen}</div>
                    <div className="text-xs text-slate-500 font-mono">{r.MaHS}</div>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{r.MaToHop}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {r.mon.map((m) => (
                        <ODiem
                          key={m.MaMon}
                          ten={tenMon.get(m.MaMon) ?? m.MaMon}
                          diem={m.Diem}
                          sua={moDot && ['HOP_LE', 'DU_DK_XET', 'DA_NHAN', 'CHO_BO_SUNG'].includes(r.TrangThai)}
                          onLuu={(d) => suaDiem(r.MaHS, m.MaMon, d)}
                        />
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-600">{fmt(r.tong)}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-bold text-slate-900">{fmt(r.DiemXetTuyen)}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                        r.tinhTrang.loai === 'ok'
                          ? 'bg-emerald-50 text-emerald-700'
                          : r.tinhTrang.loai === 'warn'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {r.tinhTrang.loai === 'ok' && <Check className="w-3 h-3" />}
                      {r.tinhTrang.nhan}
                    </span>
                  </td>
                </tr>
              ))}
              {hienThi.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-slate-500">
                    {bang.length === 0 ? 'Đợt này chưa có hồ sơ.' : 'Không có thí sinh nào khớp bộ lọc.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {dem.sanSang > 0 && (
          <p className="mt-3 text-sm text-slate-600">
            Đủ điểm rồi thì nhờ Quản trị <b>khóa đợt</b>, sau đó sang mục <b>Điểm chuẩn</b>.
          </p>
        )}
      </Buoc>
    </div>
  );
}
