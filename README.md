# Hệ thống Quản lý Tiếp nhận & Theo dõi Hồ sơ Tuyển sinh

**Đề tài:** Hệ thống thông tin quản lý tiếp nhận và theo dõi hồ sơ tuyển sinh tại học viện, nhà trường Quân đội (khảo sát điển hình: Học viện Kỹ thuật Quân sự).

**Môn học:** Hệ thống thông tin hỗ trợ quản lý điều hành trong Quân đội.

Tài liệu này mô tả **cách tiến hành làm hệ thống** — tức là đi từ báo cáo phân tích – thiết kế (`baocao/Nhom_20.docx`) đến sản phẩm phần mềm chạy được trong thư mục này. README gồm hai phần lớn:

1. **Phần A — Quy trình xây dựng hệ thống** (phương pháp, 6 bước phân tích thiết kế hướng cấu trúc, ánh xạ sang mã nguồn).
2. **Phần B — Hướng dẫn cài đặt, chạy và sử dụng** demo.

---

## 0. Tóm tắt hệ thống

Bài toán cốt lõi: mỗi năm học viện nhận 2.000–4.000 hồ sơ sơ tuyển do Ban TSQS các tỉnh/đơn vị gửi về; hiện trạng làm thủ công trên giấy + bảng tính rời nên không trả lời nhanh được câu hỏi *"hồ sơ này đang ở đâu, xử lý đến bước nào, ai xử lý"*.

Hệ thống giải quyết bằng một nguyên tắc trung tâm: **mỗi hồ sơ có một mã duy nhất (`MaHS`) và một lịch sử xử lý đầy đủ (`THEODOI_HS`)** — mọi thay đổi trạng thái đều được ghi vết, truy được người thực hiện và thời điểm.

Luồng nghiệp vụ chính (vòng đời một hồ sơ):

```
DA_NHAN → HOP_LE/CHO_BO_SUNG/TRA_LAI → DU_DK_XET
        → TRUNG_TUYEN/DU_BI/KHONG_TRUNG_TUYEN
        → CHO_PHUC_TRA → DA_NHAP_HOC/KHONG_NHAP_HOC
```

---

# PHẦN A — QUY TRÌNH XÂY DỰNG HỆ THỐNG

Hệ thống được làm theo **phương pháp phân tích – thiết kế hướng cấu trúc**, đúng trình tự của học phần. Mỗi bước tạo ra một đầu ra (artifact) làm đầu vào cho bước sau.

```
Khảo sát  →  Phân tích chức năng  →  Phân tích dữ liệu  →  Thiết kế  →  Thiết kế bổ sung  →  Thiết kế chương trình
(Phần I)      (BFD/DFD/P-Spec)        (ERD → Quan hệ)       (TK CSDL…)   (ATTT quân sự)        (Giao diện/Code)
```

## Bước 1 — Khảo sát hệ thống (Phần I báo cáo)

**Mục tiêu:** nắm hiện trạng, tìm điểm yếu, xác định yêu cầu hệ thống mới.

Cách làm:
- Tiếp cận **từ trên xuống** (HĐTS → các ban/tổ), kiểm tra lại **từ dưới lên** tại chỗ làm việc.
- 4 phương pháp thu thập thông tin: nghiên cứu tài liệu (Thông tư 41/2025/TT-BQP, Hướng dẫn 859/HD-TSQS, Thông tư 105/2023/TT-BQP), phỏng vấn, quan sát tại chỗ, điều tra bảng hỏi.

Đầu ra: cơ cấu tổ chức, bảng chức năng–nhiệm vụ–quyền hạn, danh mục mẫu biểu, **8 quy tắc nghiệp vụ (QT01–QT08)**, đánh giá hiện trạng và **hồ sơ xác lập dự án** (phạm vi, mục tiêu, tính khả thi, yêu cầu chức năng/phi chức năng).

