/* CN3.1–3.3 – Xử lý điểm: nạp tệp (kiểm tra số bản ghi, tổng điểm, mã băm – KS03) → đối chiếu → tính điểm */
import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Check, FileUp, GitCompare, X } from 'lucide-react';
import { apiGet, apiPost } from '../api/client';
import type { DatabaseState } from '../types/schema';

interface Props {
  db: DatabaseState;
  onChanged: () => Promise<void>;
  onError: (err: unknown) => void;
  onDone: (message: string) => void;
}

type Loai = 'DIEM' | 'NGUYENVONG';

const INPUT = 'w-full h-9 border border-slate-300 rounded-lg px-3 text-sm bg-white';
const HEADERS: Record<Loai, string> = { DIEM: 'CCCD,MaMon,NamThi,Diem', NGUYENVONG: 'CCCD,MaDot,ThuTu,MaToHop' };
const LOAI_TEN: Record<Loai, string> = { DIEM: 'Điểm thi', NGUYENVONG: 'Nguyện vọng' };

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface Tep {
  ten: string;
  noiDung: string;
  maBam: string;
  dong: string[][];
  tongDiem: number;
}

function StepHead({ n, title, done }: { n: number; title: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${
          done ? 'bg-teal-700 text-white' : 'bg-slate-200 text-slate-600'
        }`}
      >
        {done ? <Check className="w-4 h-4" /> : n}
      </span>
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
    </div>
  );
}

function Match({ ok }: { ok: boolean | null }) {
  if (ok === null) return null;
  return ok ? (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
      <Check className="w-3.5 h-3.5" /> Khớp
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
      <X className="w-3.5 h-3.5" /> Không khớp
    </span>
  );
}

export function NhapTepDiem({ db, onChanged, onError, onDone }: Props) {
  const [loai, setLoai] = useState<Loai>('DIEM');
  const [tep, setTep] = useState<Tep | null>(null);
  const [soBanGhi, setSoBanGhi] = useState('');
  const [tongDiem, setTongDiem] = useState('');
  const [maBam, setMaBam] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [daNap, setDaNap] = useState<string | null>(null);

  const dotMo = db.DOTTS.filter((d) => d.TrangThai === 'DangMo');
  const [maDot, setMaDot] = useState(dotMo[0]?.MaDot ?? '');
  const [ketQua, setKetQua] = useState<Array<[string, number]> | null>(null);
  const [daTinh, setDaTinh] = useState<string | null>(null);

  useEffect(() => {
    if (!maDot && dotMo[0]) setMaDot(dotMo[0].MaDot);
  }, [dotMo, maDot]);

  const chonTep = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setDaNap(null);
    if (!file) return setTep(null);
    const noiDung = await file.text();
    const dong = noiDung
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(1)
      .map((l) => l.split(',').map((x) => x.trim()));
    const tong = Math.round(dong.reduce((s, c) => s + (Number(c[3]) || 0), 0) * 100) / 100;
    setTep({ ten: file.name, noiDung, maBam: await sha256(noiDung), dong, tongDiem: tong });
  };

  const khopSo = tep && soBanGhi ? Number(soBanGhi) === tep.dong.length : null;
  const khopTong = tep && loai === 'DIEM' && tongDiem ? Math.round(Number(tongDiem) * 100) / 100 === tep.tongDiem : null;
  const khopBam = tep && maBam.trim() ? maBam.trim().toLowerCase() === tep.maBam : null;
  const duocNap = !!tep && khopSo === true && (loai !== 'DIEM' || khopTong === true) && khopBam !== false;

  const nap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tep) return;
    setBusy('nap');
    try {
      const res = await apiPost<{ maLan: number; soBanGhi: number }>('/tep', {
        loai,
        tenTep: tep.ten,
        noiDung: tep.noiDung,
        soBanGhi: Number(soBanGhi),
        tongDiem: loai === 'DIEM' ? Number(tongDiem) : undefined,
        maBam: maBam.trim(),
      });
      setDaNap(`Lần nạp ${res.maLan}: ${res.soBanGhi} dòng ${LOAI_TEN[loai].toLowerCase()}.`);
      onDone('Đã nạp tệp.');
    } catch (err) {
      onError(err);
    } finally {
      setBusy(null);
    }
  };

  const taiKetQua = async () => {
    const r = await apiGet<{ rows: Array<{ KetQua: string | null }> }>('/r/doichieu');
    const dem = new Map<string, number>();
    for (const row of r.rows) dem.set(row.KetQua ?? 'Chưa đối chiếu', (dem.get(row.KetQua ?? 'Chưa đối chiếu') ?? 0) + 1);
    setKetQua([...dem.entries()].sort((a, b) => b[1] - a[1]));
  };

  const chay = async (action: 'doichieu' | 'tinh') => {
    if (!maDot) return;
    setBusy(action);
    try {
      await apiPost(`/r/doichieu/${action}`, { values: { MaDot: maDot } });
      if (action === 'doichieu') {
        await taiKetQua();
        onDone('Đã đối chiếu.');
      } else {
        setDaTinh(`Đã tính điểm xét tuyển cho đợt ${maDot}.`);
        onDone('Đã tính điểm theo lô.');
      }
      await onChanged();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(null);
    }
  };

  const xemTruoc = useMemo(() => tep?.dong.slice(0, 5) ?? [], [tep]);
  const cot = HEADERS[loai].split(',');

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Xử lý điểm</h2>
        <p className="text-sm text-slate-500 mt-1">Nạp tệp → đối chiếu → tính điểm xét tuyển.</p>
      </div>

      {/* Bước 1 */}
      <form onSubmit={nap} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <StepHead n={1} title="Nạp tệp CSV" done={!!daNap} />

        <div className="flex flex-wrap items-center gap-3">
          <div role="radiogroup" aria-label="Loại tệp" className="flex rounded-lg border border-slate-300 overflow-hidden">
            {(['DIEM', 'NGUYENVONG'] as Loai[]).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={loai === l}
                onClick={() => {
                  setLoai(l);
                  setDaNap(null);
                }}
                className={`h-9 px-4 text-sm font-semibold cursor-pointer ${
                  loai === l ? 'bg-teal-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {LOAI_TEN[l]}
              </button>
            ))}
          </div>
          <label className="h-9 px-4 inline-flex items-center gap-2 text-sm font-medium border border-dashed border-slate-400 rounded-lg cursor-pointer hover:bg-slate-50">
            <FileUp className="w-4 h-4 text-teal-700" />
            {tep ? tep.ten : 'Chọn tệp…'}
            <input type="file" accept=".csv,text/csv" onChange={chonTep} className="sr-only" />
          </label>
          <span className="text-xs text-slate-500 font-mono">{HEADERS[loai]}</span>
        </div>

        {tep && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  {cot.map((c) => (
                    <th key={c} className="px-3 py-1.5 text-left font-semibold">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {xemTruoc.map((d, i) => (
                  <tr key={i}>
                    {cot.map((_, j) => (
                      <td key={j} className="px-3 py-1.5">
                        {d[j] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-3 py-1.5 bg-slate-50 text-xs text-slate-500">
              {tep.dong.length} dòng{loai === 'DIEM' && <> · tổng điểm {tep.tongDiem}</>}
              {tep.dong.length > 5 && <> · hiển thị 5 dòng đầu</>}
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-3">
          <label className="text-xs font-semibold text-slate-600">
            <span className="flex items-center justify-between">
              Số bản ghi theo biên bản <Match ok={khopSo} />
            </span>
            <input type="number" required min={1} value={soBanGhi} onChange={(e) => setSoBanGhi(e.target.value)} className={`${INPUT} mt-1`} />
          </label>
          {loai === 'DIEM' && (
            <label className="text-xs font-semibold text-slate-600">
              <span className="flex items-center justify-between">
                Tổng điểm theo biên bản <Match ok={khopTong} />
              </span>
              <input type="number" step="any" required value={tongDiem} onChange={(e) => setTongDiem(e.target.value)} className={`${INPUT} mt-1`} />
            </label>
          )}
          <label className="text-xs font-semibold text-slate-600">
            <span className="flex items-center justify-between">
              Mã băm kèm tệp <Match ok={khopBam} />
            </span>
            <input value={maBam} onChange={(e) => setMaBam(e.target.value)} placeholder="Không bắt buộc" className={`${INPUT} mt-1 font-mono`} />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy !== null || !duocNap}
            className="h-9 px-5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {busy === 'nap' ? 'Đang nạp…' : 'Nạp tệp'}
          </button>
          {daNap && <span className="text-sm text-emerald-700">{daNap}</span>}
        </div>
      </form>

      {/* Bước 2 + 3 */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StepHead n={2} title="Đối chiếu với hồ sơ sơ tuyển" done={!!ketQua} />
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            Đợt
            <select value={maDot} onChange={(e) => setMaDot(e.target.value)} className="h-9 px-3 text-sm border border-slate-300 rounded-lg bg-white">
              {dotMo.length === 0 && <option value="">Không có đợt đang mở</option>}
              {dotMo.map((d) => (
                <option key={d.MaDot} value={d.MaDot}>
                  Đợt {d.Nam}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy !== null || !maDot}
            onClick={() => chay('doichieu')}
            className="h-9 px-4 text-sm font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <GitCompare className="w-4 h-4" />
            {busy === 'doichieu' ? 'Đang đối chiếu…' : 'Chạy đối chiếu'}
          </button>
          {ketQua &&
            ketQua.map(([k, n]) => (
              <span
                key={k}
                className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                  k === 'Đã nạp' || k === 'Hợp lệ' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                }`}
              >
                {k}: {n}
              </span>
            ))}
        </div>

        <div className="pt-4 border-t border-slate-100">
          <StepHead n={3} title="Tính điểm xét tuyển (cộng điểm ưu tiên)" done={!!daTinh} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy !== null || !maDot}
              onClick={() => chay('tinh')}
              className="h-9 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              {busy === 'tinh' ? 'Đang tính…' : 'Tính điểm theo lô'}
            </button>
            {daTinh && <span className="text-sm text-emerald-700">{daTinh} Sang mục Điểm chuẩn để xét tuyển.</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
