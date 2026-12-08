/* 02 - HÀM, THỦ TỤC NGHIỆP VỤ VÀ VIEW CHO ỨNG DỤNG
   Mọi thủ tục ghi nhận @TenDangNhap: máy chủ ứng dụng phải truyền tên người đã xác thực,
   không lấy từ dữ liệu người dùng gửi lên. */
USE TuyenSinhQS;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

/* Mã băm có khóa: băm chữ ký số của chuỗi (khóa riêng nằm trong chứng thư) */
CREATE OR ALTER FUNCTION fn_BamKhoa (@s NVARCHAR(3900))
RETURNS CHAR(64) WITH EXECUTE AS OWNER AS
BEGIN
    RETURN LOWER(CONVERT(CHAR(64), HASHBYTES('SHA2_256', SIGNBYCERT(CERT_ID('Cert_TSQS'), @s)), 2));
END
GO

CREATE OR ALTER FUNCTION fn_BamMatKhau (@MatKhau NVARCHAR(128), @Muoi VARBINARY(16))
RETURNS VARCHAR(255) AS
BEGIN
    DECLARE @h VARBINARY(64) = HASHBYTES('SHA2_512', @Muoi + CAST(@MatKhau AS VARBINARY(256)));
    RETURN CONVERT(VARCHAR(32), @Muoi, 2) + '$' + CONVERT(VARCHAR(128), @h, 2);
END
GO

CREATE OR ALTER FUNCTION fn_MaKiemTraHoSo (@MaHS VARCHAR(12))
RETURNS CHAR(64) AS
BEGIN
    DECLARE @s NVARCHAR(3900);
    SELECT @s = CONCAT_WS(N'|', MaHS, MaTS, MaDot, MaDV, MaNganh, MaToHop, SoCongVan,
        CONVERT(CHAR(10), NgayNhan, 23), ISNULL(KQLyLich,''), ISNULL(PhanLoaiSK,0), ISNULL(KQSucKhoe,''), TrangThai)
    FROM dbo.HOSO WHERE MaHS = @MaHS;
    RETURN dbo.fn_BamKhoa(@s);
END
GO

CREATE OR ALTER FUNCTION fn_BamDongNhatKy
(   @Truoc CHAR(64), @MaND INT, @ThoiGian DATETIME2, @HanhDong VARCHAR(20), @TenBang VARCHAR(50),
    @MaBanGhi VARCHAR(50), @Cu NVARCHAR(4000), @Moi NVARCHAR(4000), @IP VARCHAR(45))
RETURNS CHAR(64) AS
BEGIN
    DECLARE @s NVARCHAR(MAX) = CONCAT(CAST(@Truoc AS NVARCHAR(MAX)), N'|', @MaND, N'|',
        CONVERT(VARCHAR(33), @ThoiGian, 126), N'|', @HanhDong, N'|', @TenBang, N'|', @MaBanGhi, N'|',
        @Cu, N'|', @Moi, N'|', @IP);
    RETURN LOWER(CONVERT(CHAR(64), HASHBYTES('SHA2_256', @s), 2));
END
GO

CREATE OR ALTER PROCEDURE sp_GhiNhatKy
    @MaND INT, @HanhDong VARCHAR(20), @TenBang VARCHAR(50) = NULL, @MaBanGhi VARCHAR(50) = NULL,
    @GiaTriCu NVARCHAR(4000) = NULL, @GiaTriMoi NVARCHAR(4000) = NULL,
    @DiaChiIP VARCHAR(45) = '127.0.0.1', @ThoiGian DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRAN;
    EXEC sp_getapplock @Resource = 'NHATKY', @LockMode = 'Exclusive';
    DECLARE @Truoc CHAR(64) = ISNULL((SELECT TOP 1 MaBam FROM NHATKY ORDER BY MaNK DESC), REPLICATE('0',64));
    SET @ThoiGian = ISNULL(@ThoiGian, SYSDATETIME());
    INSERT NHATKY (MaND, ThoiGian, HanhDong, TenBang, MaBanGhi, GiaTriCu, GiaTriMoi, DiaChiIP, MaBam)
    VALUES (@MaND, @ThoiGian, @HanhDong, @TenBang, @MaBanGhi, @GiaTriCu, @GiaTriMoi, @DiaChiIP,
        dbo.fn_BamDongNhatKy(@Truoc, @MaND, @ThoiGian, @HanhDong, @TenBang, @MaBanGhi, @GiaTriCu, @GiaTriMoi, @DiaChiIP));
    COMMIT;
END
GO