> Các quy tắc nghiệp vụ QT01–QT08 là "nguồn chân lý" cho toàn bộ logic về sau — ví dụ QT02 (mỗi thí sinh một hồ sơ/đợt theo CCCD) → ràng buộc `UNIQUE(MaTS, MaDot)`; QT08 (sửa hồ sơ đã khóa phải có người đề xuất khác người duyệt) → quy trình hai người.

## Bước 2 — Phân tích chức năng nghiệp vụ (Phần II)

1. **BFD (sơ đồ phân rã chức năng):** gạch chân động từ trong quy trình → 20 chức năng chi tiết → gom thành **5 nhóm chức năng mức 1**:
   1. Chuẩn bị tuyển sinh
   2. Tiếp nhận hồ sơ sơ tuyển
   3. Theo dõi và xét tuyển
   4. Tiếp nhận thí sinh nhập học
   5. Báo cáo, thống kê

2. **DFD 3 mức:** khung cảnh (1 tiến trình, 6 tác nhân ngoài) → mức đỉnh (5 tiến trình, 6 kho D1–D6) → mức dưới đỉnh. Kiểm tra tính đúng đắn (không nối kho–kho, cân bằng mức, mỗi kho có đọc/ghi).

3. **Chuyển hệ cũ → hệ mới** theo 4 bước: loại cái thừa (bỏ nhập lại bảng tính) → hiệu chỉnh → bổ sung cái thiếu (lịch sử xử lý, tra cứu trạng thái, xét bổ sung) → chỉnh BFD.

4. **Đặc tả tiến trình (P-Spec)** bằng đủ 4 phương tiện:
   - Phương trình toán học — *Tính điểm xét tuyển* (công thức quy đổi ưu tiên theo ngưỡng N = 22,5).
   - Bảng quyết định — *Kiểm tra hồ sơ* (3 điều kiện C1–C3 → 4 hành động A1–A4).
   - Sơ đồ khối — *Xác định điểm chuẩn, lập DS trúng tuyển*.
   - Ngôn ngữ tự nhiên cấu trúc hóa — *Đối chiếu hồ sơ*, *Tiếp nhận hồ sơ gốc*, *Xét tuyển bổ sung*.

> 👉 Các đặc tả này được cài trực tiếp trong `src/utils/admissionLogic.ts`, `dssEngine.ts`, `intakeValidation.ts`.

## Bước 3 — Phân tích dữ liệu nghiệp vụ (Phần III)

Trình tự chuẩn hóa mô hình dữ liệu:

```
ERD mở rộng  →  ERD kinh điển  →  ERD hạn chế  →  Mô hình quan hệ (21 bảng, đạt BCNF)
```

- **B1:** xác định kiểu thực thể (THÍ SINH, HỒ SƠ, NGÀNH, ĐỢT, VÙNG/TỈNH, ĐƠN VỊ SƠ TUYỂN, ƯU TIÊN, NHẬP HỌC…), thuộc tính (có đa trị, phức hợp) và liên kết (kể cả liên kết 3 ngôi: giao chỉ tiêu, điểm chuẩn, nguyện vọng).
- **B2 chuẩn hóa:** QT1–QT3 tách đa trị/phức hợp (→ MÔN THI, ĐIỂM THI, LOẠI GIẤY TỜ, THEO DÕI HỒ SƠ); QT4–QT8 đưa về liên kết 1–n, khóa chính/khóa ngoài (liên kết n–n và 3 ngôi thành bảng nối).
- **B3 đặc tả dữ liệu:** kiểu dữ liệu, miền giá trị, ràng buộc cho từng bảng; **từ điển dữ liệu**; ma trận *kho ↔ bảng* và *chức năng ↔ thực thể (CRUD)*.

Mô hình quan hệ gồm các bảng chính: `NGANH, MONTHI, TOHOP, TOHOP_MON, VUNG, TINH, DONVI_ST, DOITUONG_UT, KHUVUC_UT, DOTTS, CHITIEU, DIEMCHUAN, THISINH, DIEMTHI, HOSO, LOAIGIAYTO, HOSO_GIAYTO, THEODOI_HS, NGUYENVONG, NHAPHOC`.

