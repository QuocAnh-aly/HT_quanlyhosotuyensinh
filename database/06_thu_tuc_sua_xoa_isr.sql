/* 06 - SỬA / XÓA, YÊU CẦU THAY ĐỔI, ĐIỂM THI, ISR (chạy lại nhiều lần được)
   Danh mục chỉ xóa được khi chưa được dùng; dữ liệu nghiệp vụ hủy bằng trạng thái. */
USE TuyenSinhQS;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
CREATE OR ALTER PROCEDURE sp_SuaNganh @TenDangNhap VARCHAR(50), @MaNganh VARCHAR(10), @TenNganh NVARCHAR(150) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF NULLIF(LTRIM(@TenNganh), N'') IS NULL THROW 50060, N'Thiếu tên ngành.', 1;
    BEGIN TRAN; UPDATE NGANH SET TenNganh=@TenNganh WHERE MaNganh=@MaNganh;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'NGANH', @MaNganh, NULL, @TenNganh; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_XoaNganh @TenDangNhap VARCHAR(50), @MaNganh VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM HOSO WHERE MaNganh=@MaNganh)
        THROW 50061, N'Ngành đã có học viên được phân vào, không được xóa.', 1;
    BEGIN TRAN; DELETE NGANH WHERE MaNganh=@MaNganh;
    EXEC sp_GhiNhatKy @u, 'DELETE', 'NGANH', @MaNganh; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_XoaDotTS @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM CHITIEU WHERE MaDot=@MaDot) OR EXISTS (SELECT 1 FROM HOSO WHERE MaDot=@MaDot)
       OR EXISTS (SELECT 1 FROM KEHOACH_TIEPNHAN WHERE MaDot=@MaDot) OR EXISTS (SELECT 1 FROM KEHOACH_MOC WHERE MaDot=@MaDot)
       OR EXISTS (SELECT 1 FROM BANTIN_TB WHERE MaDot=@MaDot)
        THROW 50062, N'Đợt đã có dữ liệu, không được xóa.', 1;
    BEGIN TRAN; DELETE DOTTS WHERE MaDot=@MaDot; EXEC sp_GhiNhatKy @u, 'DELETE', 'DOTTS', @MaDot; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_SuaDonVi @TenDangNhap VARCHAR(50), @MaDV VARCHAR(10), @TenDV NVARCHAR(150), @DiaChi NVARCHAR(200), @DienThoai VARCHAR(15) = NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF NULLIF(LTRIM(@TenDV), N'') IS NULL THROW 50063, N'Thiếu tên đơn vị.', 1;
    BEGIN TRAN; UPDATE DONVI_ST SET TenDV=@TenDV, DiaChi=@DiaChi, DienThoai=@DienThoai WHERE MaDV=@MaDV;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'DONVI_ST', @MaDV, NULL, @TenDV; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_XoaDonVi @TenDangNhap VARCHAR(50), @MaDV VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM HOSO WHERE MaDV=@MaDV) OR EXISTS (SELECT 1 FROM KEHOACH_TIEPNHAN WHERE MaDV=@MaDV)
       OR EXISTS (SELECT 1 FROM TINBAO WHERE MaDV=@MaDV) OR EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN WHERE MaDV=@MaDV)
        THROW 50064, N'Đơn vị đã có dữ liệu, không được xóa.', 1;
    BEGIN TRAN; DELETE DONVI_ST WHERE MaDV=@MaDV; EXEC sp_GhiNhatKy @u, 'DELETE', 'DONVI_ST', @MaDV; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_XoaChiTieu @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @MaVung CHAR(2), @GioiTinh CHAR(1) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @k VARCHAR(50)=CONCAT_WS('-',@MaDot,@MaVung,@GioiTinh);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI,THU_KY', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM DIEMCHUAN WHERE MaDot=@MaDot AND MaVung=@MaVung AND GioiTinh=@GioiTinh)
        THROW 50065, N'Nhóm chỉ tiêu đã có điểm chuẩn, không được xóa.', 1;
    BEGIN TRAN; DELETE CHITIEU WHERE MaDot=@MaDot AND MaVung=@MaVung AND GioiTinh=@GioiTinh;
    EXEC sp_GhiNhatKy @u, 'DELETE', 'CHITIEU', @k; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_XoaKeHoach @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @MaDV VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @k VARCHAR(50)=CONCAT_WS('-',@MaDot,@MaDV);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI,THU_KY', @u OUTPUT;
    BEGIN TRAN; DELETE KEHOACH_TIEPNHAN WHERE MaDot=@MaDot AND MaDV=@MaDV;
    EXEC sp_GhiNhatKy @u, 'DELETE', 'KEHOACH_TIEPNHAN', @k; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_SuaNguoiDung @TenDangNhap VARCHAR(50), @MaND VARCHAR(10), @HoTen NVARCHAR(100), @MaChungThu VARCHAR(100) = NULL, @MatKhauMoi NVARCHAR(128) = NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @id INT=TRY_CAST(REPLACE(@MaND,'ND','') AS INT), @m VARBINARY(16)=CRYPT_GEN_RANDOM(16);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF NULLIF(LTRIM(@HoTen), N'') IS NULL THROW 50066, N'Thiếu họ tên.', 1;
    IF @MatKhauMoi IS NOT NULL AND LEN(@MatKhauMoi) < 8 THROW 50067, N'Mật khẩu mới phải từ 8 ký tự.', 1;
    BEGIN TRAN;
    UPDATE NGUOIDUNG SET HoTen=@HoTen, MaChungThu=@MaChungThu,
        MatKhauHash = IIF(@MatKhauMoi IS NULL, MatKhauHash, dbo.fn_BamMatKhau(@MatKhauMoi, @m))
    WHERE MaND=@id;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'NGUOIDUNG', @MaND, NULL, @HoTen; COMMIT;
