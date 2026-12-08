/* 07 - HOÀN THIỆN: tự áp dụng yêu cầu thay đổi, tính điểm xét tuyển, chấm điểm rủi ro,
   đổi mật khẩu, sao lưu (chạy lại nhiều lần được) */
USE TuyenSinhQS;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
/* Đọc giá trị hiện tại của bản ghi được yêu cầu sửa; NULL nếu mã không tồn tại.
   HOSO: MaHS | DOTTS: MaDot | DIEMTHI: MaHS|MaMon|NamThi | DIEMCHUAN: MaDot|MaVung|GioiTinh */
CREATE OR ALTER FUNCTION fn_GiaTriHienTai (@TenBang VARCHAR(50), @Khoa VARCHAR(50))
RETURNS NVARCHAR(100) AS
BEGIN
    DECLARE @a VARCHAR(50), @b VARCHAR(50), @c VARCHAR(50), @d VARCHAR(50), @v NVARCHAR(100), @j NVARCHAR(200);
    SET @j = N'["' + REPLACE(STRING_ESCAPE(@Khoa, 'json'), '|', '","') + N'"]';
    SELECT @a = JSON_VALUE(@j,'$[0]'), @b = JSON_VALUE(@j,'$[1]'), @c = JSON_VALUE(@j,'$[2]'), @d = JSON_VALUE(@j,'$[3]');
    IF @TenBang = 'HOSO'
        SELECT @v = CAST(DiemXetTuyen AS NVARCHAR(20)) FROM NGUYENVONG WHERE MaHS=@a AND ThuTu=1;
    IF @TenBang = 'DOTTS'
        SELECT @v = TrangThai FROM DOTTS WHERE MaDot=@a;
    IF @TenBang = 'DIEMTHI'
        SELECT @v = CAST(d.Diem AS NVARCHAR(20)) FROM DIEMTHI d JOIN HOSO h ON h.MaTS=d.MaTS
        WHERE h.MaHS=@a AND d.MaMon=@b AND d.NamThi=TRY_CAST(@c AS SMALLINT);
    IF @TenBang = 'DIEMCHUAN'
        SELECT @v = CAST(Diem AS NVARCHAR(20)) FROM DIEMCHUAN WHERE MaDot=@a AND MaVung=@b AND GioiTinh=@c;
    RETURN @v;
