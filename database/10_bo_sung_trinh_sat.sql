/* =====================================================================
   10 – Bổ sung cho mục Tình báo – Trinh sát.
   - Tiếp nhận hồ sơ nhận thêm số điện thoại (lưu mã hóa + băm) để quy tắc I03
     "trùng số điện thoại cùng đơn vị gửi" có dữ liệu để quét.
   - "Chạy quy tắc" trả về số dấu hiệu mới tìm được theo từng quy tắc.
   - Tổ hợp có cờ DungXetTuyen: Quản trị bật/tắt tổ hợp được nhận hồ sơ (thay cho danh sách
     viết cứng trong ứng dụng). C00, D01 mặc định tắt như trước.
   Chạy sau 09. Chạy lại nhiều lần không lỗi.
   ===================================================================== */
USE TuyenSinhQS;
GO
IF COL_LENGTH('TOHOP', 'DungXetTuyen') IS NULL
BEGIN
    EXEC('ALTER TABLE TOHOP ADD DungXetTuyen BIT NOT NULL CONSTRAINT DF_TOHOP_DungXetTuyen DEFAULT 1');
    EXEC('UPDATE TOHOP SET DungXetTuyen = 0 WHERE MaToHop IN (''C00'', ''D01'')');
END
GO
CREATE OR ALTER PROCEDURE sp_TiepNhanHoSo
    @TenDangNhap VARCHAR(50), @HoTen NVARCHAR(100), @NgaySinh DATE, @GioiTinh CHAR(1), @MaTinh CHAR(2),
    @SoCCCD VARCHAR(12), @DiaChi NVARCHAR(200), @MaDot VARCHAR(10), @MaDV VARCHAR(10), @SoCongVan VARCHAR(30),
    @MaToHop CHAR(3), @DiemXetTuyen DECIMAL(5,2),
    @SucKhoeDat BIT, @PhanLoaiSK TINYINT, @SucKhoeMoTa NVARCHAR(400),
    @LyLichDat BIT, @LyLichMoTa NVARCHAR(400),
    @GiayToCo VARCHAR(200), @MaKV VARCHAR(5) = 'KV3', @MaDT VARCHAR(5) = NULL, @LaQuanNhan BIT = 0,
    @GhiChu NVARCHAR(300) = NULL, @SoDienThoai VARCHAR(15) = NULL,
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
    SET @SoDienThoai = NULLIF(REPLACE(REPLACE(LTRIM(RTRIM(@SoDienThoai)), ' ', ''), '.', ''), '');
    IF @SoDienThoai IS NOT NULL AND (LEN(@SoDienThoai) <> 10 OR LEFT(@SoDienThoai, 1) <> '0' OR @SoDienThoai LIKE '%[^0-9]%')
        THROW 50027, N'Số điện thoại phải gồm 10 chữ số, bắt đầu bằng 0.', 1;
    IF NOT EXISTS (SELECT 1 FROM TOHOP WHERE MaToHop = @MaToHop)
        THROW 50025, N'Tổ hợp xét tuyển không có trong danh mục.', 1;
    IF NOT EXISTS (SELECT 1 FROM TOHOP WHERE MaToHop = @MaToHop AND DungXetTuyen = 1)
        THROW 50025, N'Tổ hợp này không dùng để xét tuyển. Quản trị bật ở mục Tổ hợp, môn thi.', 1;
    IF (SELECT COUNT(*) FROM TOHOP_MON WHERE MaToHop = @MaToHop) <> 3
        THROW 50025, N'Tổ hợp chưa khai báo đủ 3 môn.', 1;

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
        INSERT THISINH_BM (MaTS, SoCCCD_MaHoa, SoCCCD_Bam, CCCD_Che, DiaChi_MaHoa, SucKhoe_MaHoa, LyLich_MaHoa, SoDienThoai_MaHoa, SoDienThoai_Bam)
        VALUES (@MaTS, ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @SoCCCD), @Bam,
            LEFT(@SoCCCD,3) + '******' + RIGHT(@SoCCCD,3),
            ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @DiaChi),
            ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @SucKhoeMoTa),
            ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @LyLichMoTa),
            IIF(@SoDienThoai IS NULL, NULL, ENCRYPTBYKEY(KEY_GUID('Key_TSQS'), @SoDienThoai)),
            IIF(@SoDienThoai IS NULL, NULL, dbo.fn_BamKhoa(@SoDienThoai)));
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
CREATE OR ALTER PROCEDURE sp_ChayQuyTac @TenDangNhap VARCHAR(50) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @n INT = 0, @g NVARCHAR(50), @n3 INT, @n4 INT, @n5 INT, @n6 INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    BEGIN TRAN;
    /* I03: số điện thoại trùng trong cùng đơn vị gửi */
    INSERT DAUHIEU_NGHIVAN (MaHS, MaDV, MaQT, GiaTriDo)
    SELECT h.MaHS, h.MaDV, q.MaQT, s.SoLan
    FROM QUYTAC_DAUHIEU q
    JOIN (SELECT h2.MaDV, b.SoDienThoai_Bam, COUNT(*) AS SoLan FROM HOSO h2 JOIN THISINH_BM b ON b.MaTS=h2.MaTS
          WHERE b.SoDienThoai_Bam IS NOT NULL GROUP BY h2.MaDV, b.SoDienThoai_Bam) s ON s.SoLan >= ISNULL(q.NguongCanhBao, 3)
    JOIN THISINH_BM b ON b.SoDienThoai_Bam=s.SoDienThoai_Bam
    JOIN HOSO h ON h.MaTS=b.MaTS AND h.MaDV=s.MaDV
    WHERE q.MaQT='I03' AND q.HieuLuc=1 AND NOT EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN d WHERE d.MaHS=h.MaHS AND d.MaQT=q.MaQT);
    SET @n3 = @@ROWCOUNT;
    /* I04: hồ sơ được nêu trong tin báo */
    INSERT DAUHIEU_NGHIVAN (MaHS, MaQT, MaTin, GiaTriDo)
    SELECT t.MaHS, q.MaQT, MAX(t.MaTin), COUNT(*)
    FROM QUYTAC_DAUHIEU q JOIN TINBAO t ON t.MaHS IS NOT NULL
    WHERE q.MaQT='I04' AND q.HieuLuc=1 AND NOT EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN d WHERE d.MaHS=t.MaHS AND d.MaQT=q.MaQT)
    GROUP BY t.MaHS, q.MaQT;
    SET @n4 = @@ROWCOUNT;
    /* I05: điểm xét tuyển lệch điểm tính từ điểm thi */
    INSERT DAUHIEU_NGHIVAN (MaHS, MaQT, GiaTriDo)
    SELECT h.MaHS, q.MaQT, ABS(v.DiemXetTuyen - x.D)
    FROM QUYTAC_DAUHIEU q CROSS JOIN HOSO h
    JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1
    CROSS APPLY (SELECT dbo.fn_TinhDXT(h.MaHS) AS D) x
    WHERE q.MaQT='I05' AND q.HieuLuc=1 AND x.D IS NOT NULL AND ABS(v.DiemXetTuyen - x.D) > ISNULL(q.NguongCanhBao, 1)
      AND NOT EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN d WHERE d.MaHS=h.MaHS AND d.MaQT=q.MaQT);
    SET @n5 = @@ROWCOUNT;
    /* I06: đơn vị có tỷ lệ trả lại cao (ghi theo đơn vị, không tính vào điểm rủi ro từng hồ sơ) */
    INSERT DAUHIEU_NGHIVAN (MaDV, MaQT, GiaTriDo)
    SELECT s.MaDV, q.MaQT, s.TyLe
    FROM QUYTAC_DAUHIEU q
    JOIN (SELECT MaDV, CAST(100.0 * SUM(IIF(TrangThai='TRA_LAI',1,0)) / COUNT(*) AS DECIMAL(10,2)) AS TyLe
          FROM HOSO GROUP BY MaDV HAVING COUNT(*) >= 5) s ON s.TyLe >= ISNULL(q.NguongCanhBao, 30)
    WHERE q.MaQT='I06' AND q.HieuLuc=1
      AND NOT EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN d WHERE d.MaDV=s.MaDV AND d.MaHS IS NULL AND d.MaQT=q.MaQT AND d.TrangThai<>'LOAI_TRU');
    SET @n6 = @@ROWCOUNT;
    SET @n = @n3 + @n4 + @n5 + @n6; SET @g = CONCAT(@n, N' dấu hiệu mới');
    EXEC sp_GhiNhatKy @u, 'RUN', 'DAUHIEU_NGHIVAN', NULL, NULL, @g; COMMIT;
    SELECT IIF(@n = 0, N'Đã quét: không phát hiện dấu hiệu mới.',
        CONCAT(N'Đã quét: ', @n, N' dấu hiệu mới (trùng SĐT ', @n3, N', tin báo ', @n4, N', điểm lệch ', @n5, N', đơn vị trả lại nhiều ', @n6, N').')) AS ThongBao;
