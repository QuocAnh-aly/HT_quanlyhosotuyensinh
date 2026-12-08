import React, { useEffect, useMemo, useState } from 'react';
import { apiPost } from '../../api/client';
import { AlertTriangle, BookmarkPlus, Minus, Plus, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import type { CHITIEU, DatabaseState, TieuChiPhu } from '../../types/schema';
import {
  LABELS_GIOITINH,
  LABELS_TRANGTHAI_DIEMCHUAN,
  LABELS_VUNG,
  TIEU_CHI_PHU,
} from '../../types/schema';
import {
  type CutoffPlan,
  type KetQuaDuKien,
  type QuotaGroupEvaluation,
  evaluateQuotaGroupSelection,
  makeQuotaKey,
  simulateCutoffScores,
} from '../../utils/admissionLogic';
import type { RolePermissions } from '../../utils/rbac';

interface XetTuyenModuleProps {
  db: DatabaseState;
  cutoffPlans: CutoffPlan[];
  permissions: RolePermissions;
  onSaveCutoffPlan: (
    slot: 1 | 2 | 3,
    maDot: string,
    cutoffs: Record<string, number>,
    tieuChiPhu: TieuChiPhu,
    ghiChu?: string
  ) => void;
  onApproveCutoffPlan: (
    maDot: string,
    cutoffs: Record<string, number>,
    tieuChiPhu: TieuChiPhu,
    planLabel: string,
    approvedSlot?: 1 | 2 | 3
  ) => void;
}

const STEP = 0.05;
const SLOTS: Array<1 | 2 | 3> = [1, 2, 3];
const TCP_ORDER: TieuChiPhu[] = ['TOAN', 'TONG', 'LAY_CA'];

const KET_QUA: Record<KetQuaDuKien, { text: string; cls: string }> = {
  TRUNG_TUYEN: { text: 'Trúng tuyển', cls: 'bg-[#DCFCE7] text-[#166534]' },
  DU_BI: { text: 'Dự bị', cls: 'bg-[#FEF3C7] text-[#92400E]' },
  KHONG_TRUNG_TUYEN: { text: 'Không trúng', cls: 'bg-[#F1F5F9] text-[#64748B]' },
};

const groupName = (ct: Pick<CHITIEU, 'Vung' | 'GioiTinh'>) =>
  `${LABELS_GIOITINH[ct.GioiTinh]} · ${LABELS_VUNG[ct.Vung]}`;

const clampScore = (v: number) => Math.max(15, Math.min(30, Number(v.toFixed(2))));
const fmt = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(2));

/** Trạng thái lấp đầy chỉ tiêu của một nhóm */
function fillState(ev: QuotaGroupEvaluation) {
  if (ev.needsCouncilDecision || ev.admittedCount > ev.SoChiTieu)
    return { text: `Vượt ${ev.admittedCount - ev.SoChiTieu}`, bar: 'bg-[#DC2626]', chip: 'text-[#B91C1C]' };
  if (ev.admittedCount < ev.SoChiTieu)
    return { text: `Thiếu ${ev.SoChiTieu - ev.admittedCount}`, bar: 'bg-[#D97706]', chip: 'text-[#B45309]' };
  return { text: 'Đủ chỉ tiêu', bar: 'bg-[#16A34A]', chip: 'text-[#15803D]' };
}

