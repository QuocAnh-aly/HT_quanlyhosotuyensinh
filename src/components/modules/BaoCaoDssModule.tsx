import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  ShieldAlert,
  Target,
  Users,
} from 'lucide-react';
import type { DatabaseState } from '../../types/schema';
import {
  DSS2_CHO_BO_SUNG_LIMIT_DAYS,
  DSS2_DA_NHAN_LIMIT_DAYS,
  DSS3_MIN_SOURCE_RATIO,
  computeDssCommandCenter,
  type DssAlertLevel,
} from '../../utils/dssEngine';

interface BaoCaoDssModuleProps {
  db: DatabaseState;
}

type SectionFilter = 'ALL' | 'DSS1' | 'DSS2_3' | 'DSS5_6';

function alertLevelStyles(level: DssAlertLevel): {
  text: string;
  bg: string;
  border: string;
  barFill: string;
  shortLabel: string;
} {
  if (level === 'CRITICAL') {
    return {
      text: 'text-[#B91C1C]',
      bg: 'bg-[#FEF2F2]',
      border: 'border-[#FECACA]',
      barFill: '#DC2626',
      shortLabel: 'Cảnh báo Đỏ',
    };
  }
  if (level === 'WARNING') {
    return {
      text: 'text-[#B45309]',
      bg: 'bg-[#FFFBEB]',
      border: 'border-[#FDE68A]',
      barFill: '#D97706',
      shortLabel: 'Cảnh báo Vàng',
    };
  }
  return {
    text: 'text-[#15803D]',
    bg: 'bg-[#F0FDF4]',
    border: 'border-[#BBF7D0]',
    barFill: '#15803D',
    shortLabel: 'Bình thường',
  };
}

function formatDeviation(percent: number): string {
  const sign = percent > 0 ? '+' : '';
  return `${sign}${percent.toFixed(1)}%`;
}

