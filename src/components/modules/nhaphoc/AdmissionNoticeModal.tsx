import { fmtDiem } from '../../../types/schema';
import React, { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import type { HOSO, THISINH_BM, THISINH_CB } from '../../../types/schema';
import { LABELS_GIOITINH, LABELS_VUNG } from '../../../types/schema';
import { sha256Hex } from '../../../utils/crypto';

interface AdmissionNoticeModalProps {
  hoso: HOSO;
  tsCb: THISINH_CB;
  tsBm?: THISINH_BM;
  tenDonVi: string;
  onClose: () => void;
}

/**
 * Generates a deterministic 21x21 QR-like SVG matrix from a SHA-256 hex digest,
 * complete with 3 standard 7x7 corner finder patterns for authentic document rendering.
 */
function buildSimulatedQrMatrix(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (top: number, left: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[top + r][left + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic data bits from double SHA-256 hex
  const h1 = sha256Hex(payload);
  const h2 = sha256Hex(`${payload}:MTA_VERIFY`);
  const hex = h1 + h2;
  let bitIdx = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      const isTiming = r === 6 || c === 6;
      if (inTopLeft || inTopRight || inBottomLeft || isTiming) continue;

      const nibble = parseInt(hex[Math.floor(bitIdx / 4) % hex.length], 16);
      const bit = (nibble >> (3 - (bitIdx % 4))) & 1;
      grid[r][c] = bit === 1;
      bitIdx++;
    }
  }

  return grid;
}

export function AdmissionNoticeModal({
  hoso,
  tsCb,
  tsBm,
  tenDonVi,
  onClose,
}: AdmissionNoticeModalProps) {
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const yyyy = today.getFullYear();

  const qrPayload = useMemo(
    () => `MTA|GBNH|${hoso.MaDot}|${hoso.MaHS}|${hoso.MaTS}|${fmtDiem(hoso.DiemXetTuyen)}`,
    [hoso]
  );
  const qrHash = useMemo(() => sha256Hex(qrPayload).slice(0, 16).toUpperCase(), [qrPayload]);
  const qrMatrix = useMemo(() => buildSimulatedQrMatrix(qrPayload), [qrPayload]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gbnh-preview-title"
    >
      <div className="bg-white border border-[#CBD5E1] rounded-xl max-w-3xl w-full my-auto shadow-lg overflow-hidden">
        {/* Modal Control Header */}
        <div className="px-5 py-3.5 bg-[#0F766E] text-white flex items-center justify-between gap-3 no-print">
          <div>
            <h3 id="gbnh-preview-title" className="text-sm font-bold">
              Xem trước mẫu in: Giấy báo Trúng tuyển và Nhập học
            </h3>
            <p className="text-xs text-[#CBD5E1]">
              Đầy đủ phần đầu – thân – cuối theo quy chuẩn hành chính quân sự kèm mã QR xác thực điện tử.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-white text-[#0F766E] hover:bg-[#F1F5F9] text-xs font-semibold rounded flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>In Giấy báo (window.print)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng xem trước giấy báo nhập học"
              className="p-1.5 text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Official Printable Sheet */}
        <div className="mta-print-sheet p-5 sm:p-6 bg-white text-[#111] space-y-3.5 max-h-[84vh] overflow-y-auto text-[13px] leading-snug">
          {/* PHẦN ĐẦU (Administrative Header) */}
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <div className="font-semibold uppercase text-xs tracking-wide">BỘ QUỐC PHÒNG</div>
              <div className="font-bold uppercase text-xs border-b border-[#111] inline-block pb-0.5">
                HỌC VIỆN KỸ THUẬT QUÂN SỰ
              </div>
              <div className="text-xs mt-1.5 font-mono">
                Số: {hoso.MaHS.replace('HS', '')}/GBNH-HVKTQS
              </div>
            </div>
            <div>
              <div className="font-bold uppercase text-xs tracking-wide">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </div>
              <div className="font-semibold text-xs border-b border-[#111] inline-block pb-0.5">
                Độc lập - Tự do - Hạnh phúc
              </div>
              <div className="text-xs italic mt-1.5">
                Hà Nội, ngày {dd} tháng {mm} năm {yyyy}
              </div>
            </div>
          </div>

          {/* PHẦN THÂN (Body) */}
          <div className="text-center pt-1">
            <h4 className="text-lg font-bold tracking-wide uppercase text-[#111]">
              GIẤY BÁO TRÚNG TUYỂN VÀ NHẬP HỌC
            </h4>
            <p className="text-xs font-semibold uppercase mt-0.5 text-[#333]">
              ĐÀO TẠO KỸ SƯ QUÂN SỰ DÀI HẠN — ĐỢT TUYỂN SINH {hoso.MaDot}
            </p>
          </div>

          <div className="text-xs text-[#222] text-center italic">
            Căn cứ Quyết định phê duyệt điểm chuẩn tuyển sinh đại học quân sự của Hội đồng Tuyển sinh Học viện Kỹ thuật Quân sự;
          </div>

          <div className="border border-[#CBD5E1] rounded p-4 bg-[#FAFBFB] space-y-2 text-xs">
            <div className="font-bold uppercase text-[#0F766E] pb-1.5 border-b border-[#E2E8F0]">
              HỘI ĐỒNG TUYỂN SINH HỌC VIỆN KỸ THUẬT QUÂN SỰ TRÂN TRỌNG BÁO TIN TRÚNG TUYỂN:
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-1">
              <div>
                Họ và tên thí sinh:{' '}
                <strong className="uppercase text-[13px] text-[#111]">{tsCb.HoTen}</strong>
              </div>
              <div>
                Mã hồ sơ (MaHS): <strong className="font-mono">{hoso.MaHS}</strong>
              </div>
              <div>
                Ngày sinh: <strong className="font-mono">{tsCb.NgaySinh}</strong> · Giới tính:{' '}
                <strong>{LABELS_GIOITINH[tsCb.GioiTinh]}</strong>
              </div>
              <div>
                Số CCCD (ẩn):{' '}
                <strong className="font-mono">{tsBm?.CCCD_Masked ?? '************'}</strong>
              </div>
              <div>
                Đơn vị sơ tuyển: <strong>{tenDonVi}</strong>
              </div>
              <div>
                Khu vực xét tuyển: <strong>{LABELS_VUNG[tsCb.Vung]}</strong>
              </div>
              <div>
                Trúng tuyển vào: <strong>Học viện</strong> (phân ngành sau khi nhập học)
              </div>
              <div>
                Tổ hợp & Điểm xét tuyển:{' '}
                <strong className="font-mono">
                  {hoso.ToHop} — {fmtDiem(hoso.DiemXetTuyen)} điểm
                </strong>
              </div>
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#222]">
            <p>
              <strong>1. Thời gian và địa điểm tập trung nhập học:</strong> Đúng{' '}
              <strong>07h30 ngày 26/08/2026</strong> tại Trụ sở chính Học viện Kỹ thuật Quân sự — Số 236 Hoàng Quốc Việt, phường Cổ Nhuế 1, quận Bắc Từ Liêm, TP. Hà Nội.
            </p>
            <div>
              <strong>2. Thủ tục bắt buộc khi đến nhập học (đối chiếu 03 Ban chuyên môn):</strong>
              <ul className="list-disc pl-5 mt-1 space-y-0.5">
                <li>
                  <strong>Ban Tiếp nhận hồ sơ gốc:</strong> Nộp bản chính Giấy báo nhập học, Bằng tốt nghiệp THPT (hoặc Giấy chứng nhận tốt nghiệp tạm thời), Học bạ THPT bản chính, Giấy khai sinh, Căn cước công dân và Hồ sơ nghĩa vụ quân sự/Đoàn/Đảng.
                </li>
                <li>
                  <strong>Ban Thẩm tra lý lịch:</strong> Kiểm tra xác minh hồ sơ lý lịch chính trị gốc theo quy định của Bộ Quốc phòng.
                </li>
                <li>
                  <strong>Ban Khám phúc tra sức khỏe:</strong> Thực hiện khám phúc tra sức khỏe đầu vào tại Bệnh xá Học viện.
                </li>
              </ul>
            </div>
            <p className="italic text-[#444]">
              Lưu ý: Quá thời hạn 05 ngày kể từ ngày nhập học quy định mà thí sinh không có mặt và không có lý do chính đáng sẽ bị hủy kết quả trúng tuyển (chuyển trạng thái KHONG_NHAP_HOC).
            </p>
          </div>

          {/* PHẦN CUỐI (Footer with Simulated Verification QR + Official Signature) */}
          <div className="pt-4 border-t border-[#CBD5E1] grid grid-cols-2 gap-6 items-start">
            {/* Left: Simulated QR Code */}
            <div className="flex items-start gap-3">
              <div className="p-1.5 border border-[#0F766E] bg-white shrink-0">
                <svg
                  width="88"
                  height="88"
                  viewBox="0 0 21 21"
                  role="img"
                  aria-label={`Mã QR xác thực điện tử cho hồ sơ ${hoso.MaHS}`}
                  shapeRendering="crispEdges"
                >
                  <rect width="21" height="21" fill="#FFFFFF" />
                  {qrMatrix.map((row, rIdx) =>
                    row.map((filled, cIdx) =>
                      filled ? (
                        <rect
                          key={`${rIdx}-${cIdx}`}
                          x={cIdx}
                          y={rIdx}
                          width="1"
                          height="1"
                          fill="#0F172A"
                        />
                      ) : null
                    )
                  )}
                </svg>
              </div>
              <div className="text-[11px] space-y-1 text-[#333]">
                <div className="font-bold uppercase text-[#0F766E]">
                  Mã QR Xác thực Điện tử (Mô phỏng)
                </div>
                <div className="font-mono text-[10px]">
                  Mã tra cứu: <strong>MTA-{hoso.MaHS}</strong>
                </div>
                <div className="font-mono text-[10px] text-[#555] break-all">
                  SHA-256: {qrHash}
                </div>
                <div className="text-[10px] text-[#555]">
                  Quét mã tại bàn đón tiếp Ban Tiếp nhận để đối chiếu nhanh thông tin trúng tuyển.
                </div>
              </div>
            </div>

            {/* Right: Chairman Signature */}
            <div className="text-center text-xs">
              <div className="font-bold uppercase">TM. HỘI ĐỒNG TUYỂN SINH</div>
              <div className="font-bold uppercase">CHỦ TỊCH — GIÁM ĐỐC HỌC VIỆN</div>
              <div className="italic text-[#555] text-[11px]">(Ký tên, đóng dấu)</div>
              <div className="h-9" />
              <div className="font-bold text-[13px]">Thiếu tướng Nguyễn Văn Hùng</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