END
GO
/* Sửa hồ sơ khi chưa khóa (chưa đưa vào xét tuyển) */
CREATE OR ALTER PROCEDURE sp_SuaHoSo @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @HoTen NVARCHAR(100), @NgaySinh DATE,
    @SoCongVan VARCHAR(30), @DiemXetTuyen DECIMAL(5,2) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @tt VARCHAR(20), @ts BIGINT, @cu NVARCHAR(300), @moi NVARCHAR(300);
    EXEC sp_KiemTraNhom @TenDangNhap, 'THU_KY', @u OUTPUT;
    BEGIN TRAN;
    SELECT @tt=h.TrangThai, @ts=h.MaTS, @cu=CONCAT_WS(N'; ', t.HoTen, CONVERT(CHAR(10),t.NgaySinh,23), h.SoCongVan, v.DiemXetTuyen)
    FROM HOSO h WITH (UPDLOCK) JOIN THISINH_CB t ON t.MaTS=h.MaTS LEFT JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1 WHERE h.MaHS=@MaHS;
    IF @tt IS NULL OR @tt NOT IN ('DA_NHAN','HOP_LE','CHO_BO_SUNG')
        THROW 50068, N'Hồ sơ đã khóa. Hãy lập yêu cầu thay đổi (mục 3.5).', 1;
    IF LEN(LTRIM(@HoTen)) < 3 OR @DiemXetTuyen NOT BETWEEN 0 AND 30 THROW 50069, N'Họ tên hoặc điểm không hợp lệ.', 1;
    SET @moi=CONCAT_WS(N'; ', @HoTen, CONVERT(CHAR(10),@NgaySinh,23), @SoCongVan, @DiemXetTuyen);
    UPDATE THISINH_CB SET HoTen=@HoTen, NgaySinh=@NgaySinh WHERE MaTS=@ts;
    UPDATE HOSO SET SoCongVan=@SoCongVan, NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@MaHS;
    UPDATE HOSO SET MaKiemTra=dbo.fn_MaKiemTraHoSo(@MaHS) WHERE MaHS=@MaHS;
    UPDATE NGUYENVONG SET DiemXetTuyen=@DiemXetTuyen, NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@MaHS AND ThuTu=1;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'HOSO', @MaHS, @cu, @moi; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_HuyHoSo @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @LyDo NVARCHAR(300) AS
BEGIN SET NOCOUNT ON;
    IF NULLIF(LTRIM(@LyDo), N'') IS NULL THROW 50070, N'Phải ghi lý do hủy.', 1;
    EXEC sp_ChuyenTrangThai @MaHS, 'TRA_LAI', @TenDangNhap, @LyDo;