/* Trả về các dòng nhật ký bị đứt chuỗi. Không có dòng nào = toàn vẹn. */
CREATE OR ALTER PROCEDURE sp_KiemTraNhatKy AS
BEGIN
    SET NOCOUNT ON;
    WITH c AS (
        SELECT *, LAG(MaBam, 1, REPLICATE('0',64)) OVER (ORDER BY MaNK) AS Truoc FROM NHATKY)
    SELECT MaNK, ThoiGian, HanhDong, TenBang, MaBanGhi FROM c
    WHERE MaBam <> dbo.fn_BamDongNhatKy(Truoc, MaND, ThoiGian, HanhDong, TenBang, MaBanGhi, GiaTriCu, GiaTriMoi, DiaChiIP);
END
GO

/* Hồ sơ bị sửa trực tiếp trong CSDL (không qua thủ tục) */
CREATE OR ALTER PROCEDURE sp_KiemTraToanVenHoSo AS
    SELECT MaHS, TrangThai FROM HOSO WHERE MaKiemTra IS NULL OR MaKiemTra <> dbo.fn_MaKiemTraHoSo(MaHS);
GO

/* Kiểm tra quyền Run (KS09). Trả MaND. */
CREATE OR ALTER PROCEDURE sp_KiemTraQuyen @TenDangNhap VARCHAR(50), @MaCN VARCHAR(10), @MaND INT OUTPUT AS
BEGIN
    SET NOCOUNT ON;
    SET @MaND = NULL;
    SELECT @MaND = n.MaND FROM NGUOIDUNG n
    JOIN PHANQUYEN p ON p.MaNhom = n.MaNhom AND p.MaCN = @MaCN AND p.QuyenRun = 1
    WHERE n.TenDangNhap = @TenDangNhap AND n.TrangThai = 1
      AND CAST(SYSDATETIME() AS DATE) BETWEEN n.HieuLucTu AND n.HieuLucDen;
    IF @MaND IS NULL THROW 50003, N'Người dùng không có quyền thực hiện chức năng này.', 1;
END
GO

/* Đăng nhập: khóa 2 phút sau 5 lần sai (KS11). KetQua = OK | SAI | KHOA */
CREATE OR ALTER PROCEDURE sp_DangNhap
    @TenDangNhap VARCHAR(50), @MatKhau NVARCHAR(128), @DiaChiIP VARCHAR(45) = '127.0.0.1'
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaND INT, @Hash VARCHAR(255), @Khoa DATETIME2, @Sai TINYINT;
    SELECT @MaND = MaND, @Hash = MatKhauHash, @Khoa = KhoaDen, @Sai = SoLanSai
    FROM NGUOIDUNG WHERE TenDangNhap = @TenDangNhap AND TrangThai = 1
      AND CAST(SYSDATETIME() AS DATE) BETWEEN HieuLucTu AND HieuLucDen;

    IF @MaND IS NULL BEGIN SELECT 'SAI' AS KetQua; RETURN; END
    IF @Khoa > SYSDATETIME() BEGIN SELECT 'KHOA' AS KetQua; RETURN; END

    IF @Hash <> dbo.fn_BamMatKhau(@MatKhau, CONVERT(VARBINARY(16), LEFT(@Hash, 32), 2))
    BEGIN
        IF @Khoa IS NOT NULL SET @Sai = 0;  -- đã hết thời gian khóa
        SET @Sai += 1;
        UPDATE NGUOIDUNG SET SoLanSai = @Sai,
            KhoaDen = CASE WHEN @Sai >= 5 THEN DATEADD(SECOND, 120, SYSDATETIME()) END
        WHERE MaND = @MaND;
        EXEC sp_GhiNhatKy @MaND, 'LOGIN_FAIL', 'NGUOIDUNG', @TenDangNhap, @DiaChiIP = @DiaChiIP;
        SELECT CASE WHEN @Sai >= 5 THEN 'KHOA' ELSE 'SAI' END AS KetQua;
        RETURN;
    END

    UPDATE NGUOIDUNG SET SoLanSai = 0, KhoaDen = NULL WHERE MaND = @MaND;
    EXEC sp_GhiNhatKy @MaND, 'LOGIN', 'NGUOIDUNG', @TenDangNhap, @DiaChiIP = @DiaChiIP;
    SELECT 'OK' AS KetQua, n.MaND, n.TenDangNhap, n.HoTen, g.MaNhomApp AS MaNhom, n.MaChungThu
    FROM NGUOIDUNG n JOIN NHOMND g ON g.MaNhom = n.MaNhom WHERE n.MaND = @MaND;
END
GO