END
GO
CREATE OR ALTER PROCEDURE sp_DeXuatThayDoi @TenDangNhap VARCHAR(50), @TenBang VARCHAR(50), @MaBanGhi VARCHAR(50),
    @GiaTriMoi NVARCHAR(4000), @LyDo NVARCHAR(500), @CanCu VARCHAR(50) = NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @cu NVARCHAR(100), @so DECIMAL(5,2) = TRY_CAST(@GiaTriMoi AS DECIMAL(5,2));
    EXEC sp_KiemTraNhom @TenDangNhap, 'THU_KY,XU_LY_DIEM,LANH_DAO', @u OUTPUT;
    SET @cu = dbo.fn_GiaTriHienTai(@TenBang, @MaBanGhi);
    IF @cu IS NULL THROW 50090, N'Không tìm thấy bản ghi. Kiểm tra lại bảng và mã bản ghi.', 1;
    IF (@TenBang = 'DOTTS' AND @GiaTriMoi NOT IN ('MO','XET','KHOA'))
       OR (@TenBang = 'DIEMTHI' AND (@so IS NULL OR @so NOT BETWEEN 0 AND 10))
       OR (@TenBang IN ('HOSO','DIEMCHUAN') AND (@so IS NULL OR @so NOT BETWEEN 0 AND 30))
        THROW 50091, N'Giá trị mới không hợp lệ.', 1;
    BEGIN TRAN;
    INSERT YEUCAU_THAYDOI (TenBang,MaBanGhi,GiaTriCu,GiaTriMoi,LyDo,CanCu,NguoiDeXuat)
    VALUES (@TenBang,@MaBanGhi,@cu,@GiaTriMoi,@LyDo,@CanCu,@u);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'YEUCAU_THAYDOI', @MaBanGhi; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_DuyetThayDoi @TenDangNhap VARCHAR(50), @MaYC VARCHAR(20), @TrangThai VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @u INT, @bang VARCHAR(50), @khoa VARCHAR(50), @cu NVARCHAR(4000), @moi NVARCHAR(4000), @j NVARCHAR(200),
            @a VARCHAR(50), @b VARCHAR(50), @c VARCHAR(50), @d VARCHAR(50);
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM YEUCAU_THAYDOI WHERE MaYC=@MaYC AND NguoiDeXuat=@u)
        THROW 50074, N'Người đề xuất không được tự duyệt.', 1;
    BEGIN TRAN;
    SELECT @bang=TenBang, @khoa=MaBanGhi, @cu=GiaTriCu, @moi=GiaTriMoi
    FROM YEUCAU_THAYDOI WITH (UPDLOCK) WHERE MaYC=@MaYC AND TrangThai='CHO_DUYET';
    IF @bang IS NULL THROW 50075, N'Yêu cầu đã được xử lý.', 1;
    UPDATE YEUCAU_THAYDOI SET TrangThai=@TrangThai, NguoiDuyet=@u, NgayDuyet=SYSDATETIME() WHERE MaYC=@MaYC;
    IF @TrangThai = 'DA_DUYET'
    BEGIN
        IF ISNULL(dbo.fn_GiaTriHienTai(@bang,@khoa), N'') <> @cu
            THROW 50092, N'Dữ liệu đã thay đổi từ khi đề xuất. Hãy từ chối và lập yêu cầu mới.', 1;
        SET @j = N'["' + REPLACE(STRING_ESCAPE(@khoa, 'json'), '|', '","') + N'"]';
        SELECT @a = JSON_VALUE(@j,'$[0]'), @b = JSON_VALUE(@j,'$[1]'), @c = JSON_VALUE(@j,'$[2]'), @d = JSON_VALUE(@j,'$[3]');
        IF @bang = 'HOSO'
            UPDATE NGUYENVONG SET DiemXetTuyen=CAST(@moi AS DECIMAL(5,2)), NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@a AND ThuTu=1;
        IF @bang = 'DOTTS'
            UPDATE DOTTS SET TrangThai=@moi WHERE MaDot=@a;
        IF @bang = 'DIEMTHI'
            UPDATE d SET Diem=CAST(@moi AS DECIMAL(4,2)) FROM DIEMTHI d JOIN HOSO h ON h.MaTS=d.MaTS
            WHERE h.MaHS=@a AND d.MaMon=@b AND d.NamThi=CAST(@c AS SMALLINT);
        IF @bang = 'DIEMCHUAN'
            UPDATE DIEMCHUAN SET Diem=CAST(@moi AS DECIMAL(5,2)), NguoiSua=@u, NgaySua=SYSDATETIME()
            WHERE MaDot=@a AND MaVung=@b AND GioiTinh=@c;
        EXEC sp_GhiNhatKy @u, 'UPDATE', @bang, @khoa, @cu, @moi;
    END
    EXEC sp_GhiNhatKy @u, 'APPROVE', 'YEUCAU_THAYDOI', @MaYC, NULL, @TrangThai;
    COMMIT;
END
GO
/* Điểm xét tuyển = tổng điểm 3 môn của tổ hợp (chưa gồm điểm ưu tiên) */
CREATE OR ALTER PROCEDURE sp_TinhDiemXetTuyen @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @NamThi SMALLINT AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @u INT, @tt VARCHAR(20), @ts BIGINT, @th CHAR(3), @can INT, @co INT, @tong DECIMAL(5,2), @g NVARCHAR(50);
    EXEC sp_KiemTraNhom @TenDangNhap, 'XU_LY_DIEM', @u OUTPUT;
    BEGIN TRAN;
    SELECT @tt=TrangThai, @ts=MaTS, @th=MaToHop FROM HOSO WITH (UPDLOCK) WHERE MaHS=@MaHS;
    IF @tt IS NULL OR @tt NOT IN ('DA_NHAN','HOP_LE','CHO_BO_SUNG')
        THROW 50093, N'Hồ sơ đã khóa. Hãy lập yêu cầu thay đổi.', 1;
    SELECT @can=COUNT(*), @co=COUNT(d.Diem), @tong=SUM(d.Diem)
    FROM TOHOP_MON m LEFT JOIN DIEMTHI d ON d.MaMon=m.MaMon AND d.MaTS=@ts AND d.NamThi=@NamThi
    WHERE m.MaToHop=@th;
    IF @can = 0 OR @co < @can THROW 50094, N'Chưa nhập đủ điểm các môn của tổ hợp.', 1;
    UPDATE NGUYENVONG SET DiemXetTuyen=@tong, NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@MaHS AND ThuTu=1;
    SET @g = CAST(@tong AS NVARCHAR(20));
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'NGUYENVONG', @MaHS, NULL, @g; COMMIT;
END
GO
/* Mục 5.10: điểm rủi ro = 1 - tích (1 - trọng số) của các dấu hiệu chưa bị loại trừ */
CREATE OR ALTER TRIGGER trg_DAUHIEU_RuiRo ON DAUHIEU_NGHIVAN AFTER INSERT, UPDATE, DELETE AS
BEGIN SET NOCOUNT ON;
    UPDATE h SET DiemRuiRo = r.Diem
    FROM HOSO h
    JOIN (SELECT MaHS FROM inserted UNION SELECT MaHS FROM deleted) c ON c.MaHS = h.MaHS
    OUTER APPLY (
        SELECT CAST(1 - ISNULL(IIF(MIN(x.ConLai) <= 0, 0, EXP(SUM(LOG(NULLIF(x.ConLai, 0))))), 1) AS DECIMAL(5,2)) AS Diem
        FROM (SELECT DISTINCT q.MaQT, CAST(1 - q.TrongSo AS FLOAT) AS ConLai
              FROM DAUHIEU_NGHIVAN d JOIN QUYTAC_DAUHIEU q ON q.MaQT = d.MaQT
              WHERE d.MaHS = h.MaHS AND d.TrangThai <> 'LOAI_TRU') x
    ) r;