END
GO
CREATE OR ALTER PROCEDURE sp_LuuDiemThi @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @MaMon VARCHAR(5), @NamThi SMALLINT, @Diem DECIMAL(4,2) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @ts BIGINT, @g NVARCHAR(50)=CONCAT(@MaMon,N' ',@NamThi,N' = ',@Diem);
    EXEC sp_KiemTraNhom @TenDangNhap, 'XU_LY_DIEM', @u OUTPUT;
    SELECT @ts=MaTS FROM HOSO WHERE MaHS=@MaHS;
    IF @ts IS NULL THROW 50071, N'Không tìm thấy hồ sơ.', 1;
    IF @Diem NOT BETWEEN 0 AND 10 THROW 50072, N'Điểm môn phải từ 0 đến 10.', 1;
    BEGIN TRAN;
    UPDATE DIEMTHI SET Diem=@Diem WHERE MaTS=@ts AND MaMon=@MaMon AND NamThi=@NamThi;
    IF @@ROWCOUNT=0 INSERT DIEMTHI VALUES (@ts,@MaMon,@NamThi,@Diem);
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'DIEMTHI', @MaHS, NULL, @g; COMMIT;
END
GO
/* Quy trình hai người (KS02) */
CREATE OR ALTER PROCEDURE sp_DeXuatThayDoi @TenDangNhap VARCHAR(50), @TenBang VARCHAR(50), @MaBanGhi VARCHAR(50),
    @GiaTriCu NVARCHAR(4000) = NULL, @GiaTriMoi NVARCHAR(4000), @LyDo NVARCHAR(500), @CanCu VARCHAR(50) = NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'THU_KY,XU_LY_DIEM,LANH_DAO', @u OUTPUT;
    BEGIN TRAN;
    INSERT YEUCAU_THAYDOI (TenBang,MaBanGhi,GiaTriCu,GiaTriMoi,LyDo,CanCu,NguoiDeXuat)
    VALUES (@TenBang,@MaBanGhi,ISNULL(@GiaTriCu,N''),@GiaTriMoi,@LyDo,@CanCu,@u);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'YEUCAU_THAYDOI', @MaBanGhi; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_DuyetThayDoi @TenDangNhap VARCHAR(50), @MaYC VARCHAR(20), @TrangThai VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM YEUCAU_THAYDOI WHERE MaYC=@MaYC AND NguoiDeXuat=@u)
        THROW 50074, N'Người đề xuất không được tự duyệt.', 1;
    BEGIN TRAN;
    UPDATE YEUCAU_THAYDOI SET TrangThai=@TrangThai, NguoiDuyet=@u, NgayDuyet=SYSDATETIME() WHERE MaYC=@MaYC AND TrangThai='CHO_DUYET';
    IF @@ROWCOUNT=0 THROW 50075, N'Yêu cầu đã được xử lý.', 1;
    EXEC sp_GhiNhatKy @u, 'APPROVE', 'YEUCAU_THAYDOI', @MaYC, NULL, @TrangThai; COMMIT;
END
GO
/* ===== ISR (mục 5.10) ===== */
CREATE OR ALTER PROCEDURE sp_ThemTinBao @TenDangNhap VARCHAR(50), @MaNguon SMALLINT, @NoiDung NVARCHAR(1500), @MaHS VARCHAR(12)=NULL, @MucDo TINYINT
WITH EXECUTE AS OWNER AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @k VARCHAR(50);
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    BEGIN TRAN;
    OPEN SYMMETRIC KEY Key_TSQS DECRYPTION BY CERTIFICATE Cert_TSQS;
    INSERT TINBAO (MaNguon,NoiDung_MaHoa,MaHS,MucDo,NguoiTiepNhan) VALUES (@MaNguon, ENCRYPTBYKEY(KEY_GUID('Key_TSQS'),@NoiDung), @MaHS, @MucDo, @u);
    SET @k=CAST(SCOPE_IDENTITY() AS VARCHAR(20));
    CLOSE SYMMETRIC KEY Key_TSQS;
    EXEC sp_GhiNhatKy @u, 'INSERT', 'TINBAO', @k; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_DanhSachTinBao @TenDangNhap VARCHAR(50) WITH EXECUTE AS OWNER AS
BEGIN SET NOCOUNT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    EXEC sp_GhiNhatKy @u, 'VIEW', 'TINBAO';
    SELECT t.MaTin, n.TenNguon, CONVERT(CHAR(16),t.ThoiDiem,120) AS ThoiDiem,
        CONVERT(NVARCHAR(1500), DECRYPTBYKEYAUTOCERT(CERT_ID('Cert_TSQS'),NULL,t.NoiDung_MaHoa)) AS NoiDung,
        t.MaHS, t.MucDo, t.TrangThai
    FROM TINBAO t JOIN NGUONTIN n ON n.MaNguon=t.MaNguon ORDER BY t.MaTin DESC;
