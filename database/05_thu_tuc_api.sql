/* 05 - THỦ TỤC BỔ SUNG CHO MÁY CHỦ API (chạy lại nhiều lần được) */
USE TuyenSinhQS;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* Kiểm tra nhóm người dùng theo src/utils/rbac.ts. @Nhom: danh sách cách nhau bởi dấu phẩy */
CREATE OR ALTER PROCEDURE sp_KiemTraNhom @TenDangNhap VARCHAR(50), @Nhom VARCHAR(200), @MaND INT OUTPUT AS
BEGIN
    SET NOCOUNT ON;
    SET @MaND = NULL;
    SELECT @MaND = n.MaND FROM NGUOIDUNG n JOIN NHOMND g ON g.MaNhom = n.MaNhom
    WHERE n.TenDangNhap = @TenDangNhap AND n.TrangThai = 1
      AND g.MaNhomApp IN (SELECT value FROM STRING_SPLIT(@Nhom, ','));
    IF @MaND IS NULL THROW 50003, N'Người dùng không có quyền thực hiện chức năng này.', 1;
END
GO

CREATE OR ALTER PROCEDURE sp_DangXuat @TenDangNhap VARCHAR(50) AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaND INT = (SELECT MaND FROM NGUOIDUNG WHERE TenDangNhap = @TenDangNhap);
    IF @MaND IS NOT NULL EXEC sp_GhiNhatKy @MaND, 'LOGOUT', 'NGUOIDUNG', @TenDangNhap;
END
GO

/* Chỉ dùng khi bảo vệ đồ án (máy chủ API ở chế độ DEMO) */
CREATE OR ALTER PROCEDURE sp_MoKhoaDemo AS
    UPDATE NGUOIDUNG SET SoLanSai = 0, KhoaDen = NULL;
GO

CREATE OR ALTER PROCEDURE sp_ThemNganh @TenDangNhap VARCHAR(50), @MaNganh VARCHAR(10), @TenNganh NVARCHAR(150) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    IF EXISTS (SELECT 1 FROM NGANH WHERE MaNganh = @MaNganh) THROW 50050, N'Mã ngành đã tồn tại.', 1;
    BEGIN TRAN;
    INSERT NGANH (MaNganh, TenNganh) VALUES (@MaNganh, @TenNganh);
    EXEC sp_GhiNhatKy @MaND, 'INSERT', 'NGANH', @MaNganh, NULL, @TenNganh;
    COMMIT;
END
GO

CREATE OR ALTER PROCEDURE sp_ThemDotTS @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @Nam SMALLINT, @TrangThai VARCHAR(10) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    IF EXISTS (SELECT 1 FROM DOTTS WHERE MaDot = @MaDot) THROW 50051, N'Mã đợt đã tồn tại.', 1;
    BEGIN TRAN;
    INSERT DOTTS (MaDot, NamTS, NgayBatDau, NgayKetThuc, TrangThai)
    VALUES (@MaDot, @Nam, DATEFROMPARTS(@Nam, 3, 1), DATEFROMPARTS(@Nam, 9, 30), @TrangThai);
    EXEC sp_GhiNhatKy @MaND, 'INSERT', 'DOTTS', @MaDot, NULL, @TrangThai;
    COMMIT;
END
GO

CREATE OR ALTER PROCEDURE sp_CapNhatDotTS @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @TrangThai VARCHAR(10) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    BEGIN TRAN;
    UPDATE DOTTS SET TrangThai = @TrangThai WHERE MaDot = @MaDot;
    IF @@ROWCOUNT = 0 THROW 50052, N'Không tìm thấy đợt tuyển sinh.', 1;
    EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'DOTTS', @MaDot, NULL, @TrangThai;
    COMMIT;
END
GO

CREATE OR ALTER PROCEDURE sp_ThemDonVi @TenDangNhap VARCHAR(50), @MaDV VARCHAR(10), @TenDV NVARCHAR(150), @Tinh NVARCHAR(200) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    IF EXISTS (SELECT 1 FROM DONVI_ST WHERE MaDV = @MaDV) THROW 50053, N'Mã đơn vị đã tồn tại.', 1;
    BEGIN TRAN;
    INSERT DONVI_ST (MaDV, TenDV, LoaiDV, MaTinh, DiaChi)
    VALUES (@MaDV, @TenDV, IIF(@TenDV LIKE N'Ban TSQS%', 'TINH', 'DONVI'),
            IIF(@Tinh LIKE N'%Miền Nam%', '02', '01'), @Tinh);
    EXEC sp_GhiNhatKy @MaND, 'INSERT', 'DONVI_ST', @MaDV, NULL, @TenDV;
    COMMIT;
END
GO

/* Chỉ tiêu chung của học viện theo Vùng – Giới tính (không chia ngành) */
CREATE OR ALTER PROCEDURE sp_LuuChiTieu
    @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @MaVung CHAR(2), @GioiTinh CHAR(1), @SoLuong SMALLINT AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Khoa VARCHAR(50) = CONCAT_WS('-', @MaDot, @MaVung, @GioiTinh),
            @GT NVARCHAR(20) = CONVERT(NVARCHAR(20), @SoLuong), @HD VARCHAR(20) = 'UPDATE';
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI,THU_KY', @MaND OUTPUT;
    IF @SoLuong <= 0 THROW 50054, N'Chỉ tiêu phải lớn hơn 0.', 1;
    BEGIN TRAN;
    UPDATE CHITIEU SET SoLuong = @SoLuong
    WHERE MaDot=@MaDot AND MaVung=@MaVung AND GioiTinh=@GioiTinh;
    IF @@ROWCOUNT = 0
    BEGIN
        INSERT CHITIEU (MaDot, MaVung, GioiTinh, SoLuong, SoQD)
        VALUES (@MaDot, @MaVung, @GioiTinh, @SoLuong, 'CHUA-CAP-NHAT');
        SET @HD = 'INSERT';
    END
    EXEC sp_GhiNhatKy @MaND, @HD, 'CHITIEU', @Khoa, NULL, @GT;
    COMMIT;