END
GO
/* Thêm/sửa tổ hợp: mã viết hoa, 3 môn khác nhau và có trong danh mục môn thi, bật/tắt dùng xét tuyển */
CREATE OR ALTER PROCEDURE sp_LuuToHop @TenDangNhap VARCHAR(50), @MaToHop VARCHAR(3), @TenToHop NVARCHAR(100),
    @Mon1 VARCHAR(5), @Mon2 VARCHAR(5), @Mon3 VARCHAR(5), @DungXetTuyen BIT = 1 AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    SELECT @MaToHop = UPPER(LTRIM(RTRIM(@MaToHop))), @Mon1 = UPPER(@Mon1), @Mon2 = UPPER(@Mon2), @Mon3 = UPPER(@Mon3);
    IF LEN(@MaToHop) <> 3 OR @MaToHop LIKE '%[^A-Z0-9]%' THROW 50151, N'Mã tổ hợp gồm đúng 3 ký tự chữ hoặc số (ví dụ A02).', 1;
    IF @Mon1 IN (@Mon2,@Mon3) OR @Mon2=@Mon3 THROW 50152, N'Ba môn phải khác nhau.', 1;
    IF (SELECT COUNT(*) FROM MONTHI WHERE MaMon IN (@Mon1,@Mon2,@Mon3)) <> 3 THROW 50154, N'Có môn chưa có trong danh mục môn thi.', 1;
    IF EXISTS (SELECT 1 FROM HOSO WHERE MaToHop=@MaToHop)
       AND EXISTS (SELECT MaMon FROM TOHOP_MON WHERE MaToHop=@MaToHop EXCEPT SELECT v FROM (VALUES (@Mon1),(@Mon2),(@Mon3)) m(v))
        THROW 50153, N'Tổ hợp đã có hồ sơ, không đổi được môn.', 1;
    BEGIN TRAN;
    UPDATE TOHOP SET TenToHop=@TenToHop, DungXetTuyen=ISNULL(@DungXetTuyen, 1) WHERE MaToHop=@MaToHop;
    IF @@ROWCOUNT = 0 INSERT TOHOP (MaToHop, TenToHop, DungXetTuyen) VALUES (@MaToHop, @TenToHop, ISNULL(@DungXetTuyen, 1));
    DELETE TOHOP_MON WHERE MaToHop=@MaToHop;
    INSERT TOHOP_MON (MaToHop, MaMon) SELECT @MaToHop, v FROM (VALUES (@Mon1),(@Mon2),(@Mon3)) m(v);
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'TOHOP', @MaToHop, NULL, @TenToHop; COMMIT;
END
GO
