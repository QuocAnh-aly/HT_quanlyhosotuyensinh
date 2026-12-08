import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { ReceivedApplicationSummary } from '../../../hooks/useAdmissionStore';
import type {
  DatabaseState,
  GioiTinh,
  ToHopXetTuyen,
  VungTuyenSinh,
} from '../../../types/schema';
import {
  LABELS_GIOITINH,
  LABELS_VUNG,
  SHORT_LABELS_TRANGTHAI_HOSO,
} from '../../../types/schema';
import {
  type IntakeCandidateDraft,
  REQUIRED_DOCUMENTS,
  type SimulatedSignedBatchPackage,
  loiToHop,
  toHopXetTuyen,
  buildSimulatedSignedBatch,
  evaluateIntakeRules,
} from '../../../utils/intakeValidation';
import { sha256Hex } from '../../../utils/crypto';
import { PrintDocumentModal, type PrintDocumentType } from './PrintDocumentModal';

interface TiepNhanHoSoViewProps {
  db: DatabaseState;
  officerName: string;
  canReceive: boolean;
  onReceiveSingle: (
    draft: IntakeCandidateDraft
  ) => Promise<{ ok: boolean; error?: string; received?: ReceivedApplicationSummary }>;
  onReceiveBatch: (
    drafts: IntakeCandidateDraft[],
    batchFileName: string
  ) => Promise<ReceivedApplicationSummary[]>;
  onInspectCreated: (maHS: string) => void;
}