END
GO
CREATE OR ALTER PROCEDURE sp_ThongTinTaiKhoan @TenDangNhap VARCHAR(50) AS
BEGIN SET NOCOUNT ON;
    SELECT TenDangNhap, HoTen, MaChungThu, CONVERT(CHAR(10),HieuLucDen,23) AS HieuLucDen
    FROM NGUOIDUNG WHERE TenDangNhap=@TenDangNhap;
END
GO
CREATE OR ALTER PROCEDURE sp_DoiMatKhau @TenDangNhap VARCHAR(50), @MatKhauCu NVARCHAR(128), @MatKhauMoi NVARCHAR(128), @NhapLai NVARCHAR(128) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @h VARCHAR(255), @m VARBINARY(16)=CRYPT_GEN_RANDOM(16);
    SELECT @u=MaND, @h=MatKhauHash FROM NGUOIDUNG WHERE TenDangNhap=@TenDangNhap AND TrangThai=1;
    IF @u IS NULL OR @h <> dbo.fn_BamMatKhau(@MatKhauCu, CONVERT(VARBINARY(16), LEFT(@h,32), 2))
        THROW 50095, N'Mật khẩu hiện tại không đúng.', 1;
    IF LEN(@MatKhauMoi) < 8 OR @MatKhauMoi <> @NhapLai
        THROW 50096, N'Mật khẩu mới phải từ 8 ký tự và nhập lại phải khớp.', 1;
    BEGIN TRAN;
    UPDATE NGUOIDUNG SET MatKhauHash=dbo.fn_BamMatKhau(@MatKhauMoi,@m) WHERE MaND=@u;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'NGUOIDUNG', @TenDangNhap; COMMIT;
END
GO
/* Sao lưu toàn bộ vào thư mục sao lưu mặc định của SQL Server. BACKUP không chạy trong giao dịch. */
CREATE OR ALTER PROCEDURE sp_SaoLuu @TenDangNhap VARCHAR(50) AS
BEGIN SET NOCOUNT ON; DECLARE @u INT, @db SYSNAME=DB_NAME(), @tep NVARCHAR(260);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    SET @tep = CONCAT(@db, N'_', FORMAT(SYSDATETIME(),'yyyyMMdd_HHmmss'), N'.bak');
    BACKUP DATABASE @db TO DISK = @tep WITH CHECKSUM, INIT;
    BEGIN TRAN; EXEC sp_GhiNhatKy @u, 'INSERT', 'SAOLUU', @tep; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_DanhSachSaoLuu @TenDangNhap VARCHAR(50) AS
BEGIN SET NOCOUNT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    SELECT TOP 20 CONVERT(CHAR(19), b.backup_finish_date, 120) AS ThoiDiem, m.physical_device_name AS Tep,
           CAST(b.backup_size / 1048576.0 AS DECIMAL(10,1)) AS DungLuongMB
    FROM msdb.dbo.backupset b JOIN msdb.dbo.backupmediafamily m ON m.media_set_id=b.media_set_id
    WHERE b.database_name=DB_NAME() ORDER BY b.backup_finish_date DESC;
END
GO
/* Chấm lại điểm rủi ro cho dấu hiệu đã có */
UPDATE DAUHIEU_NGHIVAN SET TrangThai=TrangThai;
GRANT EXECUTE ON sp_DeXuatThayDoi TO r_UngDung;
GRANT EXECUTE ON sp_DuyetThayDoi TO r_UngDung;
GRANT EXECUTE ON sp_TinhDiemXetTuyen TO r_UngDung;
GRANT EXECUTE ON sp_ThongTinTaiKhoan TO r_UngDung;
GRANT EXECUTE ON sp_DoiMatKhau TO r_UngDung;
GO
PRINT N'Đã hoàn thiện chức năng bổ sung.';
GO