/* Mô-đun dùng chung: chuyển trạng thái hồ sơ (mục 6.4) */
CREATE OR ALTER PROCEDURE sp_ChuyenTrangThai
    @MaHS VARCHAR(12), @TrangThaiMoi VARCHAR(20), @NguoiThucHien VARCHAR(50), @GhiChu NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRAN;
    DECLARE @Cu VARCHAR(20), @XacMinh BIT, @CN VARCHAR(10), @MaND INT, @t DATETIME2(7), @Cuoi DATETIME2(7);
    SELECT @Cu = TrangThai, @XacMinh = DangXacMinh FROM HOSO WITH (UPDLOCK) WHERE MaHS = @MaHS;
    IF @Cu IS NULL THROW 50001, N'Không tìm thấy hồ sơ.', 1;
    SELECT @CN = ChucNang FROM CHUYEN_TRANGTHAI_HOPLE WHERE TuTrangThai = @Cu AND DenTrangThai = @TrangThaiMoi;
    IF @CN IS NULL THROW 50002, N'Chuyển trạng thái không hợp lệ.', 1;
    EXEC sp_KiemTraQuyen @NguoiThucHien, @CN, @MaND OUTPUT;
    IF @XacMinh = 1 AND @TrangThaiMoi IN ('TRUNG_TUYEN','DA_NHAP_HOC')
        THROW 50004, N'Hồ sơ đang xác minh, chưa được công bố hoặc xác nhận nhập học.', 1;

    UPDATE HOSO SET TrangThai = @TrangThaiMoi, NguoiSua = @MaND, NgaySua = SYSDATETIME() WHERE MaHS = @MaHS;
    UPDATE HOSO SET MaKiemTra = dbo.fn_MaKiemTraHoSo(@MaHS) WHERE MaHS = @MaHS;

    SET @t = SYSDATETIME();
    SELECT @Cuoi = MAX(ThoiDiem) FROM THEODOI_HS WHERE MaHS = @MaHS;
    IF @Cuoi >= @t SET @t = DATEADD(NANOSECOND, 100, @Cuoi);
    INSERT THEODOI_HS (MaHS, ThoiDiem, TrangThaiMoi, NguoiThucHien, GhiChu)
    VALUES (@MaHS, @t, @TrangThaiMoi, @NguoiThucHien, @GhiChu);

    IF @TrangThaiMoi = 'TRUNG_TUYEN' AND NOT EXISTS (SELECT 1 FROM NHAPHOC WHERE MaHS = @MaHS)
        INSERT NHAPHOC (MaHS, NguoiTao) VALUES (@MaHS, @MaND);

    EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'HOSO', @MaHS, @Cu, @TrangThaiMoi;
    COMMIT;
END
GO

/* Tiếp nhận hồ sơ (CN2.1) và tự phân loại (CN2.2).
   @GiayToCo: danh sách mã giấy tờ đã nộp, cách nhau bởi dấu phẩy. */
CREATE OR ALTER PROCEDURE sp_TiepNhanHoSo
    @TenDangNhap VARCHAR(50), @HoTen NVARCHAR(100), @NgaySinh DATE, @GioiTinh CHAR(1), @MaTinh CHAR(2),
    @SoCCCD VARCHAR(12), @DiaChi NVARCHAR(200), @MaDot VARCHAR(10), @MaDV VARCHAR(10), @SoCongVan VARCHAR(30),
    @MaToHop CHAR(3), @DiemXetTuyen DECIMAL(5,2),
    @SucKhoeDat BIT, @PhanLoaiSK TINYINT, @SucKhoeMoTa NVARCHAR(400),
    @LyLichDat BIT, @LyLichMoTa NVARCHAR(400),
    @GiayToCo VARCHAR(200), @MaKV VARCHAR(5) = 'KV3', @MaDT VARCHAR(5) = NULL, @LaQuanNhan BIT = 0,
    @GhiChu NVARCHAR(300) = NULL,
    @MaHS VARCHAR(12) = NULL OUTPUT
