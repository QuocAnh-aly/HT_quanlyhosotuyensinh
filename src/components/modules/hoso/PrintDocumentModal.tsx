import { fmtDiem } from '../../../types/schema';
import React from 'react';
import { Printer, X } from 'lucide-react';
import type { ReceivedApplicationSummary } from '../../../hooks/useAdmissionStore';
import { SHORT_LABELS_TRANGTHAI_HOSO } from '../../../types/schema';

export type PrintDocumentType = 'BIEN_NHAN' | 'PHIEU_BO_SUNG';

interface PrintDocumentModalProps {
  docType: PrintDocumentType;
  items: ReceivedApplicationSummary[];
  donViTen: string;
  officerName: string;
  onClose: () => void;
}

export function PrintDocumentModal({
  docType,
  items,
  donViTen,
  officerName,
  onClose,
}: PrintDocumentModalProps) {
  const first = items[0];
  const today = new Date();
  const dateText = `Hà Nội, ngày ${String(today.getDate()).padStart(2, '0')} tháng ${String(
    today.getMonth() + 1
  ).padStart(2, '0')} năm ${today.getFullYear()}`;

  const supplementItems = items.filter(
    (item) => item.TrangThai === 'CHO_BO_SUNG' || item.GiayToThieu.length > 0
  );
  const displayRows = docType === 'PHIEU_BO_SUNG' && supplementItems.length > 0 ? supplementItems : items;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-preview-title"
        className="bg-white border border-[#CBD5E1] rounded-xl max-w-4xl w-full my-6 overflow-hidden shadow-lg"
      >
        {/* Modal Toolbar (hidden when printing) */}
        <div className="no-print px-5 py-3.5 bg-[#0F766E] text-white flex items-center justify-between gap-3">
          <div>
            <h3 id="print-preview-title" className="text-sm font-bold">
              {docType === 'BIEN_NHAN'
                ? 'Xem trước mẫu in: Biên nhận tiếp nhận hồ sơ sơ tuyển'
                : 'Xem trước mẫu in: Phiếu yêu cầu bổ sung hồ sơ sơ tuyển'}
            </h3>
            <p className="text-xs text-[#CBD5E1]">
              Biểu mẫu chuẩn hành chính quân sự — hỗ trợ in trực tiếp qua trình duyệt
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-semibold bg-white text-[#0F766E] hover:bg-[#F1F5F9] rounded flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In biểu mẫu (window.print)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem trước mẫu in"
              className="p-1.5 text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Formal Printable Sheet */}
        <div className="mta-print-sheet p-8 sm:p-10 bg-white text-[#0F172A] space-y-6 text-sm leading-relaxed">
          {/* Official Vietnamese Institutional Letterhead */}
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <div className="text-xs font-semibold tracking-wide">BỘ QUỐC PHÒNG</div>
              <div className="text-xs font-bold tracking-wide">
                HỌC VIỆN KỸ THUẬT QUÂN SỰ
              </div>
              <div className="w-28 h-[1px] bg-[#0F172A] mx-auto mt-1" />
              <div className="mt-2 text-xs font-mono">
                Số: {first?.SoCongVan ? `BN-${first.SoCongVan}` : 'BN-2026/HĐTS'}
              </div>
            </div>
            <div>
              <div className="text-xs font-bold tracking-wide">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </div>
              <div className="text-xs font-semibold">Độc lập - Tự do - Hạnh phúc</div>
              <div className="w-36 h-[1px] bg-[#0F172A] mx-auto mt-1" />
              <div className="mt-2 text-xs italic">{dateText}</div>
            </div>
          </div>

          {/* Document Title */}
          <div className="text-center pt-2">
            <h4 className="text-lg font-bold tracking-wide">
              {docType === 'BIEN_NHAN'
                ? 'BIÊN NHẬN TIẾP NHẬN HỒ SƠ SƠ TUYỂN'
                : 'PHIẾU YÊU CẦU BỔ SUNG HỒ SƠ SƠ TUYỂN'}
            </h4>
            <p className="text-xs text-[#334155] mt-1">
              Đợt tuyển sinh: <strong className="font-mono">{first?.MaDot ?? 'DOT2026'}</strong> ·
              Căn cứ Công văn gửi hồ sơ số:{' '}
              <strong className="font-mono">{first?.SoCongVan || 'Chưa ghi'}</strong>
            </p>
          </div>

          {/* Metadata Block */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-6 text-xs border-y border-[#CBD5E1] py-3">
            <div>
              <span className="text-[#475569]">Đơn vị gửi hồ sơ:</span>{' '}
              <strong className="text-[#0F172A]">{donViTen}</strong>
            </div>
            <div>
              <span className="text-[#475569]">Ngày tiếp nhận:</span>{' '}
              <strong className="font-mono">{first?.NgayNhan ?? today.toISOString().slice(0, 10)}</strong>
            </div>
            <div>
              <span className="text-[#475569]">Cán bộ tiếp nhận:</span>{' '}
              <strong className="text-[#0F172A]">{officerName}</strong>
            </div>
            <div>
              <span className="text-[#475569]">Tổng số hồ sơ trong phiếu:</span>{' '}
              <strong className="font-mono tabular-nums">{displayRows.length} hồ sơ</strong>
            </div>
          </div>

          {/* Body Content */}
          {docType === 'BIEN_NHAN' ? (
            <div className="space-y-3">
              <p className="text-xs">
                Ban Thư ký — Tổ tiếp nhận Hội đồng Tuyển sinh Học viện Kỹ thuật Quân sự xác nhận
                đã tiếp nhận và kiểm tra sơ bộ các hồ sơ sơ tuyển sau:
              </p>
              <table className="w-full text-xs border-collapse border border-[#94A3B8]">
                <thead>
                  <tr className="bg-[#F1F5F9]">
                    <th className="border border-[#94A3B8] py-2 px-2 text-center w-10">STT</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">Mã HS</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">Họ tên thí sinh</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">CCCD (ẩn)</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">Tổ hợp</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-right">Điểm XT</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">Kết quả phân loại</th>
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((row, idx) => (
                    <tr key={row.MaHS}>
                      <td className="border border-[#94A3B8] py-1.5 px-2 text-center font-mono tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2 font-mono font-semibold">
                        {row.MaHS}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2 font-medium">
                        {row.HoTen}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2 font-mono">
                        {row.CCCD_Masked}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2">
                        {row.ToHop}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2 text-right font-mono tabular-nums">
                        {fmtDiem(row.DiemXetTuyen)}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2 font-semibold">
                        {SHORT_LABELS_TRANGTHAI_HOSO[row.TrangThai]} ({row.TrangThai})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs">
                Qua kiểm tra danh mục giấy tờ bắt buộc theo quy chế tuyển sinh quân sự, Ban Thư ký
                đề nghị <strong>{donViTen}</strong> thông báo thí sinh hoàn thiện và gửi bổ sung
                các giấy tờ còn thiếu trong thời hạn <strong>05 ngày làm việc</strong> kể từ ngày
                ký phiếu:
              </p>

              <table className="w-full text-xs border-collapse border border-[#94A3B8]">
                <thead>
                  <tr className="bg-[#F1F5F9]">
                    <th className="border border-[#94A3B8] py-2 px-2 text-center w-10">STT</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">Mã HS</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">Họ tên · CCCD</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">Tổ hợp</th>
                    <th className="border border-[#94A3B8] py-2 px-2 text-left">
                      Danh mục giấy tờ / nội dung cần bổ sung
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((row, idx) => (
                    <tr key={row.MaHS}>
                      <td className="border border-[#94A3B8] py-1.5 px-2 text-center font-mono tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2 font-mono font-semibold">
                        {row.MaHS}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2">
                        <div className="font-medium">{row.HoTen}</div>
                        <div className="font-mono text-[11px]">{row.CCCD_Masked}</div>
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2">
                        {row.ToHop}
                      </td>
                      <td className="border border-[#94A3B8] py-1.5 px-2">
                        {row.GiayToThieu.length > 0 ? (
                          <ul className="list-disc pl-4 space-y-0.5">
                            {row.GiayToThieu.map((doc) => (
                              <li key={doc}>{doc}</li>
                            ))}
                          </ul>
                        ) : (
                          <span>{row.LyDo || 'Bổ sung giấy tờ xác nhận theo thông báo của Tổ tiếp nhận'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-6 pt-6 text-center text-xs">
            <div>
              <div className="font-bold">ĐẠI DIỆN ĐƠN VỊ GỬI HỒ SƠ</div>
              <div className="italic text-[#475569]">(Ký, ghi rõ họ tên)</div>
              <div className="h-16" />
              <div className="font-medium">{donViTen}</div>
            </div>
            <div>
              <div className="font-bold">CÁN BỘ TIẾP NHẬN HỒ SƠ</div>
              <div className="italic text-[#475569]">(Ký, ghi rõ họ tên)</div>
              <div className="h-16" />
              <div className="font-semibold">{officerName}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
