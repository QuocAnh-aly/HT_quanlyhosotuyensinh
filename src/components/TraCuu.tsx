/* Cổng tra cứu cho thí sinh (CN5.1, KS07): chỉ đọc bản sao kết quả đã công bố, không cần đăng nhập */
import React, { useState } from 'react';

const LABELS: Record<string, string> = {
  TRUNG_TUYEN: 'Trúng tuyển',
  DU_BI: 'Dự bị',
  KHONG_TRUNG_TUYEN: 'Không trúng tuyển',
};

export function TraCuu({ onBack }: { onBack: () => void }) {
  const [maHS, setMaHS] = useState('');
  const [kq, setKq] = useState<{ MaHS: string; HoTenChe: string; KetQua: string } | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  const tim = async (e: React.FormEvent) => {
    e.preventDefault();
    setKq(null);
    setLoi(null);
    try {
      const res = await fetch(`/api/tra-cuu?maHS=${encodeURIComponent(maHS.trim())}`);
      const data = await res.json();
      if (!res.ok) setLoi(data.error ?? 'Không tra cứu được.');
      else setKq(data);
    } catch {
      setLoi('Không kết nối được máy chủ.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Tra cứu kết quả xét tuyển</h1>
          <p className="text-sm text-slate-500 mt-1">Chỉ hiển thị kết quả đã công bố. Họ tên được che một phần.</p>
        </div>
        <form onSubmit={tim} className="flex gap-2">
          <input
            aria-label="Mã hồ sơ"
            required
            value={maHS}
            onChange={(e) => setMaHS(e.target.value)}
            placeholder="Mã hồ sơ, ví dụ HS2026001"
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg cursor-pointer">
            Tra cứu
          </button>
        </form>
        {loi && <p className="text-sm text-red-700">{loi}</p>}
        {kq && (
          <div className="border border-slate-200 rounded-xl p-4 text-sm space-y-1">
            <div>
              Mã hồ sơ: <strong>{kq.MaHS}</strong>
            </div>
            <div>
              Họ tên: <strong>{kq.HoTenChe}</strong>
            </div>
            <div>
              Kết quả: <strong className="text-teal-700">{LABELS[kq.KetQua] ?? kq.KetQua}</strong>
            </div>
          </div>
        )}
        <button type="button" onClick={onBack} className="text-sm text-slate-600 underline cursor-pointer">
          Quay lại đăng nhập cán bộ
        </button>
      </div>
    </div>
  );
}