WITH EXECUTE AS OWNER
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @CN VARCHAR(10), @MaTS BIGINT, @Bam CHAR(64), @TT VARCHAR(20), @LyDo NVARCHAR(300), @Nam CHAR(4);
    EXEC sp_KiemTraQuyen @TenDangNhap, 'CN2.1', @MaND OUTPUT;

    IF LEN(@SoCCCD) <> 12 OR @SoCCCD LIKE '%[^0-9]%' THROW 50020, N'Số CCCD phải gồm đúng 12 chữ số.', 1;
    IF LEN(LTRIM(RTRIM(@HoTen))) < 3 THROW 50021, N'Họ tên không hợp lệ.', 1;
    IF LTRIM(RTRIM(@SoCongVan)) = '' THROW 50022, N'Thiếu số công văn.', 1;
    IF @DiemXetTuyen NOT BETWEEN 0 AND 30 THROW 50023, N'Điểm xét tuyển phải từ 0 đến 30.', 1;
    IF NOT EXISTS (SELECT 1 FROM DOTTS WHERE MaDot = @MaDot AND TrangThai <> 'KHOA')
        THROW 50024, N'Đợt tuyển sinh không tồn tại hoặc đã khóa.', 1;
    IF NOT EXISTS (SELECT 1 FROM TOHOP WHERE MaToHop = @MaToHop)
        THROW 50025, N'Tổ hợp xét tuyển không hợp lệ.', 1;

    BEGIN TRAN;
    EXEC sp_getapplock @Resource = 'TIEPNHAN', @LockMode = 'Exclusive';
    SET @Bam = dbo.fn_BamKhoa(@SoCCCD);
    SELECT @MaTS = MaTS FROM THISINH_BM WHERE SoCCCD_Bam = @Bam;
    IF EXISTS (SELECT 1 FROM HOSO WHERE MaTS = @MaTS AND MaDot = @MaDot)
        THROW 50026, N'Thí sinh đã có hồ sơ trong đợt này (trùng CCCD).', 1;

    IF @MaTS IS NULL
    BEGIN
        INSERT THISINH_CB (HoTen, NgaySinh, GioiTinh, MaTinh, MaDT, MaKV, LaQuanNhan)
        VALUES (@HoTen, @NgaySinh, @GioiTinh, @MaTinh, @MaDT, @MaKV, @LaQuanNhan);
        SET @MaTS = SCOPE_IDENTITY();
        OPEN SYMMETRIC KEY Key_TSQS DECRYPTION BY CERTIFICATE Cert_TSQS;
        INSERT THISINH_BM (MaTS, SoCCCD_MaHoa, SoCCCD_Bam, CCCD_Che, DiaChi_MaHoa, SucKhoe_MaHoa, LyLich_MaHoa)
        VALUES (@MaTS, ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @SoCCCD), @Bam,
            LEFT(@SoCCCD,3) + '******' + RIGHT(@SoCCCD,3),
            ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @DiaChi),
            ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @SucKhoeMoTa),
            ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @LyLichMoTa));
        CLOSE SYMMETRIC KEY Key_TSQS;
    END

    SET @Nam = (SELECT CAST(NamTS AS CHAR(4)) FROM DOTTS WHERE MaDot = @MaDot);
    SELECT @MaHS = 'HS' + @Nam + FORMAT(ISNULL(MAX(CAST(SUBSTRING(MaHS, 7, 6) AS INT)), 0) + 1, '000')
    FROM HOSO WHERE MaHS LIKE 'HS' + @Nam + '%';

    INSERT HOSO (MaHS, MaTS, MaDot, MaDV, MaToHop, SoCongVan, NgayNhan,
                 KQLyLich, PhanLoaiSK, KQSucKhoe, TrangThai, NguoiTao)
    VALUES (@MaHS, @MaTS, @MaDot, @MaDV, @MaToHop, @SoCongVan, CAST(SYSDATETIME() AS DATE),
        IIF(@LyLichDat = 1, 'DAT', 'KHONG_DAT'), @PhanLoaiSK, IIF(@SucKhoeDat = 1, 'DAT', 'KHONG_DAT'),
        'DA_NHAN', @MaND);
    INSERT NGUYENVONG (MaHS, ThuTu, MaToHop, DiemXetTuyen, NguoiTao)
    VALUES (@MaHS, 1, @MaToHop, @DiemXetTuyen, @MaND);
    INSERT HOSO_GIAYTO (MaHS, MaLoaiGT, SoBan, TinhTrang)
    SELECT @MaHS, l.MaLoaiGT, IIF(c.value IS NULL, 0, 1), IIF(c.value IS NULL, N'Thiếu', N'Đủ')
    FROM LOAIGIAYTO l
    LEFT JOIN STRING_SPLIT(@GiayToCo, ',') c ON LTRIM(RTRIM(c.value)) = l.MaLoaiGT;
    INSERT THEODOI_HS (MaHS, TrangThaiMoi, NguoiThucHien, GhiChu)
    VALUES (@MaHS, 'DA_NHAN', @TenDangNhap, N'Tiếp nhận theo công văn ' + @SoCongVan);
    EXEC sp_GhiNhatKy @MaND, 'INSERT', 'HOSO', @MaHS, NULL, N'DA_NHAN';

    SET @TT = CASE WHEN @SucKhoeDat = 0 OR @LyLichDat = 0 THEN 'TRA_LAI'
                   WHEN EXISTS (SELECT 1 FROM HOSO_GIAYTO g JOIN LOAIGIAYTO l ON l.MaLoaiGT = g.MaLoaiGT
                                WHERE g.MaHS = @MaHS AND l.BatBuoc = 1 AND g.SoBan = 0) THEN 'CHO_BO_SUNG'
                   ELSE 'HOP_LE' END;
    SET @LyDo = CASE @TT WHEN 'TRA_LAI' THEN N'Không đạt sức khỏe hoặc lý lịch'
                         WHEN 'CHO_BO_SUNG' THEN N'Thiếu giấy tờ bắt buộc'
                         ELSE N'Hồ sơ hợp lệ' END;
    IF NULLIF(@GhiChu, N'') IS NOT NULL SET @LyDo = LEFT(@LyDo + N'. ' + @GhiChu, 300);
    EXEC sp_ChuyenTrangThai @MaHS, @TT, @TenDangNhap, @LyDo;
    COMMIT;
    SELECT @MaHS AS MaHS, @TT AS TrangThai;