END
GO
CREATE OR ALTER PROCEDURE sp_CapNhatTinBao @TenDangNhap VARCHAR(50), @MaTin VARCHAR(20), @TrangThai VARCHAR(15) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    BEGIN TRAN; UPDATE TINBAO SET TrangThai=@TrangThai WHERE MaTin=@MaTin;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'TINBAO', @MaTin, NULL, @TrangThai; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_LuuQuyTac @TenDangNhap VARCHAR(50), @MaQT VARCHAR(10), @TenQT NVARCHAR(150), @LoaiDauHieu VARCHAR(10),
    @TrongSo DECIMAL(3,2), @NguongCanhBao DECIMAL(8,2)=NULL, @HieuLuc VARCHAR(1) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO', @u OUTPUT;
    IF @TrongSo NOT BETWEEN 0 AND 1 THROW 50081, N'Trọng số phải từ 0 đến 1.', 1;
    BEGIN TRAN;
    UPDATE QUYTAC_DAUHIEU SET TenQT=@TenQT, LoaiDauHieu=@LoaiDauHieu, TrongSo=@TrongSo, NguongCanhBao=@NguongCanhBao, HieuLuc=@HieuLuc, NguoiDuyet=@u WHERE MaQT=@MaQT;
    IF @@ROWCOUNT=0 INSERT QUYTAC_DAUHIEU VALUES (@MaQT,@TenQT,@LoaiDauHieu,@TrongSo,@NguongCanhBao,@HieuLuc,@u);
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'QUYTAC_DAUHIEU', @MaQT, NULL, @TenQT; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_ThemDauHieu @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @MaQT VARCHAR(10), @GiaTriDo DECIMAL(10,2)=NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    BEGIN TRAN; INSERT DAUHIEU_NGHIVAN (MaHS,MaQT,GiaTriDo) VALUES (@MaHS,@MaQT,@GiaTriDo);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'DAUHIEU_NGHIVAN', @MaHS, NULL, @MaQT; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_GiaoNhiemVu @TenDangNhap VARCHAR(50), @LoaiNV VARCHAR(10), @MaHS VARCHAR(12)=NULL, @MucTieuKyThuat NVARCHAR(200)=NULL,
    @MaDH BIGINT=NULL, @NoiDungYeuCau NVARCHAR(1000), @NguoiThucHien VARCHAR(50), @HanHoanThanh DATE AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @th INT, @k VARCHAR(50);
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO', @u OUTPUT;
    SELECT @th=MaND FROM NGUOIDUNG WHERE TenDangNhap=@NguoiThucHien AND TrangThai=1;
    IF @th IS NULL OR @th=@u THROW 50082, N'Người thực hiện không hợp lệ (phải khác người giao).', 1;
    IF @LoaiNV='HO_SO' AND @MaHS IS NULL THROW 50083, N'Trinh sát hồ sơ phải chọn hồ sơ.', 1;
    BEGIN TRAN;
    INSERT NHIEMVU_TS (LoaiNV,MaHS,MucTieuKyThuat,MaDH,NoiDungYeuCau,NguoiGiao,NguoiThucHien,HanHoanThanh)
    VALUES (@LoaiNV,@MaHS,@MucTieuKyThuat,@MaDH,@NoiDungYeuCau,@u,@th,@HanHoanThanh);
    SET @k=CAST(SCOPE_IDENTITY() AS VARCHAR(20));
    IF @MaHS IS NOT NULL UPDATE HOSO SET DangXacMinh=1 WHERE MaHS=@MaHS;
    IF @MaDH IS NOT NULL UPDATE DAUHIEU_NGHIVAN SET TrangThai='DA_GIAO_TRINH_SAT' WHERE MaDH=@MaDH;
    EXEC sp_GhiNhatKy @u, 'INSERT', 'NHIEMVU_TS', @k, NULL, @MaHS; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_GhiKetQuaTS @TenDangNhap VARCHAR(50), @MaNVTS VARCHAR(20), @PhuongPhap NVARCHAR(200), @KetLuan VARCHAR(10), @ChiTiet NVARCHAR(1500)=NULL
