import { fmtDiem } from '../types/schema';
/* Tài liệu in theo Bảng 6.7 và mục 6.2.3: danh sách trúng tuyển, phiếu tiếp nhận nhập học, báo cáo thống kê,
   phiếu theo dõi hồ sơ, biên bản bàn giao học viên. Mỗi tài liệu có phần đầu, thân, cuối (mục 6.3). */
import { useEffect, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { apiGet, apiPost } from '../api/client';
import type { DatabaseState, MaNhomQuyen, TrangThaiHoSo } from '../types/schema';
import { LABELS_VUNG, SHORT_LABELS_TRANGTHAI_HOSO } from '../types/schema';

type Kind = 'TRUNG_TUYEN' | 'PHIEU_TIEP_NHAN' | 'THONG_KE' | 'THEO_DOI' | 'BAN_GIAO';

const TITLES: Record<Kind, string> = {
  TRUNG_TUYEN: 'DANH SÁCH THÍ SINH TRÚNG TUYỂN',
  PHIEU_TIEP_NHAN: 'PHIẾU TIẾP NHẬN NHẬP HỌC',
  THONG_KE: 'BÁO CÁO THỐNG KÊ HỒ SƠ TUYỂN SINH',
  THEO_DOI: 'PHIẾU THEO DÕI HỒ SƠ SƠ TUYỂN',
  BAN_GIAO: 'BIÊN BẢN BÀN GIAO HỒ SƠ HỌC VIÊN',
};

const ADMITTED: TrangThaiHoSo[] = ['TRUNG_TUYEN', 'CHO_PHUC_TRA', 'DA_NHAP_HOC', 'KHONG_NHAP_HOC'];
const CELL = 'border border-slate-400 px-2 py-1';
const INPUT = 'border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white';

interface BanGiao {
  MaBG: number;
  DonViNhan: string;
  MaNganh: string | null;
  NgayBG: string;
  NguoiLap: string;
  SoHV: number;
  DanhSach: string;
}

function Table({ head, rows }: { head: string[]; rows: Array<Array<string | number>> }) {
  return (
    <table className="w-full border-collapse text-xs">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} className={`${CELL} text-left`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((v, j) => (
              <td key={j} className={CELL}>
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Sheet({ title, sign, children }: { title: string; sign: [string, string]; children: React.ReactNode }) {
  return (
    <div className="mta-print-sheet bg-white border border-slate-200 rounded-2xl p-8 space-y-5 text-sm">
      <div className="text-center">
        <div className="text-xs">BỘ QUỐC PHÒNG</div>
        <div className="text-xs font-bold">HỌC VIỆN KỸ THUẬT QUÂN SỰ</div>
        <h2 className="mt-4 text-lg font-bold">{title}</h2>
        <div className="text-xs italic">Ngày lập: {new Date().toLocaleDateString('vi-VN')}</div>
      </div>
      {children}
      <div className="grid grid-cols-2 text-center text-xs pt-6">
        {sign.map((s, i) => (
          <div key={i}>
            <div className="font-bold">{s.split('|')[0]}</div>
            <div className="mt-1 italic">(Ký, ghi rõ họ tên)</div>
            <div className="mt-14">{s.split('|')[1] ?? ''}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TheoDoiBody({ db, maHS }: { db: DatabaseState; maHS: string }) {
  const hs = db.HOSO.find((h) => h.MaHS === maHS);
  if (!hs) return <p>Không tìm thấy hồ sơ.</p>;
  const ts = db.THISINH_CB.find((t) => t.MaTS === hs.MaTS);
  const lichSu = db.THEODOI_HS.filter((t) => t.MaHS === maHS);
  return (
    <>
      <Table
        head={['Mã hồ sơ', 'Họ và tên', 'Ngày sinh', 'Tổ hợp', 'Trạng thái hiện tại']}
        rows={[[hs.MaHS, ts?.HoTen ?? '', ts?.NgaySinh ?? '', hs.ToHop, SHORT_LABELS_TRANGTHAI_HOSO[hs.TrangThai]]]}
      />
      <Table
        head={['TT', 'Thời điểm', 'Trạng thái mới', 'Người thực hiện', 'Ghi chú']}
        rows={lichSu.map((l, i) => [
          i + 1,
          String(l.ThoiGian).replace('T', ' ').slice(0, 16),
          SHORT_LABELS_TRANGTHAI_HOSO[l.TrangThaiMoi] ?? l.TrangThaiMoi,
          l.NguoiThucHien,
          l.GhiChu ?? '',
        ])}
      />
    </>
  );
}

/** Phiếu theo dõi mở từ màn hình 3.1 Theo dõi hồ sơ */
export function PhieuTheoDoiModal({ db, maHS, officerName, onClose }: { db: DatabaseState; maHS: string; officerName: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl my-6 space-y-2">
        <div className="no-print flex justify-end gap-2">
          <button type="button" onClick={() => window.print()} className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg flex items-center gap-1.5 cursor-pointer">
            <Printer className="w-4 h-4" /> In phiếu
          </button>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-2 bg-white rounded-lg cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <Sheet title={TITLES.THEO_DOI} sign={[`NGƯỜI LẬP|${officerName}`, 'NGƯỜI CÓ TRÁCH NHIỆM']}>
          <TheoDoiBody db={db} maHS={maHS} />
        </Sheet>
      </div>
    </div>
  );
}

interface Props {
  db: DatabaseState;
  officerName: string;
  role: MaNhomQuyen;
  onError: (err: unknown) => void;
  onDone: (message: string) => void;
}

export function InTaiLieu({ db, officerName, role, onError, onDone }: Props) {
  const [kind, setKind] = useState<Kind>('TRUNG_TUYEN');
  const [maHS, setMaHS] = useState('');
  const [banGiao, setBanGiao] = useState<BanGiao[]>([]);
  const [maBG, setMaBG] = useState<number | null>(null);
  const canHandOver = role === 'TIEP_NHAN_NH' || role === 'LANH_DAO';

  useEffect(() => {
    if (kind !== 'BAN_GIAO') return;
    apiGet<{ rows: BanGiao[] }>('/r/bangiao')
      .then((r) => setBanGiao(r.rows))
      .catch(onError);
  }, [kind, onError]);

  const people = new Map(db.THISINH_CB.map((t) => [t.MaTS, t]));
  const majors = new Map(db.NGANH.map((n) => [n.MaNganh, n.TenNganh]));
  const units = new Map(db.DONVI_ST.map((d) => [d.MaDV, d.TenDV]));
  const admitted = db.HOSO.filter((h) => ADMITTED.includes(h.TrangThai)).sort(
    (a, b) => (b.DiemXetTuyen ?? 0) - (a.DiemXetTuyen ?? 0)
  );
  const dossier = admitted.find((h) => h.MaHS === maHS) ?? admitted[0];
  const tracked = db.HOSO.find((h) => h.MaHS === maHS) ?? db.HOSO[0];
  const states = [...new Set(db.HOSO.map((h) => h.TrangThai))];
  const bb = banGiao.find((b) => b.MaBG === maBG) ?? banGiao[0];
  const bbRows = (bb?.DanhSach ?? '')
    .split('; ')
    .filter(Boolean)
    .map((item) => {
      const code = item.split(' ')[0];
      const hs = db.HOSO.find((h) => h.MaHS === code);
      const ts = hs && people.get(hs.MaTS);
      return [code, item.slice(code.length + 1), ts?.NgaySinh ?? '', hs?.MaNganh ? (majors.get(hs.MaNganh) ?? hs.MaNganh) : ''];
    });

  const xuatCsv = async () => {
    if (!bb) return;
    try {
      const r = await apiPost<{ nguoiXuat: string }>('/xuat', {
        loai: 'BANGIAO',
        soBanGhi: bbRows.length,
        lyDo: `Bàn giao học viên cho ${bb.DonViNhan} (biên bản số ${bb.MaBG})`,
      });
      const csv = ['MaHS,HoTen,NgaySinh,Nganh', ...bbRows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')), `"Xuất bởi: ${r.nguoiXuat}"`].join('\r\n');
      const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `bangiao_${bb.MaBG}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      onDone('Đã xuất tệp bàn giao (đã ghi nhật ký).');
    } catch (err) {
      onError(err);
    }
  };

  const sign: [string, string] =
    kind === 'BAN_GIAO' ? [`BÊN GIAO|${officerName}`, `BÊN NHẬN|${bb?.DonViNhan ?? ''}`] : [`NGƯỜI LẬP|${officerName}`, 'NGƯỜI CÓ TRÁCH NHIỆM'];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap gap-2 items-center">
        <select aria-label="Loại tài liệu" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={INPUT}>
          <option value="TRUNG_TUYEN">Danh sách trúng tuyển</option>
          <option value="PHIEU_TIEP_NHAN">Phiếu tiếp nhận nhập học</option>
          <option value="THONG_KE">Báo cáo thống kê</option>
          <option value="THEO_DOI">Phiếu theo dõi hồ sơ</option>
          {canHandOver && <option value="BAN_GIAO">Biên bản bàn giao học viên</option>}
        </select>
        {kind === 'PHIEU_TIEP_NHAN' && (
          <select aria-label="Thí sinh" value={dossier?.MaHS ?? ''} onChange={(e) => setMaHS(e.target.value)} className={INPUT}>
            {admitted.map((h) => (
              <option key={h.MaHS} value={h.MaHS}>
                {h.MaHS} — {people.get(h.MaTS)?.HoTen}
              </option>
            ))}
          </select>
        )}
        {kind === 'THEO_DOI' && (
          <select aria-label="Hồ sơ" value={tracked?.MaHS ?? ''} onChange={(e) => setMaHS(e.target.value)} className={INPUT}>
            {db.HOSO.map((h) => (
              <option key={h.MaHS} value={h.MaHS}>
                {h.MaHS} — {people.get(h.MaTS)?.HoTen}
              </option>
            ))}
          </select>
        )}
        {kind === 'BAN_GIAO' && (
          <select aria-label="Biên bản" value={bb?.MaBG ?? ''} onChange={(e) => setMaBG(Number(e.target.value))} className={INPUT}>
            {banGiao.map((b) => (
              <option key={b.MaBG} value={b.MaBG}>
                Số {b.MaBG} — {b.DonViNhan}
              </option>
            ))}
          </select>
        )}
        <div className="ml-auto flex gap-2">
          {kind === 'BAN_GIAO' && role === 'TIEP_NHAN_NH' && bb && (
            <button type="button" onClick={xuatCsv} className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg flex items-center gap-1.5 cursor-pointer">
              <Download className="w-4 h-4" /> Xuất tệp CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> In tài liệu
          </button>
        </div>
      </div>

      <Sheet title={TITLES[kind]} sign={sign}>
        {kind === 'TRUNG_TUYEN' &&
          (admitted.length === 0 ? (
            <p>Chưa có thí sinh trúng tuyển (kết quả chỉ có sau khi công bố).</p>
          ) : (
            <Table
              head={['TT', 'Mã hồ sơ', 'Họ và tên', 'Ngày sinh', 'Vùng', 'Điểm XT']}
              rows={admitted.map((h, i) => [
                i + 1,
                h.MaHS,
                people.get(h.MaTS)?.HoTen ?? '',
                people.get(h.MaTS)?.NgaySinh ?? '',
                people.get(h.MaTS) ? LABELS_VUNG[people.get(h.MaTS)!.Vung] : '',
                fmtDiem(h.DiemXetTuyen),
              ])}
            />
          ))}

        {kind === 'PHIEU_TIEP_NHAN' &&
          (dossier ? (
            <Table
              head={['Nội dung', 'Thông tin']}
              rows={[
                ['Mã hồ sơ / mã giấy báo', dossier.MaHS],
                ['Họ và tên', people.get(dossier.MaTS)?.HoTen ?? ''],
                ['Ngày sinh', people.get(dossier.MaTS)?.NgaySinh ?? ''],
                ['Ngành (phân sau nhập học)', dossier.MaNganh ? (majors.get(dossier.MaNganh) ?? dossier.MaNganh) : 'Chưa phân'],
                ['Đơn vị sơ tuyển', units.get(dossier.MaDV) ?? dossier.MaDV],
                ['Ngày đến', db.NHAPHOC.find((n) => n.MaHS === dossier.MaHS)?.NgayDen || 'Chưa đến'],
                ['Trạng thái', SHORT_LABELS_TRANGTHAI_HOSO[dossier.TrangThai]],
              ]}
            />
          ) : (
            <p>Chưa có thí sinh trúng tuyển.</p>
          ))}

        {kind === 'THONG_KE' && (
          <Table
            head={['Đơn vị sơ tuyển', 'Tổng', ...states.map((s) => SHORT_LABELS_TRANGTHAI_HOSO[s])]}
            rows={db.DONVI_ST.map((d) => {
              const list = db.HOSO.filter((h) => h.MaDV === d.MaDV);
              return [d.TenDV, list.length, ...states.map((s) => list.filter((h) => h.TrangThai === s).length)];
            })}
          />
        )}

        {kind === 'THEO_DOI' && tracked && <TheoDoiBody db={db} maHS={tracked.MaHS} />}

        {kind === 'BAN_GIAO' &&
          (bb ? (
            <>
              <p className="text-xs">
                Biên bản số {bb.MaBG}, ngày {bb.NgayBG}. Bên giao: Ban Tiếp nhận. Bên nhận: <strong>{bb.DonViNhan}</strong>. Số học
                viên: {bb.SoHV}.
              </p>
              <Table head={['Mã hồ sơ', 'Họ và tên', 'Ngày sinh', 'Ngành']} rows={bbRows} />
            </>
          ) : (
            <p>Chưa có biên bản. Lập biên bản ở mục 5.3.</p>
          ))}
      </Sheet>
    </div>
  );
}