END
GO

/* Lưu một mức điểm chuẩn dự kiến (CN3.4): một điểm chuẩn chung của học viện cho mỗi Vùng – Giới tính.
   @TieuChiPhu: TOAN (điểm Toán, rồi tổng điểm thi) | TONG (tổng điểm thi, rồi Toán) | LAY_CA (lấy hết thí sinh bằng điểm) */
CREATE OR ALTER PROCEDURE sp_LuuDiemChuan
    @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @MaVung CHAR(2),
    @GioiTinh CHAR(1), @Diem DECIMAL(5,2), @TieuChiPhu VARCHAR(10) = 'TOAN'
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Khoa VARCHAR(50) = CONCAT_WS('-', @MaDot, @MaVung, @GioiTinh),
            @GT NVARCHAR(20) = CONVERT(NVARCHAR(20), @Diem);
    EXEC sp_KiemTraQuyen @TenDangNhap, 'CN3.4', @MaND OUTPUT;
    BEGIN TRAN;
    IF ISNULL(@TieuChiPhu, '') NOT IN ('TOAN','TONG','LAY_CA') SET @TieuChiPhu = 'TOAN';
    IF EXISTS (SELECT 1 FROM DIEMCHUAN WITH (UPDLOCK) WHERE MaDot=@MaDot
               AND MaVung=@MaVung AND GioiTinh=@GioiTinh AND TrangThai='DA_DUYET')
        THROW 50030, N'Điểm chuẩn đã duyệt. Phải lập yêu cầu thay đổi (YEUCAU_THAYDOI).', 1;
    UPDATE DIEMCHUAN SET Diem=@Diem, TieuChiPhu=@TieuChiPhu, NguoiSua=@MaND, NgaySua=SYSDATETIME()
    WHERE MaDot=@MaDot AND MaVung=@MaVung AND GioiTinh=@GioiTinh;
    IF @@ROWCOUNT = 0
        INSERT DIEMCHUAN (MaDot, MaVung, GioiTinh, Diem, TieuChiPhu, NguoiTao)
        VALUES (@MaDot, @MaVung, @GioiTinh, @Diem, @TieuChiPhu, @MaND);
    EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'DIEMCHUAN', @Khoa, NULL, @GT;
    COMMIT;
END
GO

/* Lãnh đạo duyệt điểm chuẩn và công bố (CN3.5). Dự bị: kém điểm chuẩn không quá 0,5. */
CREATE OR ALTER PROCEDURE sp_DuyetDiemChuan @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @SoQD VARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @MaHS VARCHAR(12), @Moi VARCHAR(20);
    EXEC sp_KiemTraQuyen @TenDangNhap, 'CN3.5', @MaND OUTPUT;
    BEGIN TRAN;
    UPDATE DIEMCHUAN SET TrangThai='DA_DUYET', SoQD=@SoQD, NguoiSua=@MaND, NgaySua=SYSDATETIME()
    WHERE MaDot=@MaDot AND TrangThai='DU_KIEN';
    IF @@ROWCOUNT = 0 THROW 50031, N'Không có điểm chuẩn dự kiến nào để duyệt.', 1;

    SELECT h.MaHS,
        CASE WHEN v.DiemXetTuyen >= d.Diem THEN 'TRUNG_TUYEN'
             WHEN v.DiemXetTuyen >= d.Diem - 0.5 THEN 'DU_BI'
             ELSE 'KHONG_TRUNG_TUYEN' END AS Moi
    INTO #kq
    FROM HOSO h
    JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1
    JOIN THISINH_CB t ON t.MaTS=h.MaTS
    JOIN TINH p ON p.MaTinh=t.MaTinh
    JOIN DIEMCHUAN d ON d.MaDot=h.MaDot AND d.MaVung=p.MaVung AND d.GioiTinh=t.GioiTinh
    WHERE h.MaDot=@MaDot AND h.TrangThai='DU_DK_XET' AND h.DangXacMinh=0;

    DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT MaHS, Moi FROM #kq;
    OPEN c; FETCH NEXT FROM c INTO @MaHS, @Moi;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC sp_ChuyenTrangThai @MaHS, @Moi, @TenDangNhap, N'Kết quả theo điểm chuẩn đã duyệt';
        UPDATE NGUYENVONG SET KetQua = IIF(@Moi='KHONG_TRUNG_TUYEN','KHONG',@Moi),
            NguoiSua=@MaND, NgaySua=SYSDATETIME() WHERE MaHS=@MaHS AND ThuTu=1;
        FETCH NEXT FROM c INTO @MaHS, @Moi;
    END
    CLOSE c; DEALLOCATE c;

    DELETE k FROM KQ_CONGBO k JOIN #kq x ON x.MaHS=k.MaHS;
    INSERT KQ_CONGBO (MaHS, HoTenChe, KetQua)
    SELECT x.MaHS, LEFT(t.HoTen, CHARINDEX(N' ', t.HoTen + N' ')) + N'***', x.Moi
    FROM #kq x JOIN HOSO h ON h.MaHS=x.MaHS JOIN THISINH_CB t ON t.MaTS=h.MaTS;

    EXEC sp_GhiNhatKy @MaND, 'APPROVE', 'DIEMCHUAN', @MaDot, N'DU_KIEN', N'DA_DUYET';
    COMMIT;
    SELECT Moi AS KetQua, COUNT(*) AS SoLuong FROM #kq GROUP BY Moi;