WITH EXECUTE AS OWNER AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @th INT, @hs VARCHAR(12), @dh BIGINT, @tt VARCHAR(15), @bam CHAR(64);
    SELECT @u=MaND FROM NGUOIDUNG WHERE TenDangNhap=@TenDangNhap AND TrangThai=1;
    BEGIN TRAN;
    SELECT @th=NguoiThucHien, @hs=MaHS, @dh=MaDH, @tt=TrangThai FROM NHIEMVU_TS WITH (UPDLOCK) WHERE MaNVTS=@MaNVTS;
    IF @th IS NULL OR @u IS NULL OR @th<>@u THROW 50085, N'Chỉ người được giao mới ghi được kết quả.', 1;
    IF @tt IN ('XONG','HUY') THROW 50086, N'Nhiệm vụ đã kết thúc.', 1;
    SET @bam=dbo.fn_BamKhoa(CONCAT(@MaNVTS,N'|',@PhuongPhap,N'|',@KetLuan,N'|',@ChiTiet));
    OPEN SYMMETRIC KEY Key_TSQS DECRYPTION BY CERTIFICATE Cert_TSQS;
    INSERT KETQUA_TS (MaNVTS,NgayThucHien,PhuongPhap,KetLuan,ChiTiet_MaHoa,MaBam)
    VALUES (@MaNVTS, CAST(SYSDATETIME() AS DATE), @PhuongPhap, @KetLuan, ENCRYPTBYKEY(KEY_GUID('Key_TSQS'),@ChiTiet), @bam);
    CLOSE SYMMETRIC KEY Key_TSQS;
    UPDATE NHIEMVU_TS SET TrangThai=IIF(@KetLuan='CHUA_RO','DANG_LAM','XONG') WHERE MaNVTS=@MaNVTS;
    IF @KetLuan<>'CHUA_RO' UPDATE DAUHIEU_NGHIVAN SET TrangThai=@KetLuan WHERE MaDH=@dh;
    /* Chỉ gỡ cờ khi loại trừ và không còn nhiệm vụ mở hay kết luận xác nhận */
    IF @KetLuan='LOAI_TRU' AND NOT EXISTS (SELECT 1 FROM NHIEMVU_TS n WHERE n.MaHS=@hs AND n.TrangThai IN ('GIAO','DANG_LAM'))
       AND NOT EXISTS (SELECT 1 FROM NHIEMVU_TS n JOIN KETQUA_TS r ON r.MaNVTS=n.MaNVTS WHERE n.MaHS=@hs AND r.KetLuan='XAC_NHAN')
        UPDATE HOSO SET DangXacMinh=0 WHERE MaHS=@hs;
    EXEC sp_GhiNhatKy @u, 'INSERT', 'KETQUA_TS', @MaNVTS, NULL, @KetLuan; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_LapBanTin @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @KyBaoCao NVARCHAR(20), @NoiDungTomTat NVARCHAR(4000), @DoMat VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    BEGIN TRAN; INSERT BANTIN_TB (MaDot,KyBaoCao,NgayLap,NoiDungTomTat,DoMat,NguoiLap) VALUES (@MaDot,@KyBaoCao,CAST(SYSDATETIME() AS DATE),@NoiDungTomTat,@DoMat,@u);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'BANTIN_TB', @MaDot, NULL, @KyBaoCao; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_DuyetBanTin @TenDangNhap VARCHAR(50), @MaBT VARCHAR(20) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM BANTIN_TB WHERE MaBT=@MaBT AND (NguoiLap=@u OR NguoiDuyet IS NOT NULL))
        THROW 50089, N'Bản tin đã duyệt hoặc do chính bạn lập.', 1;
    BEGIN TRAN; UPDATE BANTIN_TB SET NguoiDuyet=@u WHERE MaBT=@MaBT;
    EXEC sp_GhiNhatKy @u, 'APPROVE', 'BANTIN_TB', @MaBT; COMMIT;
END
GO
DECLARE @s NVARCHAR(MAX) = (SELECT STRING_AGG(CAST(N'GRANT EXECUTE ON ' + QUOTENAME(name) + N' TO r_UngDung;' AS NVARCHAR(MAX)), N'')
    FROM sys.procedures WHERE name IN ('sp_SuaNganh','sp_XoaNganh','sp_XoaDotTS','sp_SuaDonVi','sp_XoaDonVi','sp_XoaChiTieu','sp_XoaKeHoach',
    'sp_SuaNguoiDung','sp_SuaHoSo','sp_HuyHoSo','sp_LuuDiemThi','sp_DeXuatThayDoi','sp_DuyetThayDoi','sp_ThemTinBao','sp_DanhSachTinBao',
    'sp_CapNhatTinBao','sp_LuuQuyTac','sp_ThemDauHieu','sp_GiaoNhiemVu','sp_GhiKetQuaTS','sp_LapBanTin','sp_DuyetBanTin'));
EXEC (@s);
GO
PRINT N'Đã tạo thủ tục sửa/xóa và ISR.';
GO
