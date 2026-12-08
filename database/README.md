# CSDL TuyenSinhQS (SQL Server 2019 trở lên)

## Cài đặt

Chạy lần lượt `01` → `10` bằng SSMS (mở file, bấm Execute) hoặc PowerShell:

```powershell
foreach ($f in '01_tao_csdl','02_thu_tuc_view','03_du_lieu_mau','04_phan_quyen','05_thu_tuc_api','06_thu_tuc_sua_xoa_isr','07_hoan_thien','08_bo_sung_bao_cao','09_diem_tu_he_thong_dao_tao','10_bo_sung_trinh_sat') {
  sqlcmd -S '(localdb)\MSSQLLocalDB' -b -f 65001 -i "database\$f.sql"
}
```

Với SQL Server thường, đổi tên máy chủ sau `-S` (ví dụ `localhost\SQLEXPRESS`).
Nếu CSDL đã tồn tại, script 01 sẽ dừng; xóa CSDL cũ trước khi chạy lại.

Tài khoản mẫu (mật khẩu `Mta@2026`): `lanhdao_hdts`, `thuky_tiepnhan`, `xulydiem_01`,
`nhaphoc_thamtra`, `quantri_ht`. Toàn bộ dữ liệu là giả lập.

## Thành phần

| File | Nội dung |
|---|---|
| 01 | 38 bảng theo Phụ lục B (bỏ NGANH_TOHOP), ràng buộc, chỉ mục, khóa mã hóa, trigger chỉ ghi thêm |
| 02 | Thủ tục nghiệp vụ, kiểm tra nhật ký/toàn vẹn, view `vw_APP_*` và `vw_DSS_TienDoTiepNhan` |
| 03 | 30 hồ sơ mẫu lấy từ `src/data/seedData.ts` |
| 04 | Vai trò CSDL theo Bảng 4.9, vai trò `r_UngDung` cho máy chủ ứng dụng |
| 05 | Thủ tục cho API: danh mục, kế hoạch, người dùng |
| 06 | Sửa/xóa danh mục, sửa/hủy hồ sơ, điểm thi, yêu cầu thay đổi, ISR |
| 07 | Áp dụng yêu cầu thay đổi, tính điểm xét tuyển, điểm rủi ro, đổi mật khẩu, sao lưu |
| 08 | Khóa theo mốc, công bố, tiêu chí phụ, điểm ưu tiên, xét bổ sung, bàn giao, nhận tệp và đối chiếu, danh mục tổ hợp/ưu tiên/tỉnh, xuất có kiểm soát, cảnh báo, cổng tra cứu, ISR tự động |
| 09 | Điểm chỉ lấy từ tệp của hệ thống đào tạo: tiếp nhận hồ sơ không có điểm, Ban Thư ký không sửa điểm, không khóa đợt khi còn hồ sơ đủ điều kiện xét chưa có điểm |
| 10 | Trinh sát: tiếp nhận hồ sơ có số điện thoại (mã hóa) cho quy tắc I03; Chạy quy tắc báo số dấu hiệu tìm được. Tổ hợp có cờ “Dùng xét tuyển” (C00, D01 mặc định tắt); ứng dụng đọc danh sách tổ hợp từ CSDL |

Tệp CSV mẫu (điểm thi, nguyện vọng) tải bằng nút “Tệp mẫu” trên màn hình 4.1 Xử lý điểm.

## Kết nối với ứng dụng web

Đã nối qua máy chủ Express trong `server/` (`npm run api`, rồi `npm run dev`).

- Quyền ghi được kiểm tra trong thủ tục; `@TenDangNhap` lấy từ phiên trên máy chủ.
- Quyền quản lý danh mục theo `src/utils/rbac.ts` (Quản trị hệ thống), **khác Bảng 4.9** của báo cáo (Phòng Đào tạo).
- Ban Tiếp nhận / Khám / Thẩm tra chỉ nhận dữ liệu hồ sơ đã trúng tuyển; các nhóm khác nhận toàn bộ.
- Phiên đăng nhập giữ trong bộ nhớ máy chủ (khởi động lại API phải đăng nhập lại).
- Ba phương án điểm chuẩn để so sánh vẫn lưu trên trình duyệt; bảng `DIEMCHUAN` giữ mức đang chọn.
- Dùng thật: tài khoản kết nối chỉ nên thuộc vai trò `r_UngDung`, đặt `DEMO_MODE=0`, dùng HTTPS.