END
GO

/* Tiếp nhận nhập học (CN4.2, CN4.3). Kết quả: NULL | DAT | THIEU | KHONG_DAT */
CREATE OR ALTER PROCEDURE sp_CapNhatNhapHoc
    @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @KQDoiChieu VARCHAR(10) = NULL,
    @KQThamTra VARCHAR(10) = NULL, @KQPhucTra VARCHAR(10) = NULL, @KhongDen BIT = 0, @GhiChu NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @TT VARCHAR(20), @NH VARCHAR(20), @Dich VARCHAR(20), @LyDo NVARCHAR(300);
    EXEC sp_KiemTraQuyen @TenDangNhap, 'CN4.2', @MaND OUTPUT;
    BEGIN TRAN;
    SELECT @TT = TrangThai FROM HOSO WITH (UPDLOCK) WHERE MaHS=@MaHS;
    IF @TT IS NULL OR @TT NOT IN ('TRUNG_TUYEN','CHO_PHUC_TRA')
        THROW 50040, N'Hồ sơ không ở trạng thái chờ nhập học.', 1;

    IF @KhongDen = 1 OR 'KHONG_DAT' IN (@KQDoiChieu, @KQThamTra, @KQPhucTra)
        SELECT @NH='KhongDuDieuKien', @Dich='KHONG_NHAP_HOC',
               @LyDo=ISNULL(@GhiChu, IIF(@KhongDen=1, N'Quá hạn không đến nhập học', N'Không đạt kiểm tra'));
    ELSE IF @KQDoiChieu='DAT' AND @KQThamTra='DAT' AND @KQPhucTra='DAT'
        SELECT @NH='DuDieuKienNhapHoc', @Dich='DA_NHAP_HOC';
    ELSE IF @KQDoiChieu='DAT'
        SELECT @NH='DaDenLamThuTuc', @Dich='CHO_PHUC_TRA';
    ELSE
        SELECT @NH=IIF(@KQDoiChieu='THIEU','DaDenLamThuTuc','ChoDen'), @Dich=@TT;

    UPDATE NHAPHOC SET
        NgayDen = IIF(@KhongDen=1 OR @KQDoiChieu IS NULL, NgayDen, ISNULL(NgayDen, SYSDATETIME())),
        KQDoiChieu=@KQDoiChieu, KQThamTra=@KQThamTra, KQPhucTra=@KQPhucTra,
        TrangThai=@NH, LyDo=@LyDo, NguoiSua=@MaND, NgaySua=SYSDATETIME()
    WHERE MaHS=@MaHS;
    IF @@ROWCOUNT = 0
        INSERT NHAPHOC (MaHS, NgayDen, KQDoiChieu, KQThamTra, KQPhucTra, TrangThai, LyDo, NguoiTao)
        VALUES (@MaHS, IIF(@KQDoiChieu IS NULL, NULL, SYSDATETIME()), @KQDoiChieu, @KQThamTra, @KQPhucTra, @NH, @LyDo, @MaND);

    /* Đạt cả ba ngay từ TRUNG_TUYEN thì đi qua CHO_PHUC_TRA trước */
    IF @TT='TRUNG_TUYEN' AND @Dich='DA_NHAP_HOC'
    BEGIN
        EXEC sp_ChuyenTrangThai @MaHS, 'CHO_PHUC_TRA', @TenDangNhap, N'Đã đối chiếu hồ sơ gốc';
        SET @TT='CHO_PHUC_TRA';
    END
    IF @Dich <> @TT
        EXEC sp_ChuyenTrangThai @MaHS, @Dich, @TenDangNhap, @GhiChu;
    ELSE
        EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'NHAPHOC', @MaHS, NULL, @NH;
    COMMIT;
END
GO