END
GO

CREATE OR ALTER PROCEDURE sp_LuuKeHoach
    @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @MaDV VARCHAR(10), @SoHoSoDuKien SMALLINT, @HanGui DATE AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Khoa VARCHAR(50) = CONCAT_WS('-', @MaDot, @MaDV),
            @GT NVARCHAR(50) = CONCAT(@SoHoSoDuKien, N' / ', CONVERT(CHAR(10), @HanGui, 23));
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI,THU_KY', @MaND OUTPUT;
    BEGIN TRAN;
    UPDATE KEHOACH_TIEPNHAN SET SoHoSoDuKien=@SoHoSoDuKien, HanGui=@HanGui WHERE MaDot=@MaDot AND MaDV=@MaDV;
    IF @@ROWCOUNT = 0
        INSERT KEHOACH_TIEPNHAN (MaDot, MaDV, SoHoSoDuKien, HanGui) VALUES (@MaDot, @MaDV, @SoHoSoDuKien, @HanGui);
    EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'KEHOACH_TIEPNHAN', @Khoa, NULL, @GT;
    COMMIT;
END
GO

CREATE OR ALTER PROCEDURE sp_ThemNguoiDung
    @TenDangNhap VARCHAR(50), @TenMoi VARCHAR(50), @HoTen NVARCHAR(100), @MaNhomApp VARCHAR(20),
    @MaChungThu VARCHAR(100), @MatKhau NVARCHAR(128) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Nhom SMALLINT, @Muoi VARBINARY(16) = CRYPT_GEN_RANDOM(16);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    SELECT @Nhom = MaNhom FROM NHOMND WHERE MaNhomApp = @MaNhomApp;
    IF @Nhom IS NULL THROW 50055, N'Nhóm quyền không hợp lệ.', 1;
    IF EXISTS (SELECT 1 FROM NGUOIDUNG WHERE TenDangNhap = @TenMoi) THROW 50056, N'Tên đăng nhập đã tồn tại.', 1;
    BEGIN TRAN;
    INSERT NGUOIDUNG (TenDangNhap, MatKhauHash, HoTen, MaNhom, MaChungThu)
    VALUES (@TenMoi, dbo.fn_BamMatKhau(@MatKhau, @Muoi), @HoTen, @Nhom, @MaChungThu);
    EXEC sp_GhiNhatKy @MaND, 'INSERT', 'NGUOIDUNG', @TenMoi, NULL, @MaNhomApp;
    COMMIT;
END
GO

CREATE OR ALTER PROCEDURE sp_CapNhatNguoiDung
    @TenDangNhap VARCHAR(50), @MaNDSua INT, @MaNhomApp VARCHAR(20) = NULL, @HoatDong BIT = NULL AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Khoa VARCHAR(50) = CAST(@MaNDSua AS VARCHAR(20)),
            @GT NVARCHAR(100) = CONCAT(N'Nhóm=', @MaNhomApp, N'; HoatDong=', @HoatDong);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    IF @MaND = @MaNDSua THROW 50057, N'Không được tự thay đổi quyền hoặc khóa chính mình.', 1;
    BEGIN TRAN;
    UPDATE NGUOIDUNG SET
        MaNhom = ISNULL((SELECT MaNhom FROM NHOMND WHERE MaNhomApp = @MaNhomApp), MaNhom),
        TrangThai = ISNULL(@HoatDong, TrangThai)
    WHERE MaND = @MaNDSua;
    IF @@ROWCOUNT = 0 THROW 50058, N'Không tìm thấy người dùng.', 1;
    EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'NGUOIDUNG', @Khoa, NULL, @GT;
    COMMIT;
END
GO

/* Chuyển trạng thái từ màn hình theo dõi: nhận bổ sung thì đánh dấu đủ giấy tờ */
CREATE OR ALTER PROCEDURE sp_API_ChuyenTrangThai
    @MaHS VARCHAR(12), @TrangThaiMoi VARCHAR(20), @TenDangNhap VARCHAR(50), @GhiChu NVARCHAR(300) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRAN;
    EXEC sp_ChuyenTrangThai @MaHS, @TrangThaiMoi, @TenDangNhap, @GhiChu;
    IF @TrangThaiMoi = 'HOP_LE'
        UPDATE HOSO_GIAYTO SET SoBan = 1, TinhTrang = N'Đủ' WHERE MaHS = @MaHS AND SoBan = 0;
    COMMIT;
END
GO

GRANT EXECUTE ON sp_DangXuat TO r_UngDung;
GRANT EXECUTE ON sp_MoKhoaDemo TO r_UngDung;
GRANT EXECUTE ON sp_ThemNganh TO r_UngDung;
GRANT EXECUTE ON sp_ThemDotTS TO r_UngDung;
GRANT EXECUTE ON sp_CapNhatDotTS TO r_UngDung;
GRANT EXECUTE ON sp_ThemDonVi TO r_UngDung;
GRANT EXECUTE ON sp_LuuChiTieu TO r_UngDung;
GRANT EXECUTE ON sp_LuuKeHoach TO r_UngDung;
GRANT EXECUTE ON sp_ThemNguoiDung TO r_UngDung;
GRANT EXECUTE ON sp_CapNhatNguoiDung TO r_UngDung;
GRANT EXECUTE ON sp_API_ChuyenTrangThai TO r_UngDung;
GO
PRINT N'Đã tạo thủ tục cho API.';
GO