> 👉 Lược đồ này được khai báo nguyên văn trong `src/types/schema.ts` (TypeScript interfaces) và khởi tạo dữ liệu mẫu ở `src/data/seedData.ts`.

## Bước 4 — Thiết kế (Phần IV)

1. **Thiết kế tổng thể:** phân định ranh giới **thủ công ↔ máy tính** trên DFD; chọn **kiến trúc web 3 lớp** (trình bày – nghiệp vụ – dữ liệu) + cổng tra cứu đặt ở DMZ chỉ đọc.
2. **Thiết kế kiểm soát** (4 tính chất: chính xác, an toàn, bảo mật, riêng tư):
   - Kiểm tra nhập/xuất ở 3 nơi; kiểm tra trực tiếp (từng giá trị) trước, gián tiếp (đối chiếu tổng, mã băm) sau.
   - **Ma trận quyền CERD + Run** theo 5 nhóm người dùng; không nhóm nào có quyền xóa vật lý dữ liệu nghiệp vụ.
   - **Nhật ký chuỗi băm SHA-256** (mỗi dòng băm nội dung nối với băm dòng trước → sửa/xóa là đứt chuỗi).
   - **Quy trình hai người** cho thao tác nhạy cảm; khóa dữ liệu theo mốc; cảnh báo bất thường.
3. **Thiết kế CSDL:** logic (bổ sung bảng bảo mật `NGUOIDUNG, NHOMND, CHUCNANG, PHANQUYEN, NHATKY, YEUCAU_THAYDOI`; trường `NguoiTao/NgayTao/NguoiSua/NgaySua/MaKiemTra`) → vật lý (SQL Server / PostgreSQL, mã hóa cột nhạy cảm, tách `THISINH_CB`/`THISINH_BM`, phân vùng theo năm, chỉ mục).
4. **Thiết kế cấu trúc chương trình:** lược đồ cấu trúc mô-đun; 3 kiểu (tập trung hướng tương tác / hướng giao dịch); mô-đun dùng chung (kiểm tra dữ liệu, ghi CSDL + nhật ký, in).

## Bước 5 — Thiết kế bổ sung đặc thù Quân đội (Phần V)

- Đánh giá hạ tầng viễn thông/CNTT; **module hỗ trợ ra quyết định (DSS)**: mô phỏng "nếu–thì", dự báo tỷ lệ nhập học, bảng điều khiển tiến độ, cảnh báo.
- **An toàn thông tin nhiều lớp:** chính sách an ninh, quản lý cấu hình, tường lửa phân vùng, chống kỹ nghệ xã hội, **mã hóa đường truyền (TLS 1.3 hai chiều + AES-256-GCM)**, an ninh sinh trắc học.
- **Tự động hóa chỉ huy điều hành (C4I)** quy mô học viện; chịu lỗi – chịu tải; phát hiện bất thường & làm sạch dữ liệu; **bảo vệ quyền riêng tư kể cả khi bị hack CSDL** (mã hóa cột, HMAC cho CCCD, tách bảng, tối thiểu hóa dữ liệu).

## Bước 6 — Thiết kế chương trình (Phần VI)

- **Hệ thống đơn chọn:** thực đơn ≤ 9 mục, phân cấp ≤ 2 mức, chỉ hiện mục người dùng có quyền Run.
- **Thiết kế 5 màn hình chính:** đăng nhập, tiếp nhận hồ sơ, theo dõi hồ sơ, mô phỏng điểm chuẩn, tiếp nhận nhập học.
- **Thiết kế tài liệu in:** biên nhận, phiếu yêu cầu bổ sung, DS trúng tuyển, giấy báo nhập học (3 phần đầu–thân–cuối), phiếu tiếp nhận, báo cáo.
- **Đặc tả mô-đun & cài đặt minh họa:** thủ tục `sp_ChuyenTrangThai` (bảo đảm `HOSO.TrangThai` và `THEODOI_HS` nhất quán trong một giao dịch) và hàm `CatTheoChiTieu` (cắt danh sách trúng tuyển theo chỉ tiêu + tiêu chí phụ).

