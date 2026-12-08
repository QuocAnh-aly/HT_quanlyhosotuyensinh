import { useEffect, useState } from 'react';
import { apiGet } from '../api/client';
import type { DatabaseState, MaNhomQuyen, TrangThaiHoSo } from '../types/schema';
import type { NavSection } from '../utils/navigation';

interface Props {
  db: DatabaseState;
  sections: NavSection[];
  onSelect: (id: string) => void;
  role: MaNhomQuyen;
}

const STATUS: Record<TrangThaiHoSo, string> = {
  DA_NHAN: 'Đã nhận',
  HOP_LE: 'Hợp lệ',
  CHO_BO_SUNG: 'Chờ bổ sung',
  TRA_LAI: 'Trả lại',
  DU_DK_XET: 'Đủ điều kiện xét',
  TRUNG_TUYEN: 'Trúng tuyển',
  DU_BI: 'Dự bị',
  KHONG_TRUNG_TUYEN: 'Không trúng tuyển',
  CHO_PHUC_TRA: 'Chờ phúc tra',
  DA_NHAP_HOC: 'Đã nhập học',
  KHONG_NHAP_HOC: 'Không nhập học',
};

export function TongQuan({ db, sections, onSelect, role }: Props) {
  const [alerts, setAlerts] = useState<number | null>(null);
  const alertScreen = sections.flatMap((s) => s.items).find((i) => i.resource === 'canhbao');
  useEffect(() => {
    if (role !== 'LANH_DAO' && role !== 'QUAN_TRI') return;
    apiGet<{ rows: Array<{ Muc: string }> }>('/r/canhbao')
      .then((r) => setAlerts(r.rows.filter((x) => x.Muc === 'Cao').length))
      .catch(() => setAlerts(null));
  }, [role]);

  const total = db.HOSO.length;
  const count = (...states: TrangThaiHoSo[]) => db.HOSO.filter((h) => states.includes(h.TrangThai)).length;
  const cards: Array<[string, number]> = [
    ['Tổng hồ sơ', total],
    ['Chờ xử lý', count('DA_NHAN', 'CHO_BO_SUNG')],
    ['Trúng tuyển', count('TRUNG_TUYEN', 'CHO_PHUC_TRA', 'DA_NHAP_HOC', 'KHONG_NHAP_HOC')],
    ['Đã nhập học', count('DA_NHAP_HOC')],
  ];

  return (
    <div className="space-y-6">
      {alerts !== null && alertScreen && (
        <button
          type="button"
          onClick={() => onSelect(alertScreen.id)}
          className={`w-full text-left rounded-2xl border p-4 text-sm cursor-pointer ${
            alerts > 0 ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {alerts > 0 ? `${alerts} cảnh báo mức cao cần xem xét.` : 'Không có cảnh báo mức cao.'} Xem mục Cảnh báo an ninh →
        </button>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map(([label, value]) => (
          <div key={label} className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-sm font-bold mb-4">Hồ sơ theo trạng thái</h2>
          <div className="space-y-3">
            {(Object.keys(STATUS) as TrangThaiHoSo[])
              .filter((s) => count(s) > 0)
              .map((s) => (
                <div key={s} className="flex items-center gap-3 text-xs">
                  <span className="w-32 shrink-0 text-slate-600">{STATUS[s]}</span>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full">
                    <div className="h-2 bg-teal-600 rounded-full" style={{ width: `${(count(s) / total) * 100}%` }} />
                  </div>
                  <span className="w-8 text-right font-semibold tabular-nums">{count(s)}</span>
                </div>
              ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="text-sm font-bold mb-4">Chức năng của bạn</h2>
          <div className="grid sm:grid-cols-2 gap-2">
            {sections
              .slice(1)
              .flatMap((s) => s.items)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="text-left text-xs px-3 py-2.5 border border-slate-200 rounded-xl hover:border-teal-600 hover:bg-teal-50 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}