/* Xem thông tin mật (giải mã) - mỗi lần xem đều ghi nhật ký */
CREATE OR ALTER PROCEDURE sp_XemThongTinMat @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12)
WITH EXECUTE AS OWNER
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaND INT = (SELECT n.MaND FROM NGUOIDUNG n JOIN NHOMND g ON g.MaNhom=n.MaNhom
        WHERE n.TenDangNhap=@TenDangNhap AND n.TrangThai=1
          AND g.MaNhomApp IN ('LANH_DAO','THU_KY','TIEP_NHAN_NH'));
    IF @MaND IS NULL THROW 50003, N'Người dùng không được xem dữ liệu mật.', 1;
    EXEC sp_GhiNhatKy @MaND, 'VIEW', 'THISINH_BM', @MaHS;
    SELECT h.MaHS,
        CONVERT(VARCHAR(12),   DECRYPTBYKEYAUTOCERT(CERT_ID('Cert_TSQS'), NULL, b.SoCCCD_MaHoa)) AS SoCCCD,
        CONVERT(NVARCHAR(500), DECRYPTBYKEYAUTOCERT(CERT_ID('Cert_TSQS'), NULL, b.DiaChi_MaHoa))  AS DiaChi,
        CONVERT(NVARCHAR(1000),DECRYPTBYKEYAUTOCERT(CERT_ID('Cert_TSQS'), NULL, b.SucKhoe_MaHoa)) AS SucKhoe,
        CONVERT(NVARCHAR(1000),DECRYPTBYKEYAUTOCERT(CERT_ID('Cert_TSQS'), NULL, b.LyLich_MaHoa))  AS LyLich
    FROM HOSO h JOIN THISINH_BM b ON b.MaTS=h.MaTS WHERE h.MaHS=@MaHS;
END
GO

/* ===== VIEW TRẢ DỮ LIỆU ĐÚNG DẠNG src/types/schema.ts ===== */
CREATE OR ALTER VIEW vw_APP_NGANH AS SELECT MaNganh, TenNganh FROM NGANH;
GO
CREATE OR ALTER VIEW vw_APP_DOTTS AS
SELECT MaDot, NamTS AS Nam,
    CASE TrangThai WHEN 'MO' THEN 'DangMo' WHEN 'XET' THEN 'DangXetTuyen' ELSE 'DaKetThuc' END AS TrangThai
FROM DOTTS;
GO
CREATE OR ALTER VIEW vw_APP_DONVI_ST AS SELECT MaDV, TenDV, DiaChi AS Tinh FROM DONVI_ST;
GO
CREATE OR ALTER VIEW vw_APP_CHITIEU AS
SELECT MaDot, IIF(MaVung='MB','MienBac','MienNam') AS Vung,
       IIF(GioiTinh='M','Nam','Nu') AS GioiTinh, SoLuong AS SoChiTieu FROM CHITIEU;
GO
CREATE OR ALTER VIEW vw_APP_DIEMCHUAN AS
SELECT MaDot, IIF(MaVung='MB','MienBac','MienNam') AS Vung,
       IIF(GioiTinh='M','Nam','Nu') AS GioiTinh, Diem AS DiemChuan, TrangThai, ISNULL(TieuChiPhu,'TOAN') AS TieuChiPhu FROM DIEMCHUAN;
GO
CREATE OR ALTER VIEW vw_APP_THISINH_CB AS
SELECT 'TS' + CAST(t.MaTS AS VARCHAR(20)) AS MaTS, t.HoTen, CONVERT(CHAR(10), t.NgaySinh, 23) AS NgaySinh,
       IIF(t.GioiTinh='M','Nam','Nu') AS GioiTinh, IIF(p.MaVung='MB','MienBac','MienNam') AS Vung,
       (SELECT TOP 1 h.MaDV FROM HOSO h WHERE h.MaTS=t.MaTS ORDER BY h.NgayNhan DESC) AS MaDV
FROM THISINH_CB t JOIN TINH p ON p.MaTinh=t.MaTinh;
GO
CREATE OR ALTER VIEW vw_APP_THISINH_BM AS
SELECT 'TS' + CAST(MaTS AS VARCHAR(20)) AS MaTS, SoCCCD_Bam AS CCCD_Hash, CCCD_Che AS CCCD_Masked FROM THISINH_BM;
GO
CREATE OR ALTER VIEW vw_APP_HOSO AS
SELECT h.MaHS, 'TS' + CAST(h.MaTS AS VARCHAR(20)) AS MaTS, h.MaDot, h.MaDV, h.MaNganh, h.MaToHop AS ToHop,
       v.DiemXetTuyen, h.TrangThai, CONVERT(CHAR(10), h.NgayNhan, 23) AS NgayNhan, h.SoCongVan,
       (SELECT STRING_AGG(l.TenLoaiGT, N';') FROM HOSO_GIAYTO g JOIN LOAIGIAYTO l ON l.MaLoaiGT=g.MaLoaiGT
        WHERE g.MaHS=h.MaHS AND g.SoBan=0) AS GiayToThieu,
       -- dùng cho tiêu chí phụ khi bằng điểm
       (SELECT x.Diem FROM DIEMTHI x WHERE x.MaTS=h.MaTS AND x.MaMon='TOAN' AND x.NamThi=d.NamTS) AS DiemToan,
       (SELECT SUM(x.Diem) FROM DIEMTHI x JOIN TOHOP_MON m ON m.MaMon=x.MaMon AND m.MaToHop=h.MaToHop
        WHERE x.MaTS=h.MaTS AND x.NamThi=d.NamTS) AS TongDiemThi