export function TiepNhanHoSoView({
  db,
  officerName,
  canReceive,
  onReceiveSingle,
  onReceiveBatch,
  onInspectCreated,
}: TiepNhanHoSoViewProps) {
  // Dispatch header context
  const [maDot, setMaDot] = useState(db.DOTTS[0]?.MaDot ?? 'DOT2026');
  const [maDV, setMaDV] = useState(db.DONVI_ST[0]?.MaDV ?? 'DV_A');
  const [soCongVan, setSoCongVan] = useState('128/CV-TSQSA');

  // Input mode: single vs batch
  const [inputMode, setInputMode] = useState<'SINGLE' | 'BATCH'>('SINGLE');

  // Single form state
  const [hoTen, setHoTen] = useState('');
  const [cccd, setCccd] = useState('');
  const [ngaySinh, setNgaySinh] = useState('2008-05-15');
  const [gioiTinh, setGioiTinh] = useState<GioiTinh>('Nam');
  const [vung, setVung] = useState<VungTuyenSinh>('MienBac');
  const [toHop, setToHop] = useState<ToHopXetTuyen>(() => toHopXetTuyen(db)[0] ?? 'A00');
  // Danh mục tổ hợp tải xong hoặc thay đổi: chọn tổ hợp hợp lệ đầu tiên nếu tổ hợp đang chọn không còn dùng
  useEffect(() => {
    const ds = toHopXetTuyen(db);
    if (ds.length && !ds.includes(toHop)) setToHop(ds[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.TOHOP]);
  const [diaChi, setDiaChi] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [sucKhoeDat, setSucKhoeDat] = useState(true);
  const [sucKhoeMoTa, setSucKhoeMoTa] = useState('Loại 1 — Thị lực 10/10, thể lực tốt');
  const [lyLichDat, setLyLichDat] = useState(true);
  const [lyLichMoTa, setLyLichMoTa] = useState('Chính trị rõ ràng, đủ tiêu chuẩn sơ tuyển');
  const [checkedDocIds, setCheckedDocIds] = useState<string[]>(
    REQUIRED_DOCUMENTS.map((d) => d.id)
  );
  const [ghiChu, setGhiChu] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Batch simulation state
  const [batchCounter, setBatchCounter] = useState(1);
  const [simulatedBatch, setSimulatedBatch] = useState<SimulatedSignedBatchPackage | null>(null);

  // Last received session records (for immediate printing)
  const [recentReceived, setRecentReceived] = useState<ReceivedApplicationSummary[]>([]);
  const [printPreview, setPrintPreview] = useState<{
    docType: PrintDocumentType;
    items: ReceivedApplicationSummary[];
  } | null>(null);

  const dvMap = useMemo(
    () => new Map(db.DONVI_ST.map((d) => [d.MaDV, d.TenDV])),
    [db.DONVI_ST]
  );

  const currentDraft: IntakeCandidateDraft = useMemo(
    () => ({
      HoTen: hoTen,
      NgaySinh: ngaySinh,
      GioiTinh: gioiTinh,
      Vung: vung,
      MaDot: maDot,
      MaDV: maDV,
      SoCongVan: soCongVan,
      ToHop: toHop,
      CCCD: cccd,
      DiaChi: diaChi,
      SoDienThoai: soDienThoai,
      SucKhoeDat: sucKhoeDat,
      SucKhoeMoTa: sucKhoeMoTa,
      LyLichDat: lyLichDat,
      LyLichMoTa: lyLichMoTa,
      CheckedDocIds: checkedDocIds,
      GhiChu: ghiChu,
    }),
    [
      cccd,
      checkedDocIds,
      diaChi,
      soDienThoai,
      ghiChu,
      gioiTinh,
      hoTen,
      lyLichDat,
      lyLichMoTa,
      maDV,
      maDot,
      ngaySinh,
      soCongVan,
      sucKhoeDat,
      sucKhoeMoTa,
      toHop,
      vung,
    ]
  );

  const liveEval = useMemo(() => evaluateIntakeRules(currentDraft, db), [currentDraft, db]);

  const batchEvaluations = useMemo(() => {
    if (!simulatedBatch) return [];
    const seen = new Set<string>();
    return simulatedBatch.records.map((rec) => {
      const ev = evaluateIntakeRules(rec, db, seen);
      if (ev.canAccept) {
        seen.add(sha256Hex(rec.CCCD.replace(/\s+/g, '')));
      }
      return { rec, ev };
    });
  }, [db, simulatedBatch]);

  const toggleDoc = (docId: string) => {
    setCheckedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  /* Tự lưu bản nháp 30 giây/lần trong phiên trình duyệt (mục 4.2.2) */
  const DRAFT_KEY = 'mta_tsqs_nhap_tiep_nhan';
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const draftRef = useRef<Record<string, unknown>>({});
  draftRef.current = { maDot, maDV, soCongVan, hoTen, cccd, ngaySinh, gioiTinh, vung, toHop, diaChi, soDienThoai, sucKhoeDat, sucKhoeMoTa, lyLichDat, lyLichMoTa, checkedDocIds, ghiChu };
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null');
      if (d) {
        setMaDot(d.maDot); setMaDV(d.maDV); setSoCongVan(d.soCongVan); setHoTen(d.hoTen); setCccd(d.cccd);
        setNgaySinh(d.ngaySinh); setGioiTinh(d.gioiTinh); setVung(d.vung); setToHop(d.toHop);
        setDiaChi(d.diaChi); setSoDienThoai(d.soDienThoai ?? ''); setSucKhoeDat(d.sucKhoeDat); setSucKhoeMoTa(d.sucKhoeMoTa);
        setLyLichDat(d.lyLichDat); setLyLichMoTa(d.lyLichMoTa); setCheckedDocIds(d.checkedDocIds); setGhiChu(d.ghiChu);
        setDraftNote(`Đã khôi phục bản nháp lưu lúc ${d.luc}.`);
      }
    } catch {
      sessionStorage.removeItem(DRAFT_KEY);
    }
    const id = window.setInterval(() => {
      const d = draftRef.current;
      if (!d.hoTen && !d.cccd) return;
      const luc = new Date().toLocaleTimeString('vi-VN');
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, luc }));
      setDraftNote(`Bản nháp tự lưu lúc ${luc}.`);
    }, 30_000);
    return () => window.clearInterval(id);
    // chỉ chạy khi mở màn hình
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const res = await onReceiveSingle(currentDraft);
    if (!res.ok) {
      setSubmitError(res.error ?? 'Không thể tiếp nhận hồ sơ.');
      return;
    }
    if (res.received) {
      setRecentReceived((prev) => [res.received!, ...prev]);
      sessionStorage.removeItem(DRAFT_KEY);
      setDraftNote(null);
      setHoTen('');
      setCccd('');
      setDiaChi('');
      setSoDienThoai('');
      setGhiChu('');
      setSucKhoeDat(true);
      setLyLichDat(true);
      setCheckedDocIds(REQUIRED_DOCUMENTS.map((d) => d.id));
    }
  };

  const handleTriggerBatchSimulation = () => {
    const tenDV = dvMap.get(maDV) ?? maDV;
    const pkg = buildSimulatedSignedBatch(maDot, maDV, tenDV, soCongVan, batchCounter);
    setSimulatedBatch(pkg);
    setInputMode('BATCH');
  };

  const handleConfirmBatchImport = async () => {
    if (!simulatedBatch) return;
    const created = await onReceiveBatch(simulatedBatch.records, simulatedBatch.fileName);
    if (created.length > 0) {
      setRecentReceived((prev) => [...created, ...prev]);
      setBatchCounter((c) => c + 1);
      setSimulatedBatch(null);
    }
  };

  // Fallback items for print buttons when user clicks Print directly before adding a new record
  const getPrintableItems = (docType: PrintDocumentType): ReceivedApplicationSummary[] => {
    if (docType === 'PHIEU_BO_SUNG') {
      const fromRecent = recentReceived.filter((r) => r.TrangThai === 'CHO_BO_SUNG');
      if (fromRecent.length > 0) return fromRecent;
      const fromDb = db.HOSO.filter((h) => h.TrangThai === 'CHO_BO_SUNG').map((h) => {
        const ts = db.THISINH_CB.find((t) => t.MaTS === h.MaTS);
        const bm = db.THISINH_BM.find((b) => b.MaTS === h.MaTS);
        return {
          MaHS: h.MaHS,
          MaTS: h.MaTS,
          HoTen: ts?.HoTen ?? h.MaTS,
          CCCD_Masked: bm?.CCCD_Masked ?? '************',
          MaDot: h.MaDot,
          MaDV: h.MaDV,
          SoCongVan: h.SoCongVan ?? soCongVan,
          ToHop: h.ToHop,
          DiemXetTuyen: h.DiemXetTuyen,
          TrangThai: h.TrangThai,
          NgayNhan: h.NgayNhan,
          GiayToThieu: h.GiayToThieu ?? ['Phiếu khám sức khỏe sơ tuyển quân sự'],
          LyDo: 'Thiếu giấy tờ bắt buộc theo quy định sơ tuyển',
        };
      });
      return fromDb;
    }

    if (recentReceived.length > 0) return recentReceived;
    return db.HOSO.slice(0, 5).map((h) => {
      const ts = db.THISINH_CB.find((t) => t.MaTS === h.MaTS);
      const bm = db.THISINH_BM.find((b) => b.MaTS === h.MaTS);
      return {
        MaHS: h.MaHS,
        MaTS: h.MaTS,
        HoTen: ts?.HoTen ?? h.MaTS,
        CCCD_Masked: bm?.CCCD_Masked ?? '************',
        MaDot: h.MaDot,
        MaDV: h.MaDV,
        SoCongVan: h.SoCongVan ?? soCongVan,
        ToHop: h.ToHop,
        DiemXetTuyen: h.DiemXetTuyen,
        TrangThai: h.TrangThai,
        NgayNhan: h.NgayNhan,
        GiayToThieu: h.GiayToThieu ?? [],
        LyDo: '',
      };
    });
  };

  if (!canReceive) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center">
        <p className="text-sm font-semibold text-[#1E293B]">
          Tài khoản hiện tại không thuộc Ban Thư ký — Tổ tiếp nhận.
        </p>
        <p className="text-xs text-[#64748B] mt-1">
          Vui lòng sử dụng màn hình <strong>Theo dõi hồ sơ</strong> để tra cứu hoặc đăng nhập tài
          khoản <span className="font-mono">thuky_tiepnhan</span> để thực hiện tiếp nhận hồ sơ mới.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Dispatch Info & Print Actions */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Đợt và công văn gửi
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setPrintPreview({
                  docType: 'BIEN_NHAN',
                  items: getPrintableItems('BIEN_NHAN'),
                })
              }
              className="h-9 px-3.5 text-xs font-medium text-[#0F766E] bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] rounded flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In Biên nhận hồ sơ</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPrintPreview({
                  docType: 'PHIEU_BO_SUNG',
                  items: getPrintableItems('PHIEU_BO_SUNG'),
                })
              }
              className="h-9 px-3.5 text-xs font-medium text-[#9A3412] bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] rounded flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In Phiếu yêu cầu bổ sung</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="tn-dot" className="block text-xs font-medium text-[#334155] mb-1">
              Đợt tuyển sinh <span className="text-[#B91C1C]">*</span>
            </label>
            <select
              id="tn-dot"
              value={maDot}
              onChange={(e) => setMaDot(e.target.value)}
              className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#CBD5E1] rounded"
            >
              {db.DOTTS.map((d) => (
                <option key={d.MaDot} value={d.MaDot}>
                  {d.MaDot} — Năm {d.Nam}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tn-dv" className="block text-xs font-medium text-[#334155] mb-1">
              Đơn vị gửi <span className="text-[#B91C1C]">*</span>
            </label>
            <select
              id="tn-dv"
              value={maDV}
              onChange={(e) => {
                setMaDV(e.target.value);
                setVung(e.target.value === 'DV_B' ? 'MienNam' : 'MienBac');
              }}
              className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded"
            >
              {db.DONVI_ST.map((d) => (
                <option key={d.MaDV} value={d.MaDV}>
                  {d.MaDV} — {d.TenDV}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tn-cv" className="block text-xs font-medium text-[#334155] mb-1">
              Số công văn gửi <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="tn-cv"
              type="text"
              required
              value={soCongVan}
              onChange={(e) => setSoCongVan(e.target.value)}
              placeholder="VD: 128/CV-TSQSA"
              className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#CBD5E1] rounded"
            />
          </div>
        </div>

        {/* Mode Switcher: Single vs Simulated Signed Batch */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl">
            <button
              type="button"
              onClick={() => setInputMode('SINGLE')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                inputMode === 'SINGLE'
                  ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Nhập từng hồ sơ mới</span>
            </button>
            <button
              type="button"
              onClick={handleTriggerBatchSimulation}
              className={`px-3.5 py-1.5 text-xs font-medium rounded flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                inputMode === 'BATCH'
                  ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Nhập theo lô (mô phỏng tệp ký số từ Ban TSQS tỉnh)</span>
            </button>
          </div>

          <div className="text-xs text-[#64748B]">
            Tự động phân loại:{' '}
            <span className="font-mono font-semibold text-[#0F766E]">
              DA_NHAN → HOP_LE / CHO_BO_SUNG / TRA_LAI
            </span>
          </div>
        </div>
      </div>

      {/* Mode 1: Single Intake Form + Live Validation Engine Panel */}
      {inputMode === 'SINGLE' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSingleSubmit}
            className="xl:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-5"
          >
            <div className="pb-3 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Nhập hồ sơ mới
              </h3>
              <span className="text-xs text-[#64748B]">
                Các trường đánh dấu <span className="text-[#B91C1C] font-bold">*</span> là bắt buộc
              </span>
            </div>

            {draftNote && <p className="text-xs text-slate-500">{draftNote}</p>}
            {submitError && (
              <div
                role="alert"
                className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded text-xs text-[#991B1B] flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="s-hoten" className="block text-xs font-medium text-[#334155] mb-1">
                  Họ và tên thí sinh <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="s-hoten"
                  type="text"
                  required
                  value={hoTen}
                  onChange={(e) => setHoTen(e.target.value)}
                  placeholder="VD: Nguyễn Văn Thành"
                  className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded"
                />
              </div>

              <div>
                <label htmlFor="s-cccd" className="block text-xs font-medium text-[#334155] mb-1">
                  Số CCCD (12 số) <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="s-cccd"
                  type="text"
                  required
                  maxLength={12}
                  value={cccd}
                  onChange={(e) => setCccd(e.target.value)}
                  placeholder="001208991122"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#CBD5E1] rounded"
                />
              </div>

              <div>
                <label htmlFor="s-ns" className="block text-xs font-medium text-[#334155] mb-1">
                  Ngày sinh <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="s-ns"
                  type="date"
                  required
                  value={ngaySinh}
                  onChange={(e) => setNgaySinh(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#CBD5E1] rounded"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="s-gt" className="block text-xs font-medium text-[#334155] mb-1">
                    Giới tính <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="s-gt"
                    value={gioiTinh}
                    onChange={(e) => setGioiTinh(e.target.value as GioiTinh)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    <option value="Nam">Nam</option>
                    <option value="Nu">Nữ</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="s-vung" className="block text-xs font-medium text-[#334155] mb-1">
                    Vùng tuyển sinh <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="s-vung"
                    value={vung}
                    onChange={(e) => setVung(e.target.value as VungTuyenSinh)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    <option value="MienBac">Miền Bắc</option>
                    <option value="MienNam">Miền Nam</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="s-tohop" className="block text-xs font-medium text-[#334155] mb-1">
                  Tổ hợp xét tuyển <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="s-tohop"
                  value={toHop}
                  onChange={(e) => setToHop(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-[#CBD5E1] rounded"
                >
                  {db.TOHOP.filter((t) => t.DungXetTuyen).map((t) => (
                    <option key={t.MaToHop} value={t.MaToHop}>
                      {t.MaToHop} ({t.Mon})
                    </option>
                  ))}
                  {db.TOHOP.some((t) => !t.DungXetTuyen) && (
                    <optgroup label="Không dùng xét tuyển">
                      {db.TOHOP.filter((t) => !t.DungXetTuyen).map((t) => (
                        <option key={t.MaToHop} value={t.MaToHop} disabled>
                          {t.MaToHop} ({t.Mon || 'chưa đủ môn'})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="s-diachi" className="block text-xs font-medium text-[#334155] mb-1">
                  Địa chỉ thường trú <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="s-diachi"
                  type="text"
                  required
                  value={diaChi}
                  onChange={(e) => setDiaChi(e.target.value)}
                  placeholder="Số nhà, xã/phường, tỉnh/thành phố..."
                  className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded"
                />
              </div>
              <div>
                <label htmlFor="s-sdt" className="block text-xs font-medium text-[#334155] mb-1">
                  Số điện thoại
                </label>
                <input
                  id="s-sdt"
                  type="tel"
                  inputMode="numeric"
                  value={soDienThoai}
                  onChange={(e) => setSoDienThoai(e.target.value)}
                  placeholder="0912345678"
                  className="w-full h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded font-mono"
                />
              </div>
            </div>

            {/* Health & Political Background Eligibility */}
            <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="s-sk-select" className="text-xs font-semibold text-[#1E293B]">
                    Sức khỏe <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="s-sk-select"
                    value={sucKhoeDat ? 'DAT' : 'KHONG_DAT'}
                    onChange={(e) => setSucKhoeDat(e.target.value === 'DAT')}
                    className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    <option value="DAT">Đạt (Loại 1 – Loại 2)</option>
                    <option value="KHONG_DAT">Không đạt (Trả lại)</option>
                  </select>
                </div>
                <input
                  type="text"
                  aria-label="Mô tả kết luận sức khỏe"
                  value={sucKhoeMoTa}
                  onChange={(e) => setSucKhoeMoTa(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="s-ll-select" className="text-xs font-semibold text-[#1E293B]">
                    Lý lịch chính trị <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="s-ll-select"
                    value={lyLichDat ? 'DAT' : 'KHONG_DAT'}
                    onChange={(e) => setLyLichDat(e.target.value === 'DAT')}
                    className="h-8 px-2 text-xs bg-white border border-[#CBD5E1] rounded"
                  >
                    <option value="DAT">Đạt tiêu chuẩn chính trị</option>
                    <option value="KHONG_DAT">Không đạt (Trả lại)</option>
                  </select>
                </div>
                <input
                  type="text"
                  aria-label="Mô tả thẩm tra lý lịch"
                  value={lyLichMoTa}
                  onChange={(e) => setLyLichMoTa(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded"
                />
              </div>
            </div>

            {/* Required Documents Checklist */}
            <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A]">
                  Danh mục giấy tờ bắt buộc ({checkedDocIds.length}/{REQUIRED_DOCUMENTS.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCheckedDocIds(
                      checkedDocIds.length === REQUIRED_DOCUMENTS.length
                        ? []
                        : REQUIRED_DOCUMENTS.map((d) => d.id)
                    )
                  }
                  className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
                >
                  {checkedDocIds.length === REQUIRED_DOCUMENTS.length
                    ? 'Bỏ chọn tất cả'
                    : 'Tích đủ tất cả'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {REQUIRED_DOCUMENTS.map((doc) => {
                  const checked = checkedDocIds.includes(doc.id);
                  return (
                    <label
                      key={doc.id}
                      className="flex items-start gap-2 p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-xs cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDoc(doc.id)}
                        className="mt-0.5 w-4 h-4 accent-[#0F766E]"
                      />
                      <span className={checked ? 'text-[#0F172A]' : 'text-[#9A3412] font-medium'}>
                        {doc.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="s-note" className="block text-xs font-medium text-[#334155] mb-1">
                Ghi chú
              </label>
              <input
                id="s-note"
                type="text"
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Ghi chú thêm của cán bộ tiếp nhận (nếu có)..."
                className="w-full h-9 px-3 text-xs bg-white border border-[#CBD5E1] rounded"
              />
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-3">
              <button
                type="submit"
                className="h-10 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded flex items-center gap-2 cursor-pointer"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>Tiếp nhận & Tự động phân loại</span>
              </button>
            </div>
          </form>

          {/* Right Live Rule Engine Panel */}
          <aside className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
            <div className="pb-3 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Kiểm tra tự động
              </h3>
            </div>

            <ul className="space-y-2.5 text-xs">
              <li className="flex items-start justify-between gap-2">
                <span className="text-[#475569]">1. CCCD đủ 12 chữ số</span>
                <span
                  className={
                    /^\d{12}$/.test(cccd.replace(/\s+/g, ''))
                      ? 'text-[#15803D] font-semibold'
                      : 'text-[#B91C1C] font-semibold'
                  }
                >
                  {/^\d{12}$/.test(cccd.replace(/\s+/g, '')) ? 'Đạt' : 'Chưa đủ 12 số'}
                </span>
              </li>
              <li className="flex items-start justify-between gap-2">
                <span className="text-[#475569]">2. Không trùng thí sinh đợt {maDot}</span>
                <span
                  className={
                    liveEval.blockingErrors.some((e) => e.includes('Trùng thí sinh'))
                      ? 'text-[#B91C1C] font-semibold'
                      : 'text-[#15803D] font-semibold'
                  }
                >
                  {liveEval.blockingErrors.some((e) => e.includes('Trùng thí sinh'))
                    ? 'Trùng CCCD'
                    : 'Hợp lệ'}
                </span>
              </li>
              <li className="flex items-start justify-between gap-2">
                <span className="text-[#475569]">
                  3. Tổ hợp {toHop}
                </span>
                <span
                  className={
                    !loiToHop(toHop, db)
                      ? 'text-[#15803D] font-semibold'
                      : 'text-[#B91C1C] font-semibold'
                  }
                >
                  {!loiToHop(toHop, db)
                    ? 'Hợp lệ'
                    : 'Sai tổ hợp'}
                </span>
              </li>
              <li className="flex items-start justify-between gap-2">
                <span className="text-[#475569]">4. Sức khỏe & Lý lịch chính trị</span>
                <span
                  className={
                    sucKhoeDat && lyLichDat
                      ? 'text-[#15803D] font-semibold'
                      : 'text-[#B91C1C] font-semibold'
                  }
                >
                  {sucKhoeDat && lyLichDat ? 'Đạt chuẩn' : 'Không đạt → TRA_LAI'}
                </span>
              </li>
              <li className="flex items-start justify-between gap-2">
                <span className="text-[#475569]">5. Giấy tờ bắt buộc</span>
                <span
                  className={
                    liveEval.missingDocuments.length === 0
                      ? 'text-[#15803D] font-semibold'
                      : 'text-[#C2410C] font-semibold'
                  }
                >
                  {liveEval.missingDocuments.length === 0
                    ? 'Đủ 5/5 mục'
                    : `Thiếu ${liveEval.missingDocuments.length} mục → CHO_BO_SUNG`}
                </span>
              </li>
            </ul>

            <div className="pt-3 border-t border-[#E2E8F0]">
              <div className="text-xs text-[#64748B]">Trạng thái tự động dự kiến:</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#0F766E]">
                {liveEval.assignedStatus
                  ? `DA_NHAN → ${liveEval.assignedStatus}`
                  : 'Chưa đủ điều kiện lưu'}
              </div>
              <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                {liveEval.summaryReason}
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Mode 2: Batch Reception Preview (5 Simulated Signed Records) */}
      {inputMode === 'BATCH' && simulatedBatch && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 bg-[#F1F5F9] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Tệp ký số mô phỏng: {simulatedBatch.fileName}</span>
              </div>
              <div className="text-xs text-[#475569] font-mono flex flex-wrap gap-x-3 gap-y-0.5">
                <span>Đơn vị ký: {simulatedBatch.signerOrg}</span>
                <span>·</span>
                <span>Chứng thư PKI: {simulatedBatch.certSerial}</span>
                <span>·</span>
                <span>SHA-256: {simulatedBatch.signatureDigest.slice(0, 18)}…</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTriggerBatchSimulation}
                className="h-9 px-3 text-xs font-medium text-[#0F766E] bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded cursor-pointer"
              >
                Tạo lại lô mới
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchImport}
                className="h-9 px-4 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Xác nhận tiếp nhận ({batchEvaluations.filter((b) => b.ev.canAccept).length}/5 hồ sơ)
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left font-semibold text-[#475569]">
                  <th className="py-2.5 px-4">STT</th>
                  <th className="py-2.5 px-4">Thí sinh · CCCD</th>
                  <th className="py-2.5 px-4">Tổ hợp</th>
                  <th className="py-2.5 px-4">Giấy tờ</th>
                  <th className="py-2.5 px-4">Kết quả kiểm tra tự động</th>
                  <th className="py-2.5 px-4">Trạng thái gán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {batchEvaluations.map(({ rec, ev }, idx) => (
                  <tr
                    key={rec.CCCD}
                    className={ev.canAccept ? 'hover:bg-[#F8FAFC]' : 'bg-[#FEF2F2]/60'}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A]">{rec.HoTen}</div>
                      <div className="font-mono text-[#64748B]">
                        {rec.CCCD} · {LABELS_GIOITINH[rec.GioiTinh]} · {LABELS_VUNG[rec.Vung]}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {rec.ToHop}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {rec.CheckedDocIds.length}/{REQUIRED_DOCUMENTS.length}
                    </td>
                    <td className="py-3 px-4 text-[#1E293B] max-w-xs">{ev.summaryReason}</td>
                    <td className="py-3 px-4 font-mono font-bold whitespace-nowrap">
                      {ev.assignedStatus === 'HOP_LE' && (
                        <span className="text-[#15803D]">DA_NHAN → HOP_LE</span>
                      )}
                      {ev.assignedStatus === 'CHO_BO_SUNG' && (
                        <span className="text-[#C2410C]">DA_NHAN → CHO_BO_SUNG</span>
                      )}
                      {ev.assignedStatus === 'TRA_LAI' && (
                        <span className="text-[#B91C1C]">DA_NHAN → TRA_LAI</span>
                      )}
                      {!ev.assignedStatus && (
                        <span className="text-[#991B1B]">TỪ CHỐI (Lỗi quy tắc)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recently Received in Current Session */}
      {recentReceived.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Vừa tiếp nhận ({recentReceived.length})
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setPrintPreview({ docType: 'BIEN_NHAN', items: recentReceived })
                }
                className="px-3 py-1.5 text-xs font-semibold text-[#0F766E] bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] rounded cursor-pointer"
              >
                In Biên nhận phiên này
              </button>
              {recentReceived.some((r) => r.TrangThai === 'CHO_BO_SUNG') && (
                <button
                  type="button"
                  onClick={() =>
                    setPrintPreview({
                      docType: 'PHIEU_BO_SUNG',
                      items: recentReceived.filter((r) => r.TrangThai === 'CHO_BO_SUNG'),
                    })
                  }
                  className="px-3 py-1.5 text-xs font-semibold text-[#9A3412] bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] rounded cursor-pointer"
                >
                  In Phiếu bổ sung ({recentReceived.filter((r) => r.TrangThai === 'CHO_BO_SUNG').length})
                </button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left font-semibold text-[#475569]">
                  <th className="py-2 px-4">Mã HS</th>
                  <th className="py-2 px-4">Họ tên · CCCD</th>
                  <th className="py-2 px-4">Công văn</th>
                  <th className="py-2 px-4">Tổ hợp</th>
                  <th className="py-2 px-4">Trạng thái gán</th>
                  <th className="py-2 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {recentReceived.map((item) => (
                  <tr key={item.MaHS} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#0F766E]">
                      {item.MaHS}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-[#0F172A]">{item.HoTen}</span> ·{' '}
                      <span className="font-mono text-[#64748B]">{item.CCCD_Masked}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#475569]">{item.SoCongVan}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {item.ToHop}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold">
                      {SHORT_LABELS_TRANGTHAI_HOSO[item.TrangThai]}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectCreated(item.MaHS)}
                        className="px-2.5 py-1 text-xs font-medium text-[#0F766E] border border-[#CBD5E1] hover:bg-[#E2E8F0] rounded cursor-pointer"
                      >
                        Theo dõi vòng đời
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Administrative Print Preview Dialog */}
      {printPreview && (
        <PrintDocumentModal
          docType={printPreview.docType}
          items={printPreview.items}
          donViTen={dvMap.get(printPreview.items[0]?.MaDV ?? maDV) ?? dvMap.get(maDV) ?? maDV}
          officerName={officerName}
          onClose={() => setPrintPreview(null)}
        />
      )}
    </div>
  );
}