## Điểm khác so với báo cáo (nên cập nhật báo cáo hoặc giải thích)

- **Xét tuyển không theo ngành** (đúng thực tế trường quân đội): chỉ tiêu `CHITIEU` và điểm chuẩn `DIEMCHUAN`
  có khóa `(MaDot, MaVung, GioiTinh)` – một điểm chuẩn chung của học viện cho mỗi Vùng – Giới tính.
  Hồ sơ và nguyện vọng không chọn ngành; `HOSO.MaNganh` để trống, được gán sau khi nhập học
  (`sp_PhanNganh`, màn hình 5.x Phân ngành). Bỏ bảng `NGANH_TOHOP`; tệp nguyện vọng chỉ còn `CCCD,MaDot,ThuTu,MaToHop`.
- Tiêu chí phụ khi bằng điểm chọn được: `DIEMCHUAN.TieuChiPhu` = `TOAN` (Toán rồi tổng điểm thi),
  `TONG` (tổng điểm thi rồi Toán) hoặc `LAY_CA` (lấy hết, trình HĐTS).

- Thêm cột: `NHOMND.MaNhomApp`, `THISINH_BM.CCCD_Che/SucKhoe_MaHoa/LyLich_MaHoa`, `NHAPHOC.KQThamTra`.
- `DOTTS.TrangThai` thêm `XET`; kết quả nhập học thêm `KHONG_DAT`/`THIEU`.
- `MaDot` dùng `DOT2026`, `MaHS` dùng `HS2026001` theo ứng dụng (báo cáo ghi `TS2026`, `HS26-xxxx`).
- Mã khu vực `KV2-NT` dài 6 ký tự, vượt `VARCHAR(5)` của báo cáo; dùng `KV2NT`.
- Chuyển trạng thái thêm `HOP_LE → CHO_BO_SUNG/TRA_LAI` và `DU_BI → KHONG_TRUNG_TUYEN` như ứng dụng.
- `sp_ChuyenTrangThai` nhận người thực hiện qua tham số thay cho `SESSION_CONTEXT`.
- Thêm cột `NGANH.HieuLuc`, `NGUYENVONG.GhiChuXet`; thêm bảng `THAMSO_XT`, `LANNHAP_TEP`, `TAM_DIEMTHI`, `TAM_NGUYENVONG`, `BANGIAO_HV`, `BANGIAO_CT`.
- Vòng đời đợt: MO (tiếp nhận) → XET (khóa, duyệt điểm chuẩn) → KHOA (đã công bố). Script 08 đưa `DOT2026` mẫu về MO một lần.
- Duyệt điểm chuẩn chỉ ghi kết quả dự kiến; trạng thái hồ sơ đổi khi công bố (Ban Thư ký đề nghị, lãnh đạo duyệt).
- Bằng điểm ở vị trí cắt: xếp theo điểm Toán rồi tổng điểm thi; còn bằng thì lấy cả và đánh dấu cần HĐTS quyết định.
- Chỗ trống xét bổ sung trừ cả thí sinh trúng tuyển chưa đến (báo cáo chỉ trừ chờ phúc tra và đã nhập học).
- Nhập học quá hạn: không chặn hẳn, nhưng phải ghi số quyết định của HĐTS vào ghi chú.
- Cổng tra cứu chỉ hỏi mã hồ sơ, đọc `KQ_CONGBO` trên cùng máy chủ.

## Chưa làm / cần làm trước khi dùng thật

- Chưa chia filegroup, phân vùng theo năm, lịch sao lưu (mục 4.3.2).
- `KQ_CONGBO` nằm chung CSDL, chưa tách máy chủ DMZ.
- `DIEMTHI` và các bảng ISR (trừ `NGUONTIN`, quy tắc I03–I06) chưa có dữ liệu mẫu.
- Quy tắc ISR chạy khi bấm nút, chưa có lịch chạy đêm (LocalDB không có SQL Agent).
- Chưa kiểm tra chữ ký số tệp danh sách, chưa ký số giấy báo; mã QR là mô phỏng.
- Phòng Đào tạo (`PHONG_DT`) có trong CSDL nhưng chưa có tài khoản; danh mục do Quản trị hệ thống quản lý.
- Đổi mật khẩu master key trong file 01, sao lưu chứng thư `Cert_TSQS` (mất chứng thư là mất dữ liệu mã hóa).
- Mật khẩu băm SHA-512 một vòng có muối; hệ thống thật nên băm bằng bcrypt/Argon2 ở máy chủ ứng dụng.