---

# PHẦN B — CÀI ĐẶT, CHẠY & SỬ DỤNG DEMO

Giao diện React gọi máy chủ API Express (`server/`), dữ liệu nằm trong **SQL Server** (`database/`).

## B.1 Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Ngôn ngữ | TypeScript |
| Thư viện UI | React 19 |
| Build tool / dev server | Vite 8 |
| CSS | Tailwind CSS 4 |
| Icon / hiệu ứng | lucide-react, motion |
| Mã hóa / băm | Web Crypto API (SHA-256) — `src/utils/crypto.ts` |

> Thiết kế gốc (Phần IV) đề xuất **ASP.NET Core (C#) + SQL Server**. Bản này dùng Node.js (Express) thay cho ASP.NET Core.

## B.2 Yêu cầu

- Node.js ≥ 20 và npm.
- SQL Server 2019+ (hoặc LocalDB) và ODBC Driver 17 for SQL Server.

## B.3 Cài đặt & chạy

```bash
# tại thư mục Tuy-n-sinh
npm install --legacy-peer-deps   # cài phụ thuộc
# tạo CSDL: chạy database/01..09 (xem database/README.md)
npm run api        # cửa sổ 1: máy chủ API tại http://127.0.0.1:3001
npm run dev        # cửa sổ 2: giao diện tại http://localhost:3000
```

Biến môi trường (đặt trong `.env`, xem `.env.example`). `DEMO_MODE` mặc định bật: cho đăng nhập nhanh
và mở khóa không cần xác thực; đặt `DEMO_MODE=0` khi dùng thật.

Các lệnh khác:

```bash
npm run build      # build bản production vào dist/
npm run preview    # xem thử bản build
npm run lint       # kiểm tra kiểu TypeScript (tsc --noEmit)
```

## B.4 Tài khoản demo

Mật khẩu mặc định cho **tất cả** tài khoản: `Mta@2026`

| Tên đăng nhập | Nhóm quyền (RBAC) | Vai trò |
|---|---|---|
| `lanhdao_hdts` | LANH_DAO | Lãnh đạo HĐTS — xem toàn bộ, phê duyệt điểm chuẩn, xem DSS |
| `thuky_tiepnhan` | THU_KY | Ban Thư ký / Tổ tiếp nhận — tiếp nhận & theo dõi hồ sơ |
| `xulydiem_01` | XU_LY_DIEM | Tổ xử lý điểm — chạy mô phỏng điểm chuẩn |
| `nhaphoc_thamtra` | TIEP_NHAN_NH | Ban Tiếp nhận/Khám/Thẩm tra — tiếp nhận nhập học, phúc tra |
| `quantri_ht` | QUAN_TRI | Quản trị — người dùng, phân quyền, nhật ký kiểm toán |

Màn hình đăng nhập còn cho bật xác thực **Token PKI** (nhập số serial chứng thư số) để mô phỏng xác thực đa yếu tố. Sai mật khẩu 5 lần sẽ bị khóa tạm 2 phút (mô phỏng cơ chế chống dò mật khẩu).

## B.5 Cấu trúc mã nguồn & ánh xạ sang thiết kế

```
src/
├── types/schema.ts            # Lược đồ quan hệ Phần III (interfaces 21 bảng + miền giá trị, nhãn)
├── data/seedData.ts           # Dữ liệu mẫu + tài khoản demo
├── hooks/useAdmissionStore.ts # "CSDL" trong bộ nhớ: CRUD, giao dịch, ghi nhật ký, chuyển trạng thái
├── utils/
│   ├── rbac.ts                # Ma trận quyền CERD/Run 5 nhóm (TK kiểm soát 4.2.4) + khóa đăng nhập
│   ├── crypto.ts              # Băm SHA-256, chuỗi băm nhật ký, mã hóa/HMAC CCCD (TK bảo mật)
│   ├── admissionLogic.ts      # Tính điểm XT, bảng quyết định kiểm tra hồ sơ, chuyển trạng thái (2.3)
│   ├── dssEngine.ts           # Mô phỏng điểm chuẩn, cắt theo chỉ tiêu, DSS (2.3c, 4.4.2, 5.2)
│   ├── intakeValidation.ts    # Đối chiếu hồ sơ gốc, phúc tra khi nhập học (2.3d – CN 4.2)
│   └── logic.test.ts          # Kiểm thử logic nghiệp vụ
├── components/
│   ├── LoginScreen.tsx        # Màn hình đăng nhập (6.2.1)
│   ├── AppShell.tsx           # Khung + hệ thống đơn chọn theo quyền (6.1)
│   └── modules/
│       ├── DanhMucModule.tsx      # Danh mục (nhóm chức năng 1)
│       ├── HoSoModule.tsx         # Tiếp nhận & theo dõi hồ sơ (nhóm 2) — 6.2.2, 6.2.3
│       ├── XetTuyenModule.tsx     # Xét tuyển & mô phỏng điểm chuẩn (nhóm 3) — 6.2.4
│       ├── NhapHocModule.tsx      # Tiếp nhận nhập học (nhóm 4) — 6.2.5
│       ├── BaoCaoDssModule.tsx    # Báo cáo & hỗ trợ ra quyết định (nhóm 5)
│       └── QuanTriModule.tsx      # Quản trị người dùng, phân quyền, nhật ký
```

## B.6 Kịch bản dùng thử (end-to-end một mùa tuyển sinh)

1. **`quantri_ht`** — kiểm tra người dùng/phân quyền; xem tính toàn vẹn nhật ký SHA-256.
2. **`thuky_tiepnhan`** — vào *Hồ sơ sơ tuyển*: tiếp nhận một lô hồ sơ, hệ thống chạy **bảng quyết định** kết luận Hợp lệ / Cần bổ sung / Trả lại / Từ chối trùng; mở *Theo dõi hồ sơ* xem dòng thời gian trạng thái.
3. **`xulydiem_01`** — vào *Xét tuyển*: chạy **mô phỏng phương án điểm chuẩn** theo ngành–vùng–giới tính, trình dự thảo (trạng thái `DU_KIEN`).
4. **`lanhdao_hdts`** — **phê duyệt** điểm chuẩn (`DA_DUYET`); xem báo cáo & DSS.
5. **`nhaphoc_thamtra`** — vào *Nhập học*: đối chiếu hồ sơ gốc, nhập kết quả thẩm tra/phúc tra → trạng thái `DA_NHAP_HOC` / `KHONG_NHAP_HOC`; chạy **xét tuyển bổ sung** cho chỉ tiêu còn trống.

Mỗi thao tác đều sinh một dòng trong `THEODOI_HS` và `NHATKY` — đúng nguyên tắc cốt lõi của hệ thống: **truy vết được mọi thay đổi**.

---

## Tài liệu liên quan

- Báo cáo phân tích – thiết kế đầy đủ: [`baocao/Nhom_20.docx`](baocao/Nhom_20.docx)
- Căn cứ nghiệp vụ: Thông tư 41/2025/TT-BQP; Hướng dẫn 859/HD-TSQS (10/02/2026); Thông tư 105/2023/TT-BQP; Luật Quốc phòng 22/2018/QH14.

## Nhóm thực hiện (Nhóm 20)

Nguyễn Ngọc Quốc Anh · Lại Đức Tùng · Trần Văn Tuấn Vũ
Giảng viên: GS. Nguyễn Văn Giang — Học viện Kỹ thuật Quân sự, 2026.