export function XetTuyenModule({
  db,
  cutoffPlans,
  permissions,
  onSaveCutoffPlan,
  onApproveCutoffPlan,
}: XetTuyenModuleProps) {
  useEffect(() => {
    apiPost('/nhat-ky/xem').catch(() => {});
  }, []);

  const [maDot, setMaDot] = useState(db.DOTTS[0]?.MaDot ?? 'DOT2026');
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const savedTcp = db.DIEMCHUAN.find((d) => d.MaDot === maDot)?.TieuChiPhu ?? 'TOAN';
  const [tieuChiPhu, setTieuChiPhu] = useState<TieuChiPhu>(savedTcp);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [slot, setSlot] = useState<1 | 2 | 3>(2);
  const [note, setNote] = useState('');

  const canEdit = permissions.canRunCutoffSimulation || permissions.canApproveCutoff;
  const dvMap = useMemo(() => new Map(db.DONVI_ST.map((d) => [d.MaDV, d.TenDV])), [db.DONVI_ST]);
  const groups = useMemo(() => db.CHITIEU.filter((c) => c.MaDot === maDot), [db.CHITIEU, maDot]);

  const evals = useMemo(
    () =>
      groups.map((ct) =>
        evaluateQuotaGroupSelection(
          ct,
          db.HOSO,
          db.THISINH_CB,
          db.DIEMCHUAN,
          overrides[makeQuotaKey(ct.Vung, ct.GioiTinh)],
          tieuChiPhu
        )
      ),
    [db.DIEMCHUAN, db.HOSO, db.THISINH_CB, groups, overrides, tieuChiPhu]
  );

  const active = evals.find((e) => e.groupKey === activeKey) ?? evals[0];
  const cutoffs = useMemo(
    () => Object.fromEntries(evals.map((e) => [e.groupKey, e.DiemChuanApDung])),
    [evals]
  );
  const approved = evals.length > 0 && evals.every((e) => e.TrangThaiDiemChuan === 'DA_DUYET');
  const tiedGroups = evals.filter((e) => e.hasTieBreakerIssue);
  const totalQuota = evals.reduce((s, e) => s + e.SoChiTieu, 0);
  const totalAdmitted = evals.reduce((s, e) => s + e.admittedCount, 0);

  const setCutoff = (key: string, value: number) =>
    setOverrides((prev) => ({ ...prev, [key]: clampScore(value) }));

  const suggestAll = () =>
    setOverrides(Object.fromEntries(evals.map((e) => [e.groupKey, e.DiemChuanDeXuatTuDong])));

  const dotPlans = SLOTS.map((s) => ({
    slot: s,
    plan: cutoffPlans.find((p) => p.maDot === maDot && p.slot === s) ?? null,
  }));
  const planSims = useMemo(() => {
    const map = new Map<number, ReturnType<typeof simulateCutoffScores>>();
    for (const { slot: s, plan } of dotPlans) {
      if (plan)
        map.set(
          s,
          simulateCutoffScores(db.CHITIEU, db.HOSO, db.THISINH_CB, db.DIEMCHUAN, maDot, plan.cutoffs, plan.tieuChiPhu)
        );
    }
    return map;
  }, [cutoffPlans, db, maDot]);

  const approve = (values: Record<string, number>, tcp: TieuChiPhu, label: string, approvedSlot?: 1 | 2 | 3) => {
    const list = groups
      .map((g) => `${groupName(g)}: ${fmt(values[makeQuotaKey(g.Vung, g.GioiTinh)])}`)
      .join('\n');
    if (window.confirm(`Phê duyệt ${label}?\n\n${list}\nTiêu chí phụ: ${TIEU_CHI_PHU[tcp].ten}`)) {
      onApproveCutoffPlan(maDot, values, tcp, label, approvedSlot);
    }
  };

  const loadPlan = (plan: CutoffPlan) => {
    setOverrides({ ...plan.cutoffs });
    if (plan.tieuChiPhu) setTieuChiPhu(plan.tieuChiPhu);
  };

  return (
    <div className="space-y-5">
      {/* Tiêu đề */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Xét tuyển – điểm chuẩn</h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Một điểm chuẩn chung của học viện cho mỗi nhóm Vùng – Giới tính. Phân ngành sau khi nhập học.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Đợt tuyển sinh"
            value={maDot}
            onChange={(e) => {
              setMaDot(e.target.value);
              setOverrides({});
              setActiveKey(null);
              setTieuChiPhu(db.DIEMCHUAN.find((d) => d.MaDot === e.target.value)?.TieuChiPhu ?? 'TOAN');
            }}
            className="h-9 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg"
          >
            {db.DOTTS.map((d) => (
              <option key={d.MaDot} value={d.MaDot}>
                Đợt {d.Nam}
              </option>
            ))}
          </select>
          <span
            className={`h-9 px-3 inline-flex items-center text-xs font-semibold rounded-lg border ${
              approved ? 'text-[#15803D] border-[#BBF7D0] bg-[#F0FDF4]' : 'text-[#B45309] border-[#FDE68A] bg-[#FFFBEB]'
            }`}
          >
            {LABELS_TRANGTHAI_DIEMCHUAN[approved ? 'DA_DUYET' : 'DU_KIEN']}
          </span>
          {permissions.canApproveCutoff && evals.length > 0 && (
            <button
              type="button"
              onClick={() => approve(cutoffs, tieuChiPhu, 'điểm chuẩn đang chọn')}
              className="h-9 px-4 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Phê duyệt
            </button>
          )}
        </div>
      </div>

      {evals.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center text-sm text-[#64748B]">
          Đợt này chưa có chỉ tiêu. Nhập chỉ tiêu ở mục Danh mục.
        </div>
      ) : (
        <>
          {/* Bước 1: chọn điểm chuẩn */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-bold text-[#0F172A]">
                1. Chọn điểm chuẩn{' '}
                <span className="font-normal text-[#64748B]">
                  · Trúng tuyển {totalAdmitted}/{totalQuota} chỉ tiêu
                </span>
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={suggestAll}
                  className="h-8 px-3 text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#99F6E4] rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Gợi ý theo chỉ tiêu
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {evals.map((ev) => {
                const isActive = ev.groupKey === active?.groupKey;
                const fill = fillState(ev);
                const pct = ev.SoChiTieu > 0 ? Math.min(100, (ev.admittedCount / ev.SoChiTieu) * 100) : 0;
                const differs = Math.abs(ev.DiemChuanApDung - ev.DiemChuanDeXuatTuDong) > 0.001;
                return (
                  <div
                    key={ev.groupKey}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isActive}
                    onClick={() => setActiveKey(ev.groupKey)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setActiveKey(ev.groupKey)}
                    className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                      isActive ? 'border-[#0F766E] ring-2 ring-[#0F766E]/15 bg-[#F0FDFA]/40' : 'border-[#E2E8F0] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#0F172A]">{groupName(ev)}</span>
                      <span className="text-xs text-[#64748B]">{ev.candidates.length} thí sinh</span>
                    </div>

                    <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setCutoff(ev.groupKey, ev.DiemChuanApDung - STEP)}
                        aria-label={`Giảm điểm chuẩn ${groupName(ev)}`}
                        className="h-10 w-10 shrink-0 flex items-center justify-center rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        step={STEP}
                        min={15}
                        max={30}
                        disabled={!canEdit}
                        aria-label={`Điểm chuẩn ${groupName(ev)}`}
                        value={ev.DiemChuanApDung}
                        onFocus={() => setActiveKey(ev.groupKey)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v)) setCutoff(ev.groupKey, v);
                        }}
                        className="h-10 w-full min-w-0 text-center text-xl font-bold font-mono tabular-nums text-[#0F172A] bg-white border border-[#CBD5E1] rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setCutoff(ev.groupKey, ev.DiemChuanApDung + STEP)}
                        aria-label={`Tăng điểm chuẩn ${groupName(ev)}`}
                        className="h-10 w-10 shrink-0 flex items-center justify-center rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#475569]">
                          Trúng <strong className="text-[#0F172A]">{ev.admittedCount}</strong>/{ev.SoChiTieu}
                          {ev.reserveCount > 0 && <> · dự bị {ev.reserveCount}</>}
                        </span>
                        <span className={`font-semibold ${fill.chip}`}>{fill.text}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div className={`h-full ${fill.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 min-h-6" onClick={(e) => e.stopPropagation()}>
                      {ev.hasTieBreakerIssue && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[#FEF3C7] text-[#92400E]">
                          {ev.tiedAtCutoffCount} bằng điểm / {ev.slotsForTied} chỗ
                        </span>
                      )}
                      {canEdit && differs && (
                        <button
                          type="button"
                          onClick={() => setCutoff(ev.groupKey, ev.DiemChuanDeXuatTuDong)}
                          className="px-2 py-0.5 text-[11px] font-medium rounded-full border border-[#CBD5E1] text-[#0F766E] hover:bg-[#F1F5F9] cursor-pointer"
                        >
                          Gợi ý {fmt(ev.DiemChuanDeXuatTuDong)}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bước 2: tiêu chí phụ */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <h3 className="text-sm font-bold text-[#0F172A]">
              2. Tiêu chí phụ khi bằng điểm{' '}
              <span className="font-normal text-[#64748B]">· áp dụng cho cả đợt</span>
            </h3>
            <div role="radiogroup" aria-label="Tiêu chí phụ" className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
              {TCP_ORDER.map((code) => {
                const checked = tieuChiPhu === code;
                return (
                  <label
                    key={code}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      checked ? 'border-[#0F766E] bg-[#F0FDFA]' : 'border-[#E2E8F0] hover:border-[#94A3B8]'
                    } ${!canEdit ? 'opacity-70 cursor-not-allowed' : ''}`}
                  >
                    <input
                      type="radio"
                      name="tieu-chi-phu"
                      value={code}
                      checked={checked}
                      disabled={!canEdit}
                      onChange={() => setTieuChiPhu(code)}
                      className="mt-0.5 accent-[#0F766E]"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-[#0F172A]">{TIEU_CHI_PHU[code].ten}</span>
                      <span className="block text-xs text-[#64748B] mt-0.5">{TIEU_CHI_PHU[code].moTa}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {tiedGroups.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {tiedGroups.map((ev) => {
                  const tied = ev.candidates.filter((c) => c.isTiedAtCutoff);
                  const winners = tied.filter((c) => c.projectedStatus === 'TRUNG_TUYEN');
                  return (
                    <li
                      key={ev.groupKey}
                      className="flex items-start gap-2 p-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#78350F]"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 text-[#D97706]" />
                      <span>
                        <strong>{groupName(ev)}</strong>: {tied.length} thí sinh bằng {fmt(ev.DiemChuanApDung)} tranh{' '}
                        {ev.slotsForTied} chỗ → trúng: {winners.map((c) => c.HoTen).join(', ') || 'không ai'}
                        {ev.needsCouncilDecision && <strong> · vượt chỉ tiêu, trình HĐTS quyết định</strong>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-[#64748B]">Hiện không nhóm nào bằng điểm ở vị trí cắt.</p>
            )}
          </section>

          {/* Bước 3: danh sách xếp hạng */}
          {active && (
            <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  3. Xếp hạng {groupName(active)}{' '}
                  <span className="font-normal text-[#64748B]">· điểm chuẩn {fmt(active.DiemChuanApDung)}</span>
                </h3>
                {canEdit && (
                  <span className="text-xs text-[#64748B]">Bấm “Lấy đến đây” để đặt điểm chuẩn bằng điểm thí sinh đó</span>
                )}
              </div>
              {active.candidates.length === 0 ? (
                <p className="p-6 text-center text-sm text-[#64748B]">Nhóm này chưa có thí sinh đủ điều kiện xét có điểm.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                        <th className="py-2.5 px-4 w-12">#</th>
                        <th className="py-2.5 px-4">Thí sinh</th>
                        <th className="py-2.5 px-4">Đơn vị · Tổ hợp</th>
                        <th className="py-2.5 px-3 text-right">Toán</th>
                        <th className="py-2.5 px-3 text-right">Tổng thi</th>
                        <th className="py-2.5 px-4 text-right">Điểm XT</th>
                        <th className="py-2.5 px-4">Kết quả</th>
                        {canEdit && <th className="py-2.5 px-4 w-28" />}
                      </tr>
                    </thead>
                    <tbody>
                      {active.candidates.map((c, i) => {
                        const prev = active.candidates[i - 1];
                        const showLine =
                          prev && prev.projectedStatus === 'TRUNG_TUYEN' && c.projectedStatus !== 'TRUNG_TUYEN';
                        const kq = KET_QUA[c.projectedStatus];
                        return (
                          <React.Fragment key={c.MaHS}>
                            {showLine && (
                              <tr aria-hidden="true">
                                <td colSpan={canEdit ? 8 : 7} className="px-4 py-0">
                                  <div className="flex items-center gap-2 text-[11px] font-semibold text-[#0F766E]">
                                    <span className="h-px flex-1 bg-[#0F766E]" />
                                    Điểm chuẩn {fmt(active.DiemChuanApDung)}
                                    <span className="h-px flex-1 bg-[#0F766E]" />
                                  </div>
                                </td>
                              </tr>
                            )}
                            <tr
                              className={`group border-b border-[#F1F5F9] ${
                                c.isTiedAtCutoff ? 'bg-[#FFFBEB]' : 'hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <td className="py-2.5 px-4 font-mono text-xs text-[#64748B]">{c.rank}</td>
                              <td className="py-2.5 px-4">
                                <div className="font-medium text-[#0F172A]">{c.HoTen}</div>
                                <div className="text-[11px] font-mono text-[#64748B]">{c.MaHS}</div>
                              </td>
                              <td className="py-2.5 px-4 text-xs text-[#475569]">
                                {dvMap.get(c.MaDV) ?? c.MaDV} · {c.ToHop}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                                {fmt(c.DiemToan)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-[#475569]">
                                {fmt(c.TongDiemThi)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums text-[#0F172A]">
                                {fmt(c.DiemXetTuyen)}
                              </td>
                              <td className="py-2.5 px-4">
                                <span className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-full ${kq.cls}`}>
                                  {kq.text}
                                </span>
                                {c.isTiedAtCutoff && (
                                  <span className="ml-1.5 text-[11px] text-[#92400E]">
                                    {c.needsCouncilDecision ? 'HĐTS quyết định' : `TCP hạng ${c.tieRank}`}
                                  </span>
                                )}
                              </td>
                              {canEdit && (
                                <td className="py-2 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setCutoff(active.groupKey, c.DiemXetTuyen)}
                                    className="px-2.5 py-1 text-[11px] font-medium text-[#0F766E] border border-[#CBD5E1] rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[#F0FDFA] cursor-pointer"
                                  >
                                    Lấy đến đây
                                  </button>
                                </td>
                              )}
                            </tr>
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Bước 4: phương án so sánh */}
          <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#0F172A]">4. So sánh phương án</h3>
              {canEdit && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveCutoffPlan(slot, maDot, cutoffs, tieuChiPhu, note);
                    setNote('');
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <div role="radiogroup" aria-label="Lưu vào phương án" className="flex rounded-lg border border-[#CBD5E1] overflow-hidden">
                    {SLOTS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={slot === s}
                        onClick={() => setSlot(s)}
                        className={`h-8 px-3 text-xs font-semibold cursor-pointer ${
                          slot === s ? 'bg-[#0F766E] text-white' : 'bg-white text-[#475569] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        PA {s}
                      </button>
                    ))}
                  </div>
                  <input
                    aria-label="Ghi chú phương án"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi chú (không bắt buộc)"
                    className="h-8 w-52 px-3 text-xs bg-white border border-[#CBD5E1] rounded-lg"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Lưu vào PA {slot}
                  </button>
                </form>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569] align-top">
                    <th className="py-3 px-4 min-w-[150px]">Nhóm</th>
                    <th className="py-3 px-3 text-right">Chỉ tiêu</th>
                    {dotPlans.map(({ slot: s, plan }) => (
                      <th key={s} className="py-3 px-4 min-w-[190px] border-l border-[#E2E8F0]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#0F172A]">PA {s}</span>
                          {plan && (
                            <span
                              className={`text-[11px] font-semibold ${
                                plan.trangThai === 'DA_DUYET' ? 'text-[#15803D]' : 'text-[#B45309]'
                              }`}
                            >
                              {LABELS_TRANGTHAI_DIEMCHUAN[plan.trangThai]}
                            </span>
                          )}
                        </div>
                        {plan ? (
                          <div className="mt-1 font-normal space-y-1.5">
                            <div className="text-[11px] text-[#64748B]">
                              {TIEU_CHI_PHU[plan.tieuChiPhu ?? 'TOAN'].ten}
                              {plan.ghiChu && <> · {plan.ghiChu}</>}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => loadPlan(plan)}
                                  className="px-2 py-0.5 text-[11px] font-medium text-[#0F766E] border border-[#CBD5E1] rounded-md hover:bg-[#F1F5F9] flex items-center gap-1 cursor-pointer"
                                >
                                  <Upload className="w-3 h-3" />
                                  Nạp lại
                                </button>
                              )}
                              {permissions.canApproveCutoff && (
                                <button
                                  type="button"
                                  onClick={() => approve(plan.cutoffs, plan.tieuChiPhu ?? 'TOAN', plan.tenPhuongAn, s)}
                                  className="px-2 py-0.5 text-[11px] font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-md cursor-pointer"
                                >
                                  Phê duyệt
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1 text-[11px] font-normal text-[#94A3B8]">Trống</div>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {evals.map((ev) => (
                    <tr key={ev.groupKey}>
                      <td className="py-2.5 px-4 font-medium text-[#0F172A]">{groupName(ev)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{ev.SoChiTieu}</td>
                      {dotPlans.map(({ slot: s, plan }) => {
                        const row = planSims
                          .get(s)
                          ?.find((r) => r.Vung === ev.Vung && r.GioiTinh === ev.GioiTinh);
                        return (
                          <td key={s} className="py-2.5 px-4 border-l border-[#F1F5F9]">
                            {plan && row ? (
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="font-mono font-bold tabular-nums text-[#0F766E]">
                                  {fmt(row.DiemChuanDeXuat)}
                                </span>
                                <span className="text-[11px] text-[#475569]">
                                  trúng {row.SoTrungTuyenDuKien}/{row.SoChiTieu}
                                  {row.CanTieuChiPhu && <span className="text-[#B45309]"> · bằng điểm</span>}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[#CBD5E1]">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