export function BaoCaoDssModule({ db }: BaoCaoDssModuleProps) {
  const [selectedDot, setSelectedDot] = useState('DOT2026');
  const [dss1Mode, setDss1Mode] = useState<'REPORT_SAMPLE' | 'LIVE_DB'>('REPORT_SAMPLE');
  const [attendanceRateP, setAttendanceRateP] = useState<number>(0.85);
  const [referenceDate, setReferenceDate] = useState<string>('2026-05-02');
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('ALL');

  const report = useMemo(
    () =>
      computeDssCommandCenter(db, selectedDot, {
        dss1Mode,
        predictedAttendanceRate: attendanceRateP,
        referenceDate,
      }),
    [db, selectedDot, dss1Mode, attendanceRateP, referenceDate]
  );

  const handleRateInputChange = (raw: string) => {
    const parsed = Number.parseFloat(raw);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(0.5, Math.min(1, Math.round(parsed * 100) / 100));
    setAttendanceRateP(clamped);
  };

  const exportCsvReport = () => {
    const lines: string[] = [
      '=== PHAN HE DSS1: TIEN DO TIEP NHAN (KE HOACH VS THUC TE) ===',
      'MaDV,TenDV,KeHoach,ThucTe,ChenhLech,DoLechPhanTram,CanhBao',
      ...report.dss1Rows.map((r) =>
        [
          r.MaDV,
          `"${r.TenDV}"`,
          r.keHoach,
          r.thucTe,
          r.chenhLech,
          `${r.doLechPercent.toFixed(1)}%`,
          `"${r.statusLabel}"`,
        ].join(',')
      ),
      '',
      '=== PHAN HE DSS3 & DSS5 & DSS6 THEO NGANH ===',
      'Nhom,ChiTieu,HoSoDuDKXet,TyLeNguonTuyen,CanhBaoNguon,DuBiCanGoi_p_' +
        attendanceRateP.toFixed(2) +
        ',DaNhapHoc,ChiTieuConTrong',
      ...report.dss3SourceRatios.map((r, idx) => {
        const d5 = report.dss5Suggestions[idx];
        const d6 = report.dss6Progress[idx];
        return [
          `"${r.TenNhom}"`,
          r.chiTieu,
          r.soHoSoDuDkXet,
          r.tyLeNguonTuyen.toFixed(2),
          r.isLowSourceAlert ? 'CANH_BAO_DO' : 'BINH_THUONG',
          d5?.duBiCanChuanBi ?? 0,
          d6?.daNhapHoc ?? 0,
          d6?.chiTieuConTrong ?? 0,
        ].join(',');
      }),
    ];
    const csv = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phong-chi-huy-dss-${selectedDot}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // SVG chart scale for DSS1 (Kế hoạch vs Thực tế)
  const dss1MaxVal = Math.max(
    10,
    ...report.dss1Rows.flatMap((r) => [r.keHoach, r.thucTe])
  );
  const dss1YMax = Math.ceil(dss1MaxVal / 20) * 20;
  const dss1Ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(dss1YMax * f));

  // SVG chart scale for DSS6 (Đã nhập học vs Chỉ tiêu còn trống)
  const dss6MaxQuota = Math.max(4, ...report.dss6Progress.map((r) => r.chiTieu));
  const dss6YMax = Math.ceil(dss6MaxQuota / 2) * 2;
  const dss6Ticks = [0, 0.25, 0.5, 0.75, 1].map((f) =>
    Math.round(dss6YMax * f * 10) / 10
  );

  const showDss1 = sectionFilter === 'ALL' || sectionFilter === 'DSS1';
  const showDss23 = sectionFilter === 'ALL' || sectionFilter === 'DSS2_3';
  const showDss56 = sectionFilter === 'ALL' || sectionFilter === 'DSS5_6';

  return (
    <div className="space-y-6">
      {/* Command Center Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Báo cáo hỗ trợ quyết định</h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Chọn đợt tuyển sinh DSS"
            value={selectedDot}
            onChange={(e) => setSelectedDot(e.target.value)}
            className="h-9 px-3 text-xs font-mono bg-white border border-[#CBD5E1] rounded text-[#0F172A] whitespace-nowrap"
          >
            {db.DOTTS.map((d) => (
              <option key={d.MaDot} value={d.MaDot}>
                {d.MaDot} (Năm {d.Nam})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={exportCsvReport}
            className="h-9 px-3.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất báo cáo DSS (.csv)</span>
          </button>
        </div>
      </div>

      {/* Section Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E2E8F0] pb-3">
        {(
          [
            { id: 'ALL', label: 'Toàn cảnh Phòng chỉ huy' },
            { id: 'DSS1', label: 'DSS1: Tiến độ tiếp nhận' },
            { id: 'DSS2_3', label: 'DSS2 & DSS3: Tồn đọng & Nguồn tuyển' },
            { id: 'DSS5_6', label: 'DSS5 & DSS6: Gọi dự bị & Nhập học' },
          ] as const
        ).map((tab) => {
          const active = sectionFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={`h-8 px-3 text-xs font-semibold rounded border transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0F766E] text-white border-[#0F766E]'
                  : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TWO-SUBSYSTEM SPLIT: KẾ HOẠCH vs THỰC TẾ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* SUBSYSTEM 1: KẾ HOẠCH (PLAN) */}
        <section className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl overflow-hidden">
          <div className="bg-[#0F766E] text-white px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Target className="w-4 h-4 text-[#94A3B8] shrink-0" />
              <h3 className="text-sm font-bold tracking-tight uppercase whitespace-nowrap">
                Phân hệ KẾ HOẠCH
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#CBD5E1] whitespace-nowrap">
              Định mức · KEHOACH_TIEPNHAN / CHITIEU
            </span>
          </div>

          <div className="p-4 grid grid-cols-2 gap-3">
            <div className="bg-white border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Kế hoạch tiếp nhận sơ tuyển</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
                {report.dss1Totals.keHoach}
                <span className="text-xs font-sans font-normal text-[#475569] ml-1.5">
                  hồ sơ
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                Phân bổ cho {report.dss1Rows.length} đơn vị gửi ({dss1Mode === 'REPORT_SAMPLE' ? 'bộ chuẩn báo cáo' : 'CSDL hiện hành'})
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Tổng chỉ tiêu đào tạo</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0F766E]">
                {report.dss6Totals.chiTieu}
                <span className="text-xs font-sans font-normal text-[#475569] ml-1.5">
                  học viên
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                Trên {report.dss3SourceRatios.length} nhóm · Ngưỡng nguồn ≥ {DSS3_MIN_SOURCE_RATIO.toFixed(1)}x
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Định mức gọi dự bị (p = {attendanceRateP.toFixed(2)})</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                {report.dss5TotalReserveNeeded}
                <span className="text-xs font-sans font-normal text-[#475569] ml-1.5">
                  thí sinh dự bị
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#64748B]">
                ceil(Chỉ tiêu × (1 - p) × 1.2)
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Quy chuẩn thời hạn xử lý</div>
              <div className="mt-1 text-sm font-semibold text-[#0F172A] leading-snug">
                DA_NHAN ≤ {DSS2_DA_NHAN_LIMIT_DAYS} ngày
                <br />
                CHO_BO_SUNG ≤ {DSS2_CHO_BO_SUNG_LIMIT_DAYS} ngày
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                Cảnh báo Vàng ≤ -10% · Đỏ ≤ -25%
              </div>
            </div>
          </div>
        </section>

        {/* SUBSYSTEM 2: THỰC TẾ (ACTUAL) */}
        <section className="bg-white border border-[#CBD5E1] rounded-xl overflow-hidden">
          <div className="bg-[#1E293B] text-white px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <BarChart3 className="w-4 h-4 text-[#FCD34D] shrink-0" />
              <h3 className="text-sm font-bold tracking-tight uppercase whitespace-nowrap">
                Phân hệ THỰC TẾ
              </h3>
            </div>
            <span className="text-[11px] font-mono text-[#CBD5E1] whitespace-nowrap">
              Tức thời · HOSO / NHAPHOC · {referenceDate}
            </span>
          </div>

          <div className="p-4 grid grid-cols-2 gap-3">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Thực tế tiếp nhận sơ tuyển</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
                  {report.dss1Totals.thucTe}
                </span>
                <span
                  className={`text-xs font-mono font-bold tabular-nums ${
                    report.dss1Totals.doLechPercent <= -25
                      ? 'text-[#B91C1C]'
                      : report.dss1Totals.doLechPercent <= -10
                      ? 'text-[#B45309]'
                      : 'text-[#15803D]'
                  }`}
                >
                  ({formatDeviation(report.dss1Totals.doLechPercent)})
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-[#64748B]">
                DSS1: {report.dss1Totals.criticalCount} Đỏ · {report.dss1Totals.warningCount} Vàng
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Hồ sơ quá hạn</div>
              <div
                className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                  report.dss2Overdue.length > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {report.dss2Overdue.length}
                <span className="text-xs font-sans font-normal text-[#475569] ml-1.5">
                  hồ sơ cần đôn đốc
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                DA_NHAN quá 3 ngày & CHO_BO_SUNG quá hạn
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Cảnh báo nguồn tuyển</div>
              <div
                className={`mt-1 text-xl font-bold font-mono tabular-nums ${
                  report.dss3AlertCount > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {report.dss3AlertCount} / {report.dss3SourceRatios.length} nhóm
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                {report.dss3AlertCount > 0
                  ? 'Có nhóm dưới ngưỡng 1.50x'
                  : 'Tất cả nhóm đạt ≥ 1.50x'}
              </div>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3.5">
              <div className="text-xs text-[#64748B]">Đã nhập học / còn trống</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#0F172A]">
                <span className="text-[#15803D]">{report.dss6Totals.daNhapHoc}</span>
                <span className="text-[#64748B] mx-1">/</span>
                <span className="text-[#B45309]">{report.dss6Totals.chiTieuConTrong} trống</span>
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-[#64748B]">
                Đang chờ phúc tra: {report.dss6Totals.choPhucTra} thí sinh
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* SECTION 1: DSS1 – CẢNH BÁO TIẾN ĐỘ TIẾP NHẬN (KẾ HOẠCH VS THỰC TẾ) */}
      {showDss1 && (
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#0F766E] text-white rounded-xs">
                  DSS1
                </span>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Cảnh báo tiến độ tiếp nhận hồ sơ (Kế hoạch vs Thực tế)
                </h3>
              </div>
              <p className="text-xs text-[#64748B] mt-1">
                Công thức: <span className="font-mono font-semibold text-[#0F172A]">Độ lệch = (Thực tế - Kế hoạch) / Kế hoạch</span> · Quy tắc màu:{' '}
                <span className="text-[#15803D] font-semibold">Xanh (&gt; -10%)</span>,{' '}
                <span className="text-[#B45309] font-semibold">Vàng (≤ -10%)</span>,{' '}
                <span className="text-[#B91C1C] font-semibold">Đỏ (≤ -25%)</span>.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-[#F1F5F9] p-1 rounded border border-[#CBD5E1] self-start lg:self-auto">
              <button
                type="button"
                onClick={() => setDss1Mode('REPORT_SAMPLE')}
                className={`h-7 px-2.5 text-xs font-semibold rounded-xs whitespace-nowrap cursor-pointer ${
                  dss1Mode === 'REPORT_SAMPLE'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#475569] hover:bg-white'
                }`}
              >
                Số liệu báo cáo (240 KH / 206 TT)
              </button>
              <button
                type="button"
                onClick={() => setDss1Mode('LIVE_DB')}
                className={`h-7 px-2.5 text-xs font-semibold rounded-xs whitespace-nowrap cursor-pointer ${
                  dss1Mode === 'LIVE_DB'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#475569] hover:bg-white'
                }`}
              >
                Số liệu trực tiếp
              </button>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* DSS1 Table */}
            <div className="xl:col-span-7 overflow-x-auto border border-[#E2E8F0] rounded">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                    <th className="py-2.5 px-3.5">Đơn vị gửi</th>
                    <th className="py-2.5 px-3 text-right">Kế hoạch</th>
                    <th className="py-2.5 px-3 text-right">Thực tế</th>
                    <th className="py-2.5 px-3 text-right">Chênh lệch</th>
                    <th className="py-2.5 px-3 text-right">Độ lệch (%)</th>
                    <th className="py-2.5 px-3.5">Trạng thái cảnh báo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {report.dss1Rows.map((row) => {
                    const sty = alertLevelStyles(row.alertLevel);
                    return (
                      <tr key={row.MaDV} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-3.5">
                          <div className="font-semibold text-[#0F172A]">{row.TenDV}</div>
                          <div className="text-[11px] font-mono text-[#64748B]">
                            {row.MaDV} · Hạn gửi: {row.HanGui}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[#334155]">
                          {row.keHoach}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0F172A]">
                          {row.thucTe}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                          {row.chenhLech > 0 ? `+${row.chenhLech}` : row.chenhLech}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-bold ${sty.text}`}
                        >
                          {formatDeviation(row.doLechPercent)}
                        </td>
                        <td className="py-3 px-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-xs border ${sty.bg} ${sty.text} ${sty.border} whitespace-nowrap`}
                          >
                            {row.alertLevel === 'NORMAL' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            <span>{sty.shortLabel}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t border-[#CBD5E1] font-semibold text-xs text-[#0F172A]">
                    <td className="py-2.5 px-3.5">Tổng toàn đợt ({selectedDot})</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {report.dss1Totals.keHoach}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {report.dss1Totals.thucTe}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {report.dss1Totals.thucTe - report.dss1Totals.keHoach}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatDeviation(report.dss1Totals.doLechPercent)}
                    </td>
                    <td className="py-2.5 px-3.5 text-[#475569]">
                      {report.dss1Totals.criticalCount} Đỏ · {report.dss1Totals.warningCount} Vàng
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* DSS1 Grouped Column Chart (Kế hoạch vs Thực tế) */}
            <div className="xl:col-span-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded p-4">
              <div className="flex flex-col gap-1.5 mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                  Biểu đồ cột Kế hoạch – Thực tế theo đơn vị
                </h4>
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-[#475569]">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 bg-[#94A3B8] inline-block rounded-[1px]" />
                    Kế hoạch
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 bg-[#15803D] inline-block rounded-[1px]" />
                    Bình thường
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 bg-[#D97706] inline-block rounded-[1px]" />
                    Vàng (≤-10%)
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 bg-[#DC2626] inline-block rounded-[1px]" />
                    Đỏ (≤-25%)
                  </span>
                </div>
              </div>

              <svg
                viewBox="0 0 460 235"
                className="w-full h-auto"
                role="img"
                aria-label="Biểu đồ cột so sánh Kế hoạch và Thực tế tiếp nhận hồ sơ theo đơn vị"
              >
                {/* Horizontal gridlines & Y-axis labels */}
                {dss1Ticks.map((tick) => {
                  const y = 185 - (tick / dss1YMax) * 150;
                  return (
                    <g key={tick}>
                      <line
                        x1="40"
                        y1={y}
                        x2="444"
                        y2={y}
                        stroke={tick === 0 ? '#94A3B8' : '#E2E8F0'}
                        strokeWidth={tick === 0 ? 1.2 : 1}
                      />
                      <text
                        x="33"
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10"
                        fill="#64748B"
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Grouped bars per unit */}
                {report.dss1Rows.map((row, idx) => {
                  const groupWidth = 404 / Math.max(1, report.dss1Rows.length);
                  const groupCenter = 40 + groupWidth * idx + groupWidth / 2;
                  const barW = 34;
                  const gap = 8;

                  const planH = (row.keHoach / dss1YMax) * 150;
                  const actualH = (row.thucTe / dss1YMax) * 150;
                  const sty = alertLevelStyles(row.alertLevel);

                  const xPlan = groupCenter - barW - gap / 2;
                  const xActual = groupCenter + gap / 2;

                  return (
                    <g key={row.MaDV}>
                      {/* Plan Bar */}
                      <rect
                        x={xPlan}
                        y={185 - planH}
                        width={barW}
                        height={Math.max(1, planH)}
                        fill="#94A3B8"
                        rx="2"
                      />
                      <text
                        x={xPlan + barW / 2}
                        y={185 - planH - 5}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="600"
                        fill="#334155"
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {row.keHoach}
                      </text>

                      {/* Actual Bar */}
                      <rect
                        x={xActual}
                        y={185 - actualH}
                        width={barW}
                        height={Math.max(1, actualH)}
                        fill={sty.barFill}
                        rx="2"
                      />
                      <text
                        x={xActual + barW / 2}
                        y={185 - actualH - 5}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill={sty.barFill}
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {row.thucTe}
                      </text>

                      {/* Unit Label + Deviation % */}
                      <text
                        x={groupCenter}
                        y="204"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="600"
                        fill="#0F172A"
                      >
                        {row.TenDV}
                      </text>
                      <text
                        x={groupCenter}
                        y="220"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={sty.barFill}
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {formatDeviation(row.doLechPercent)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2: DSS2 (XỬ LÝ TỒN ĐỌNG) & DSS3 (TỶ LỆ NGUỒN TUYỂN) */}
      {showDss23 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* DSS2: Overdue Processing Alerts */}
          <section className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#B91C1C] text-white rounded-xs">
                    DSS2
                  </span>
                  <h3 className="text-base font-bold text-[#0F172A] whitespace-nowrap">
                    Hồ sơ tồn đọng & quá hạn xử lý
                  </h3>
                </div>
                <p className="text-xs text-[#64748B] mt-1">
                  Lọc tự động hồ sơ ở trạng thái <span className="font-mono font-semibold">DA_NHAN</span> quá {DSS2_DA_NHAN_LIMIT_DAYS} ngày hoặc{' '}
                  <span className="font-mono font-semibold">CHO_BO_SUNG</span> quá hạn ({DSS2_CHO_BO_SUNG_LIMIT_DAYS} ngày).
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#475569] whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-[#64748B]" />
                <span>Ngày mốc:</span>
                <input
                  type="date"
                  aria-label="Ngày mốc kiểm tra tồn đọng DSS2"
                  value={referenceDate}
                  onChange={(e) => setReferenceDate(e.target.value)}
                  className="h-8 px-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded text-[#0F172A]"
                />
              </label>
            </div>

            {report.dss2Overdue.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#15803D] flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6" />
                <span>Không có hồ sơ DA_NHAN quá 3 ngày hoặc CHO_BO_SUNG quá hạn tại mốc {referenceDate}.</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                      <th className="py-2.5 px-3.5">Mã HS & Thí sinh</th>
                      <th className="py-2.5 px-3">Trạng thái</th>
                      <th className="py-2.5 px-3">Ngày nhận / Hạn</th>
                      <th className="py-2.5 px-3 text-right">Quá hạn</th>
                      <th className="py-2.5 px-3.5">Chi tiết cảnh báo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {report.dss2Overdue.map((item) => (
                      <tr key={item.MaHS} className="hover:bg-[#FEF2F2]/40">
                        <td className="py-2.5 px-3.5">
                          <div className="font-mono text-xs font-bold text-[#0F766E]">
                            {item.MaHS}
                          </div>
                          <div className="text-xs font-semibold text-[#0F172A]">
                            {item.HoTen}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {item.TenDV}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-mono font-semibold rounded-xs border whitespace-nowrap ${
                              item.TrangThai === 'CHO_BO_SUNG'
                                ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                                : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                            }`}
                          >
                            {item.TrangThai}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums text-[#334155] whitespace-nowrap">
                          <div>Nhận: {item.NgayNhan}</div>
                          <div className="text-[#B91C1C]">Hạn: {item.hanXuLy}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs font-bold tabular-nums text-[#B91C1C] whitespace-nowrap">
                          +{item.soNgayQuaHan} ngày
                        </td>
                        <td className="py-2.5 px-3.5 text-xs text-[#475569]">
                          <div>{item.lyDoCanhBao}</div>
                          {item.giayToThieu.length > 0 && (
                            <div className="text-[11px] text-[#B45309] mt-0.5">
                              Thiếu: {item.giayToThieu.join(', ')}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* DSS3: Recruitment Source Ratio Alert */}
          <section className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#B91C1C] text-white rounded-xs">
                  DSS3
                </span>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Tỷ lệ nguồn tuyển theo nhóm Vùng – Giới
                </h3>
              </div>
              <p className="text-xs text-[#64748B] mt-1">
                Công thức: <span className="font-mono font-semibold text-[#0F172A]">Tỷ lệ = Số HS đủ ĐK xét / Chỉ tiêu</span> · Bật cảnh báo màu đỏ khi tỷ lệ{' '}
                <span className="font-mono font-bold text-[#B91C1C]">&lt; {DSS3_MIN_SOURCE_RATIO.toFixed(1)}</span>.
              </p>
            </div>

            <div className="p-5 space-y-4">
              {report.dss3SourceRatios.map((row) => {
                // Scale bar to 2.5x maximum, with threshold line at 1.5 / 2.5 = 60%
                const pct = Math.min(100, (row.tyLeNguonTuyen / 2.5) * 100);
                const thresholdPct = (DSS3_MIN_SOURCE_RATIO / 2.5) * 100;
                return (
                  <div
                    key={row.MaNhom}
                    className={`p-3.5 rounded border ${
                      row.isLowSourceAlert
                        ? 'bg-[#FEF2F2]/60 border-[#FECACA]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#0F172A]">
                          {row.TenNhom}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#475569] mt-0.5">
                          Đủ ĐK xét: <strong>{row.soHoSoDuDkXet}</strong> HS · Chỉ tiêu:{' '}
                          <strong>{row.chiTieu}</strong>
                        </div>
                      </div>

                      <div className="text-right">
                        <div
                          className={`text-lg font-bold font-mono tabular-nums ${
                            row.isLowSourceAlert ? 'text-[#B91C1C]' : 'text-[#15803D]'
                          }`}
                        >
                          {row.tyLeNguonTuyen.toFixed(2)}x
                        </div>
                        <div
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${
                            row.isLowSourceAlert ? 'text-[#B91C1C]' : 'text-[#15803D]'
                          }`}
                        >
                          {row.isLowSourceAlert ? (
                            <>
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>Cảnh báo Đỏ (&lt; 1.5)</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đạt ngưỡng an toàn</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Visual threshold bar with 1.50 reference marker */}
                    <div className="mt-3 relative h-3 bg-[#E2E8F0] rounded-xs overflow-visible">
                      <div
                        className={`h-full rounded-xs transition-all ${
                          row.isLowSourceAlert ? 'bg-[#DC2626]' : 'bg-[#15803D]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      <div
                        className="absolute -top-1 bottom-[-4px] w-0.5 bg-[#0F172A]"
                        style={{ left: `${thresholdPct}%` }}
                        title="Ngưỡng an toàn 1.50x"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>0.00x</span>
                      <span className="font-mono font-semibold text-[#0F172A]">
                        Ngưỡng chuẩn 1.50x
                      </span>
                      <span>2.50x</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: DSS5 (ĐỀ XUẤT GỌI DỰ BỊ) & DSS6 (TIẾN ĐỘ NHẬP HỌC THỜI GIAN THỰC) */}
      {showDss56 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* DSS5: Reserve Candidate Recommendation */}
          <section className="xl:col-span-6 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#0F766E] text-white rounded-xs">
                  DSS5
                </span>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Đề xuất số lượng thí sinh dự bị cần chuẩn bị
                </h3>
              </div>
              <p className="text-xs text-[#64748B] mt-1">
                Công thức: <span className="font-mono font-semibold text-[#0F172A]">Dự bị cần chuẩn bị = ceil(Chỉ tiêu × (1 - p) × 1.2)</span> với <span className="font-mono">p</span> là tỷ lệ dự báo đến nhập học.
              </p>
            </div>

            {/* Interactive p control */}
            <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <Users className="w-4 h-4 text-[#0F766E]" />
                  <span>Tỷ lệ dự báo đến nhập học (p):</span>
                  <input
                    type="number"
                    min="0.50"
                    max="1.00"
                    step="0.01"
                    aria-label="Tỷ lệ dự báo đến nhập học p"
                    value={attendanceRateP}
                    onChange={(e) => handleRateInputChange(e.target.value)}
                    className="w-20 h-8 px-2 text-sm font-mono font-bold tabular-nums bg-white border border-[#94A3B8] rounded text-[#0F766E]"
                  />
                  <span className="font-mono text-[#475569]">
                    ({Math.round(attendanceRateP * 100)}%)
                  </span>
                </label>

                <div className="flex items-center gap-1">
                  {[0.7, 0.8, 0.85, 0.9, 0.95].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAttendanceRateP(preset)}
                      className={`h-7 px-2 text-xs font-mono rounded border cursor-pointer ${
                        Math.abs(attendanceRateP - preset) < 0.001
                          ? 'bg-[#0F766E] text-white border-[#0F766E] font-bold'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {preset.toFixed(2)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono text-[#64748B]">0.50</span>
                <input
                  type="range"
                  min="0.50"
                  max="1.00"
                  step="0.01"
                  aria-label="Thanh trượt tỷ lệ dự báo đến nhập học p"
                  value={attendanceRateP}
                  onChange={(e) => handleRateInputChange(e.target.value)}
                  className="flex-1 accent-[#0F766E] cursor-pointer"
                />
                <span className="text-[11px] font-mono text-[#64748B]">1.00</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left text-xs font-semibold text-[#475569]">
                    <th className="py-2.5 px-3.5">Nhóm (Giới – Vùng)</th>
                    <th className="py-2.5 px-3 text-right">Chỉ tiêu</th>
                    <th className="py-2.5 px-3 text-right">Dự kiến đến</th>
                    <th className="py-2.5 px-3 text-right">Dự bị cần gọi</th>
                    <th className="py-2.5 px-3 text-right">Dự bị hiện có</th>
                    <th className="py-2.5 px-3.5 text-right">Cần bổ sung</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {report.dss5Suggestions.map((row) => (
                    <tr key={row.MaNhom} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-3.5">
                        <span className="text-xs font-medium text-[#0F172A]">
                          {row.TenNhom}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#334155]">
                        {row.chiTieu}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                        {row.duKienDenNhapHoc}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0F766E]">
                        {row.duBiCanChuanBi}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#334155]">
                        {row.duBiHienCo}
                      </td>
                      <td
                        className={`py-3 px-3.5 text-right font-mono tabular-nums font-bold ${
                          row.thieuDuBi > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                        }`}
                      >
                        {row.thieuDuBi > 0 ? `+${row.thieuDuBi}` : 'Đủ'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#F8FAFC] border-t border-[#CBD5E1] font-semibold text-xs text-[#0F172A]">
                    <td className="py-2.5 px-3.5">Tổng cộng toàn đợt</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {report.dss6Totals.chiTieu}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {report.dss5Suggestions.reduce((s, r) => s + r.duKienDenNhapHoc, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F766E]">
                      {report.dss5TotalReserveNeeded}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {report.dss5Suggestions.reduce((s, r) => s + r.duBiHienCo, 0)}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[#B45309]">
                      +{report.dss5Suggestions.reduce((s, r) => s + r.thieuDuBi, 0)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* DSS6: Real-time Enrollment Progress Chart (Đã nhập học vs Chỉ tiêu còn trống) */}
          <section className="xl:col-span-6 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#0F766E] text-white rounded-xs">
                  DSS6
                </span>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Tiến độ nhập học theo nhóm
                </h3>
              </div>
              <p className="text-xs text-[#64748B] mt-1">
                <span className="font-semibold text-[#15803D]">Đã nhập học</span> so với{' '}
                <span className="font-semibold text-[#B45309]">chỉ tiêu còn trống</span>.
              </p>
            </div>

            <div className="p-5 space-y-4">
              {/* Legend */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#0F766E]">
                  Biểu đồ Đã nhập học vs Chỉ tiêu còn trống
                </span>
                <div className="flex items-center gap-3 text-[11px] text-[#475569]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 bg-[#15803D] inline-block rounded-[1px]" />
                    Đã nhập học
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 bg-[#D97706] inline-block rounded-[1px]" />
                    Chỉ tiêu còn trống
                  </span>
                </div>
              </div>

              {/* Grouped Column Chart SVG */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded p-3">
                <svg
                  viewBox="0 0 460 215"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Biểu đồ tiến độ nhập học thời gian thực so sánh Đã nhập học và Chỉ tiêu còn trống theo từng nhóm"
                >
                  {dss6Ticks.map((tick) => {
                    const y = 165 - (tick / dss6YMax) * 130;
                    return (
                      <g key={tick}>
                        <line
                          x1="36"
                          y1={y}
                          x2="444"
                          y2={y}
                          stroke={tick === 0 ? '#94A3B8' : '#E2E8F0'}
                          strokeWidth={tick === 0 ? 1.2 : 1}
                        />
                        <text
                          x="29"
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748B"
                          fontFamily="ui-monospace, SFMono-Regular, monospace"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  {report.dss6Progress.map((row, idx) => {
                    const groupWidth = 408 / Math.max(1, report.dss6Progress.length);
                    const groupCenter = 36 + groupWidth * idx + groupWidth / 2;
                    const barW = 34;
                    const gap = 8;

                    const enrolledH = (row.daNhapHoc / dss6YMax) * 130;
                    const vacantH = (row.chiTieuConTrong / dss6YMax) * 130;

                    const xEnrolled = groupCenter - barW - gap / 2;
                    const xVacant = groupCenter + gap / 2;

                    return (
                      <g key={row.MaNhom}>
                        <rect
                          x={xEnrolled}
                          y={165 - enrolledH}
                          width={barW}
                          height={Math.max(2, enrolledH)}
                          fill="#15803D"
                          rx="2"
                        />
                        <text
                          x={xEnrolled + barW / 2}
                          y={165 - enrolledH - 5}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="700"
                          fill="#15803D"
                          fontFamily="ui-monospace, SFMono-Regular, monospace"
                        >
                          {row.daNhapHoc}
                        </text>

                        <rect
                          x={xVacant}
                          y={165 - vacantH}
                          width={barW}
                          height={Math.max(2, vacantH)}
                          fill="#D97706"
                          rx="2"
                        />
                        <text
                          x={xVacant + barW / 2}
                          y={165 - vacantH - 5}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="700"
                          fill="#B45309"
                          fontFamily="ui-monospace, SFMono-Regular, monospace"
                        >
                          {row.chiTieuConTrong}
                        </text>

                        <text
                          x={groupCenter}
                          y="184"
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="#0F172A"
                          fontFamily="ui-monospace, SFMono-Regular, monospace"
                        >
                          {row.TenNhom}
                        </text>
                        <text
                          x={groupCenter}
                          y="200"
                          textAnchor="middle"
                          fontSize="10"
                          fill="#475569"
                          fontFamily="ui-monospace, SFMono-Regular, monospace"
                        >
                          {row.daNhapHoc}/{row.chiTieu} ({row.tyLeNhapHocPercent.toFixed(1)}%)
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Compact per-major real-time breakdown */}
              <div className="overflow-x-auto border border-[#E2E8F0] rounded">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-left font-semibold text-[#475569]">
                      <th className="py-2 px-3">Nhóm</th>
                      <th className="py-2 px-2.5 text-right">Chỉ tiêu</th>
                      <th className="py-2 px-2.5 text-right">Đã nhập học</th>
                      <th className="py-2 px-2.5 text-right">Chờ phúc tra</th>
                      <th className="py-2 px-2.5 text-right">Còn trống</th>
                      <th className="py-2 px-3 text-right">Tỷ lệ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {report.dss6Progress.map((row) => (
                      <tr key={row.MaNhom} className="hover:bg-[#F8FAFC]">
                        <td className="py-2 px-3 font-medium text-[#0F172A]">
                          {row.TenNhom}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                          {row.chiTieu}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#15803D]">
                          {row.daNhapHoc}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#334155]">
                          {row.choPhucTra}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-[#B45309]">
                          {row.chiTieuConTrong}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                          {row.tyLeNhapHocPercent.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