FROM HOSO h JOIN DOTTS d ON d.MaDot=h.MaDot LEFT JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1;
GO
CREATE OR ALTER VIEW vw_APP_THEODOI_HS AS
SELECT 'TD' + FORMAT(ROW_NUMBER() OVER (ORDER BY t.ThoiDiem, t.MaHS), '0000') AS MaTD, t.MaHS,
       CONVERT(CHAR(16), t.ThoiDiem, 120) AS ThoiGian, t.TrangThaiMoi,
       ISNULL(n.HoTen, t.NguoiThucHien) AS NguoiThucHien, t.GhiChu
FROM THEODOI_HS t LEFT JOIN NGUOIDUNG n ON n.TenDangNhap=t.NguoiThucHien;
GO
CREATE OR ALTER VIEW vw_APP_NHAPHOC AS
SELECT MaHS, ISNULL(CONVERT(CHAR(10), NgayDen, 23), '') AS NgayDen,
    CASE KQDoiChieu WHEN 'DAT' THEN 'Dat' WHEN 'THIEU' THEN 'CanBoSung' WHEN 'KHONG_DAT' THEN 'KhongDat' ELSE 'ChuaKiemTra' END AS KetQuaHoSoGoc,
    CASE KQThamTra  WHEN 'DAT' THEN 'Dat' WHEN 'THIEU' THEN 'CanBoSung' WHEN 'KHONG_DAT' THEN 'KhongDat' ELSE 'ChuaKiemTra' END AS KetQuaThamTra,
    CASE KQPhucTra  WHEN 'DAT' THEN 'Dat' WHEN 'THIEU' THEN 'CanBoSung' WHEN 'KHONG_DAT' THEN 'KhongDat' ELSE 'ChuaKiemTra' END AS KetQuaPhucTra,
    TrangThai
FROM NHAPHOC;
GO
CREATE OR ALTER VIEW vw_APP_KEHOACH_TIEPNHAN AS
SELECT MaDot, MaDV, SoHoSoDuKien, CONVERT(CHAR(10), HanGui, 23) AS HanGui FROM KEHOACH_TIEPNHAN;
GO
CREATE OR ALTER VIEW vw_APP_NGUOIDUNG AS   -- không trả mật khẩu
SELECT 'ND' + FORMAT(n.MaND, '000') AS MaND, n.TenDangNhap, n.HoTen, g.MaNhomApp AS MaNhom, n.MaChungThu,
       IIF(n.TrangThai=1,'HoatDong','TamKhoa') AS TrangThai
FROM NGUOIDUNG n JOIN NHOMND g ON g.MaNhom=n.MaNhom;
GO
CREATE OR ALTER VIEW vw_APP_NHATKY AS
SELECT 'NK' + FORMAT(MaNK, '0000') AS MaNK, 'ND' + FORMAT(MaND, '000') AS MaND,
       CONVERT(CHAR(19), ThoiGian, 120) AS ThoiGian, HanhDong, TenBang, MaBanGhi, GiaTriMoi, MaBam
FROM NHATKY;
GO

/* DSS1 - cảnh báo tiến độ tiếp nhận theo đơn vị (mục 5.2) */
CREATE OR ALTER VIEW vw_DSS_TienDoTiepNhan AS
SELECT k.MaDot, k.MaDV, d.TenDV, k.SoHoSoDuKien, COUNT(h.MaHS) AS SoDaNhan, k.HanGui,
    CAST((COUNT(h.MaHS) - k.SoHoSoDuKien) * 100.0 / NULLIF(k.SoHoSoDuKien, 0) AS DECIMAL(7,1)) AS DoLechPhanTram,
    CASE WHEN (COUNT(h.MaHS) - k.SoHoSoDuKien) * 1.0 / NULLIF(k.SoHoSoDuKien, 0) <= -0.25 THEN N'ĐỎ'
         WHEN (COUNT(h.MaHS) - k.SoHoSoDuKien) * 1.0 / NULLIF(k.SoHoSoDuKien, 0) <= -0.10 THEN N'VÀNG'
         ELSE N'XANH' END AS CanhBao
FROM KEHOACH_TIEPNHAN k
JOIN DONVI_ST d ON d.MaDV=k.MaDV
LEFT JOIN HOSO h ON h.MaDot=k.MaDot AND h.MaDV=k.MaDV
GROUP BY k.MaDot, k.MaDV, d.TenDV, k.SoHoSoDuKien, k.HanGui;
GO
