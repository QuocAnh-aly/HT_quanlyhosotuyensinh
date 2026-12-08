/* 08 - BỔ SUNG THEO BÁO CÁO (chạy lại nhiều lần được)
   - Khóa dữ liệu theo mốc đợt (MO -> XET -> KHOA), công bố kết quả hai người (CN3.5, KS05)
   - Xét duyệt có tiêu chí phụ, điểm ưu tiên (CN3.3, CN3.4)
   - Xét tuyển bổ sung (CN4.4), bàn giao học viên (CN4.5)
   - Nhận tệp điểm, nguyện vọng; đối chiếu (CN3.1, CN3.2, KS03)
   - Danh mục tổ hợp, môn, ưu tiên, tham số, tỉnh; ngừng sử dụng ngành; mốc kế hoạch
   - Xuất dữ liệu có kiểm soát, cảnh báo, cổng tra cứu, ISR tự động, khóa đăng nhập 30 phút */
USE TuyenSinhQS;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
/* ================= 1. BẢNG, CỘT MỚI ================= */
IF COL_LENGTH('NGANH','HieuLuc') IS NULL
    ALTER TABLE NGANH ADD HieuLuc BIT NOT NULL CONSTRAINT DF_NGANH_HieuLuc DEFAULT 1;
IF COL_LENGTH('NGUYENVONG','GhiChuXet') IS NULL
    ALTER TABLE NGUYENVONG ADD GhiChuXet NVARCHAR(200) NULL;
IF OBJECT_ID('THAMSO_XT') IS NULL
    CREATE TABLE THAMSO_XT (
        MaThamSo VARCHAR(20)   NOT NULL CONSTRAINT PK_THAMSO_XT PRIMARY KEY,
        GiaTri   DECIMAL(8,2)  NOT NULL,
        MoTa     NVARCHAR(200) NOT NULL);
IF OBJECT_ID('LANNHAP_TEP') IS NULL
    CREATE TABLE LANNHAP_TEP (
        MaLan     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LANNHAP_TEP PRIMARY KEY,
        Loai      VARCHAR(10)   NOT NULL CHECK (Loai IN ('DIEM','NGUYENVONG')),
        TenTep    NVARCHAR(200) NOT NULL,
        SoBanGhi  INT           NOT NULL,
        TongDiem  DECIMAL(10,2) NULL,
        MaBam     CHAR(64)      NOT NULL,
        NguoiNhap INT           NOT NULL REFERENCES NGUOIDUNG(MaND),
        ThoiDiem  DATETIME2     NOT NULL DEFAULT SYSDATETIME());
IF OBJECT_ID('TAM_DIEMTHI') IS NULL
    CREATE TABLE TAM_DIEMTHI (
        MaLan    INT          NOT NULL REFERENCES LANNHAP_TEP(MaLan),
        Dong     INT          NOT NULL,
        SoCCCD_Bam CHAR(64)   NOT NULL,
        MaMon    VARCHAR(5)   NOT NULL,
        NamThi   SMALLINT     NOT NULL,
        Diem     DECIMAL(4,2) NOT NULL,
        KetQua   NVARCHAR(100) NULL,
        CONSTRAINT PK_TAM_DIEMTHI PRIMARY KEY (MaLan, Dong));
IF OBJECT_ID('TAM_NGUYENVONG') IS NULL
    CREATE TABLE TAM_NGUYENVONG (
        MaLan    INT          NOT NULL REFERENCES LANNHAP_TEP(MaLan),
        Dong     INT          NOT NULL,
        SoCCCD_Bam CHAR(64)   NOT NULL,
        MaDot    VARCHAR(10)  NOT NULL,
        ThuTu    TINYINT      NOT NULL,
        MaToHop  CHAR(3)      NOT NULL,
        MaHS     VARCHAR(12)  NULL,
        KetQua   NVARCHAR(100) NULL,
        CONSTRAINT PK_TAM_NGUYENVONG PRIMARY KEY (MaLan, Dong));
IF OBJECT_ID('BANGIAO_HV') IS NULL
    CREATE TABLE BANGIAO_HV (
        MaBG      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_BANGIAO_HV PRIMARY KEY,
        DonViNhan NVARCHAR(150) NOT NULL,
        MaNganh   VARCHAR(10)   NULL,
        NgayBG    DATE          NOT NULL DEFAULT CAST(SYSDATETIME() AS DATE),
        NguoiLap  INT           NOT NULL REFERENCES NGUOIDUNG(MaND),
        MaBam     CHAR(64)      NOT NULL);
IF OBJECT_ID('BANGIAO_CT') IS NULL
    CREATE TABLE BANGIAO_CT (
        MaBG INT         NOT NULL REFERENCES BANGIAO_HV(MaBG),
        MaHS VARCHAR(12) NOT NULL REFERENCES HOSO(MaHS) CONSTRAINT PK_BANGIAO_CT PRIMARY KEY);
GO
IF NOT EXISTS (SELECT 1 FROM THAMSO_XT WHERE MaThamSo='NGUONG_UT')
    INSERT THAMSO_XT VALUES ('NGUONG_UT', 22.5, N'Ngưỡng tổng điểm bắt đầu giảm điểm ưu tiên (quy chế hiện hành)');
/* Một lần: đưa đợt mẫu 2026 về MO để còn tiếp nhận hồ sơ (vòng đời MO -> XET -> KHOA) */
IF NOT EXISTS (SELECT 1 FROM THAMSO_XT WHERE MaThamSo='PHIEN_BAN_08')
BEGIN
    UPDATE DOTTS SET TrangThai='MO' WHERE MaDot='DOT2026' AND TrangThai='XET';
    INSERT THAMSO_XT VALUES ('PHIEN_BAN_08', 1, N'Đánh dấu đã chạy script 08');
END
/* Quy tắc ISR mẫu theo ví dụ mục 5.10 */
DECLARE @ld INT = (SELECT TOP 1 n.MaND FROM NGUOIDUNG n JOIN NHOMND g ON g.MaNhom=n.MaNhom WHERE g.MaNhomApp='LANH_DAO' ORDER BY n.MaND);
MERGE QUYTAC_DAUHIEU AS d
USING (VALUES ('I03', N'Số điện thoại trùng với thí sinh khác cùng đơn vị gửi', 'TIN_HIEU', 0.30, 3),
              ('I04', N'Hồ sơ được nêu trong tin báo', 'TIN_HIEU', 0.40, NULL),
              ('I05', N'Điểm xét tuyển lệch tổng điểm thi', 'DO_LUONG', 0.20, 1),
              ('I06', N'Đơn vị gửi có tỷ lệ hồ sơ trả lại cao (%)', 'DO_LUONG', 0.15, 30)) AS s(MaQT,TenQT,Loai,TrongSo,Nguong)
ON d.MaQT = s.MaQT
WHEN NOT MATCHED THEN INSERT (MaQT,TenQT,LoaiDauHieu,TrongSo,NguongCanhBao,HieuLuc,NguoiDuyet) VALUES (s.MaQT,s.TenQT,s.Loai,s.TrongSo,s.Nguong,1,@ld);
GO
/* ================= 2. TIỆN ÍCH ================= */
CREATE OR ALTER PROCEDURE sp_GhiNhatKyApp @TenDangNhap VARCHAR(50), @HanhDong VARCHAR(20), @TenBang VARCHAR(50) = NULL,
    @MaBanGhi VARCHAR(50) = NULL, @GiaTriMoi NVARCHAR(4000) = NULL AS
BEGIN SET NOCOUNT ON; DECLARE @u INT;
    SELECT @u=MaND FROM NGUOIDUNG WHERE TenDangNhap=@TenDangNhap AND TrangThai=1;
    IF @u IS NULL THROW 50003, N'Người dùng không có quyền thực hiện chức năng này.', 1;
    EXEC sp_GhiNhatKy @u, @HanhDong, @TenBang, @MaBanGhi, NULL, @GiaTriMoi;
END
GO
/* Mục 2.3 a: ĐXT = T + UT nếu T < N; ngược lại T + ((30 - T) / 7,5) x UT */
CREATE OR ALTER FUNCTION fn_DiemXetTuyen (@T DECIMAL(5,2), @UT DECIMAL(5,2)) RETURNS DECIMAL(5,2) AS
BEGIN
    DECLARE @N DECIMAL(8,2) = ISNULL((SELECT GiaTri FROM THAMSO_XT WHERE MaThamSo='NGUONG_UT'), 22.5);
    RETURN ROUND(IIF(@T < @N, @T + @UT, @T + ((30 - @T) / 7.5) * @UT), 2);
END
GO
/* ĐXT của hồ sơ từ điểm thi năm của đợt; NULL nếu chưa đủ môn */
CREATE OR ALTER FUNCTION fn_TinhDXT (@MaHS VARCHAR(12)) RETURNS DECIMAL(5,2) AS
BEGIN
    DECLARE @ts BIGINT, @th CHAR(3), @nam SMALLINT, @can INT, @co INT, @T DECIMAL(5,2), @UT DECIMAL(5,2);
    SELECT @ts=h.MaTS, @th=h.MaToHop, @nam=d.NamTS FROM HOSO h JOIN DOTTS d ON d.MaDot=h.MaDot WHERE h.MaHS=@MaHS;
    SELECT @can=COUNT(*), @co=COUNT(x.Diem), @T=SUM(x.Diem)
    FROM TOHOP_MON m LEFT JOIN DIEMTHI x ON x.MaMon=m.MaMon AND x.MaTS=@ts AND x.NamThi=@nam WHERE m.MaToHop=@th;
    IF @can = 0 OR @co < @can RETURN NULL;
    SELECT @UT = ISNULL(dt.DiemUT,0) + ISNULL(kv.DiemUT,0)
    FROM THISINH_CB t LEFT JOIN DOITUONG_UT dt ON dt.MaDT=t.MaDT LEFT JOIN KHUVUC_UT kv ON kv.MaKV=t.MaKV WHERE t.MaTS=@ts;
    RETURN dbo.fn_DiemXetTuyen(@T, ISNULL(@UT,0));
END
GO
/* ================= 3. KHÓA DỮ LIỆU THEO MỐC (mục 4.2.2) =================
   Đợt XET: HOSO, NGUYENVONG, CHITIEU, DIEMTHI chỉ đọc. Đợt KHOA: thêm kết quả xét tuyển.
   Điểm chuẩn đã duyệt chỉ sửa qua yêu cầu thay đổi. Thủ tục hệ thống tạo #MoKhoa để được phép. */
CREATE OR ALTER TRIGGER trg_HOSO_KhoaMoc ON HOSO AFTER INSERT, UPDATE AS
BEGIN SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM inserted i JOIN NGANH n ON n.MaNganh=i.MaNganh LEFT JOIN deleted d ON d.MaHS=i.MaHS
               WHERE n.HieuLuc=0 AND (d.MaHS IS NULL OR ISNULL(d.MaNganh,'')<>i.MaNganh))
        THROW 50103, N'Ngành đã ngừng sử dụng.', 1;
    IF OBJECT_ID('tempdb..#MoKhoa') IS NOT NULL RETURN;
    IF EXISTS (SELECT 1 FROM inserted i JOIN DOTTS t ON t.MaDot=i.MaDot LEFT JOIN deleted d ON d.MaHS=i.MaHS
               WHERE t.TrangThai<>'MO' AND (d.MaHS IS NULL OR i.MaToHop<>d.MaToHop
                  OR i.SoCongVan<>d.SoCongVan OR i.MaDV<>d.MaDV OR i.MaTS<>d.MaTS OR i.MaDot<>d.MaDot
                  OR ISNULL(i.KQLyLich,'')<>ISNULL(d.KQLyLich,'') OR ISNULL(i.KQSucKhoe,'')<>ISNULL(d.KQSucKhoe,'')
                  OR ISNULL(i.PhanLoaiSK,0)<>ISNULL(d.PhanLoaiSK,0)))
        THROW 50100, N'Đợt tuyển sinh đã khóa dữ liệu hồ sơ. Hãy lập yêu cầu thay đổi.', 1;
END
GO
CREATE OR ALTER TRIGGER trg_NGUYENVONG_KhoaMoc ON NGUYENVONG AFTER INSERT, UPDATE, DELETE AS
BEGIN SET NOCOUNT ON;
    IF OBJECT_ID('tempdb..#MoKhoa') IS NOT NULL RETURN;
    IF EXISTS (SELECT 1 FROM (SELECT MaHS FROM inserted UNION SELECT MaHS FROM deleted) a
               JOIN HOSO h ON h.MaHS=a.MaHS JOIN DOTTS t ON t.MaDot=h.MaDot WHERE t.TrangThai='KHOA')
        THROW 50100, N'Kết quả xét tuyển đã công bố, chỉ sửa qua yêu cầu thay đổi.', 1;
    IF EXISTS (SELECT 1 FROM (SELECT MaHS, ThuTu FROM inserted UNION SELECT MaHS, ThuTu FROM deleted) a
               JOIN HOSO h ON h.MaHS=a.MaHS JOIN DOTTS t ON t.MaDot=h.MaDot
               LEFT JOIN inserted i ON i.MaHS=a.MaHS AND i.ThuTu=a.ThuTu LEFT JOIN deleted d ON d.MaHS=a.MaHS AND d.ThuTu=a.ThuTu
               WHERE t.TrangThai='XET' AND (i.MaHS IS NULL OR d.MaHS IS NULL OR i.MaToHop<>d.MaToHop
                     OR ISNULL(i.DiemXetTuyen,-1)<>ISNULL(d.DiemXetTuyen,-1)))
        THROW 50100, N'Đợt đang xét tuyển: nguyện vọng và điểm xét tuyển chỉ đọc.', 1;
END
GO
CREATE OR ALTER TRIGGER trg_CHITIEU_KhoaMoc ON CHITIEU AFTER INSERT, UPDATE, DELETE AS
BEGIN SET NOCOUNT ON;
    IF OBJECT_ID('tempdb..#MoKhoa') IS NOT NULL RETURN;
    IF EXISTS (SELECT 1 FROM (SELECT MaDot FROM inserted UNION SELECT MaDot FROM deleted) a
               JOIN DOTTS t ON t.MaDot=a.MaDot WHERE t.TrangThai<>'MO')
        THROW 50100, N'Đợt tuyển sinh đã khóa, không sửa được chỉ tiêu.', 1;
END
GO
CREATE OR ALTER TRIGGER trg_DIEMTHI_KhoaMoc ON DIEMTHI AFTER INSERT, UPDATE, DELETE AS
BEGIN SET NOCOUNT ON;
    IF OBJECT_ID('tempdb..#MoKhoa') IS NOT NULL RETURN;
    IF EXISTS (SELECT 1 FROM (SELECT MaTS, NamThi FROM inserted UNION SELECT MaTS, NamThi FROM deleted) a
               JOIN HOSO h ON h.MaTS=a.MaTS JOIN DOTTS t ON t.MaDot=h.MaDot AND t.NamTS=a.NamThi WHERE t.TrangThai<>'MO')
        THROW 50100, N'Đợt tuyển sinh đã khóa, điểm thi chỉ sửa qua yêu cầu thay đổi.', 1;
END
GO
CREATE OR ALTER TRIGGER trg_DIEMCHUAN_Khoa ON DIEMCHUAN AFTER INSERT, UPDATE, DELETE AS
BEGIN SET NOCOUNT ON;
    IF OBJECT_ID('tempdb..#MoKhoa') IS NOT NULL RETURN;
    IF EXISTS (SELECT 1 FROM deleted WHERE TrangThai='DA_DUYET')
       OR EXISTS (SELECT 1 FROM (SELECT MaDot FROM inserted UNION SELECT MaDot FROM deleted) a
                  JOIN DOTTS t ON t.MaDot=a.MaDot WHERE t.TrangThai='KHOA')
        THROW 50030, N'Điểm chuẩn đã duyệt. Phải lập yêu cầu thay đổi (YEUCAU_THAYDOI).', 1;
END
GO
/* sp_ChuyenTrangThai: thêm kiểm tra mốc khóa; CN3.5 và gọi bổ sung chỉ qua quy trình hai người */
CREATE OR ALTER PROCEDURE sp_ChuyenTrangThai
    @MaHS VARCHAR(12), @TrangThaiMoi VARCHAR(20), @NguoiThucHien VARCHAR(50), @GhiChu NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    BEGIN TRAN;
    DECLARE @Cu VARCHAR(20), @XacMinh BIT, @CN VARCHAR(10), @MaND INT, @t DATETIME2(7), @Cuoi DATETIME2(7), @Dot VARCHAR(10);
    SELECT @Cu = h.TrangThai, @XacMinh = h.DangXacMinh, @Dot = d.TrangThai
    FROM HOSO h WITH (UPDLOCK) JOIN DOTTS d ON d.MaDot = h.MaDot WHERE h.MaHS = @MaHS;
    IF @Cu IS NULL THROW 50001, N'Không tìm thấy hồ sơ.', 1;
    SELECT @CN = ChucNang FROM CHUYEN_TRANGTHAI_HOPLE WHERE TuTrangThai = @Cu AND DenTrangThai = @TrangThaiMoi;
    IF @CN IS NULL THROW 50002, N'Chuyển trạng thái không hợp lệ.', 1;
    EXEC sp_KiemTraQuyen @NguoiThucHien, @CN, @MaND OUTPUT;
    IF OBJECT_ID('tempdb..#MoKhoa') IS NULL
    BEGIN
        IF @CN = 'CN3.5' OR (@CN = 'CN4.4' AND @TrangThaiMoi = 'TRUNG_TUYEN')
            THROW 50101, N'Kết quả xét tuyển chỉ thay đổi qua công bố hoặc xét bổ sung đã được duyệt.', 1;
        IF (@CN LIKE 'CN2.%' OR @CN = 'CN3.2') AND @Dot <> 'MO'
            THROW 50100, N'Đợt tuyển sinh đã khóa dữ liệu hồ sơ.', 1;
    END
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
/* Khóa 30 phút sau 5 lần sai (mục 6.2.1) */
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
        IF @Khoa IS NOT NULL SET @Sai = 0;
        SET @Sai += 1;
        UPDATE NGUOIDUNG SET SoLanSai = @Sai,
            KhoaDen = CASE WHEN @Sai >= 5 THEN DATEADD(MINUTE, 30, SYSDATETIME()) END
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
/* ================= 4. XÉT DUYỆT ĐIỂM CHUẨN CÓ TIÊU CHÍ PHỤ (CN3.4) =================
   Chỉ duyệt khi đợt đã khóa (XET). Kết quả ghi vào NGUYENVONG.KetQua (dự kiến), chưa đổi trạng thái hồ sơ;
   trạng thái chỉ đổi khi công bố. Một điểm chuẩn chung của học viện cho mỗi Vùng – Giới tính.
   Bằng điểm ở vị trí cắt: theo DIEMCHUAN.TieuChiPhu của nhóm
     TOAN   – điểm Toán, rồi tổng điểm thi (chưa cộng ưu tiên)
     TONG   – tổng điểm thi, rồi điểm Toán
     LAY_CA – lấy hết thí sinh bằng điểm (vượt chỉ tiêu, HĐTS quyết định) */
CREATE OR ALTER PROCEDURE sp_DuyetDiemChuan @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @SoQD VARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Nam SMALLINT;
    EXEC sp_KiemTraQuyen @TenDangNhap, 'CN3.5', @MaND OUTPUT;
    SELECT @Nam = NamTS FROM DOTTS WHERE MaDot = @MaDot AND TrangThai = 'XET';
    IF @Nam IS NULL THROW 50102, N'Đợt phải ở trạng thái XET (đã khóa dữ liệu) mới được duyệt điểm chuẩn. Quản trị đổi trạng thái đợt ở mục 2.3.', 1;
    BEGIN TRAN;
    UPDATE DIEMCHUAN SET TrangThai='DA_DUYET', SoQD=@SoQD, NguoiSua=@MaND, NgaySua=SYSDATETIME(),
        TieuChiPhu = ISNULL(TieuChiPhu, 'TOAN')
    WHERE MaDot=@MaDot AND TrangThai='DU_KIEN';
    IF @@ROWCOUNT = 0 THROW 50031, N'Không có điểm chuẩn dự kiến nào để duyệt.', 1;

    WITH x AS (
        SELECT h.MaHS, v.DiemXetTuyen AS D, d.Diem AS DC, c.SoLuong AS C, p.MaVung, t.GioiTinh,
            ISNULL(d.TieuChiPhu, 'TOAN') AS TCP,
            ISNULL((SELECT Diem FROM DIEMTHI WHERE MaTS=h.MaTS AND MaMon='TOAN' AND NamThi=@Nam), 0) AS Toan,
            ISNULL((SELECT SUM(dt.Diem) FROM DIEMTHI dt JOIN TOHOP_MON m ON m.MaMon=dt.MaMon AND m.MaToHop=h.MaToHop
                    WHERE dt.MaTS=h.MaTS AND dt.NamThi=@Nam), 0) AS Tong
        FROM HOSO h
        JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1
        JOIN THISINH_CB t ON t.MaTS=h.MaTS
        JOIN TINH p ON p.MaTinh=t.MaTinh
        JOIN DIEMCHUAN d ON d.MaDot=h.MaDot AND d.MaVung=p.MaVung AND d.GioiTinh=t.GioiTinh
        JOIN CHITIEU c ON c.MaDot=d.MaDot AND c.MaVung=d.MaVung AND c.GioiTinh=d.GioiTinh
        WHERE h.MaDot=@MaDot AND h.TrangThai='DU_DK_XET'),
    y AS (
        SELECT *, SUM(IIF(D > DC, 1, 0)) OVER (PARTITION BY MaVung, GioiTinh) AS Tren,
            RANK() OVER (PARTITION BY MaVung, GioiTinh, IIF(D = DC, 1, 0)
                ORDER BY IIF(TCP='TONG', Tong, Toan) DESC, IIF(TCP='TONG', Toan, Tong) DESC) AS R
        FROM x)
    SELECT MaHS, MaVung, GioiTinh, TCP, C - Tren AS ConCho, IIF(D = DC, R, NULL) AS R,
        CASE WHEN D > DC THEN 'TRUNG_TUYEN'
             WHEN D = DC AND (TCP = 'LAY_CA' OR R <= C - Tren) THEN 'TRUNG_TUYEN'
             WHEN D >= DC - 0.5 THEN 'DU_BI'
             ELSE 'KHONG' END AS KQ,
        CAST(NULL AS NVARCHAR(200)) AS Ghi
    INTO #kq FROM y;

    /* Còn bằng nhau ở vị trí cắt sau mọi tiêu chí phụ: lấy cả, đánh dấu cần HĐTS quyết định */
    UPDATE k SET Ghi = N'Bằng điểm ở vị trí cắt, vượt chỉ tiêu – cần HĐTS quyết định'
    FROM #kq k
    WHERE k.KQ='TRUNG_TUYEN' AND k.R IS NOT NULL
      AND (k.TCP = 'LAY_CA' OR k.R = (SELECT MAX(w.R) FROM #kq w WHERE w.MaVung=k.MaVung AND w.GioiTinh=k.GioiTinh AND w.KQ='TRUNG_TUYEN' AND w.R IS NOT NULL))
      AND (SELECT COUNT(*) FROM #kq w WHERE w.MaVung=k.MaVung AND w.GioiTinh=k.GioiTinh AND w.KQ='TRUNG_TUYEN' AND w.R IS NOT NULL) > k.ConCho;

    UPDATE v SET KetQua=k.KQ, GhiChuXet=k.Ghi, NguoiSua=@MaND, NgaySua=SYSDATETIME()
    FROM NGUYENVONG v JOIN #kq k ON k.MaHS=v.MaHS AND v.ThuTu=1;

    EXEC sp_GhiNhatKy @MaND, 'APPROVE', 'DIEMCHUAN', @MaDot, N'DU_KIEN', N'DA_DUYET';
    COMMIT;
    SELECT KQ AS KetQua, COUNT(*) AS SoLuong FROM #kq GROUP BY KQ;
END
GO
/* ================= 5. YÊU CẦU HAI NGƯỜI: CÔNG BỐ, BỔ SUNG, XUẤT ================= */
CREATE OR ALTER FUNCTION fn_GiaTriHienTai (@TenBang VARCHAR(50), @Khoa VARCHAR(50))
RETURNS NVARCHAR(100) AS
BEGIN
    DECLARE @a VARCHAR(50), @b VARCHAR(50), @c VARCHAR(50), @d VARCHAR(50), @v NVARCHAR(100), @j NVARCHAR(200);
    SET @j = N'["' + REPLACE(STRING_ESCAPE(@Khoa, 'json'), '|', '","') + N'"]';
    SELECT @a = JSON_VALUE(@j,'$[0]'), @b = JSON_VALUE(@j,'$[1]'), @c = JSON_VALUE(@j,'$[2]'), @d = JSON_VALUE(@j,'$[3]');
    IF @TenBang = 'HOSO'
        SELECT @v = CAST(DiemXetTuyen AS NVARCHAR(20)) FROM NGUYENVONG WHERE MaHS=@a AND ThuTu=1;
    IF @TenBang IN ('DOTTS','CONGBO')
        SELECT @v = TrangThai FROM DOTTS WHERE MaDot=@a;
    IF @TenBang = 'BOSUNG'
        SELECT @v = TrangThai FROM HOSO WHERE MaHS=@a;
    IF @TenBang = 'XUAT'
        SET @v = N'-';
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
    IF @TenBang NOT IN ('HOSO','DOTTS','DIEMTHI','DIEMCHUAN') THROW 50090, N'Bảng không được phép sửa qua yêu cầu này.', 1;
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
/* CN3.5: Ban Thư ký đề nghị công bố, lãnh đạo HĐTS xác nhận */
CREATE OR ALTER PROCEDURE sp_DeNghiCongBo @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @CanCu VARCHAR(50) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'THU_KY', @u OUTPUT;
    IF NOT EXISTS (SELECT 1 FROM DOTTS WHERE MaDot=@MaDot AND TrangThai='XET')
        THROW 50110, N'Chỉ công bố được đợt đang ở trạng thái XET.', 1;
    IF EXISTS (SELECT 1 FROM CHITIEU c LEFT JOIN DIEMCHUAN d ON d.MaDot=c.MaDot AND d.MaVung=c.MaVung AND d.GioiTinh=c.GioiTinh
               WHERE c.MaDot=@MaDot AND ISNULL(d.TrangThai,'')<>'DA_DUYET')
        THROW 50111, N'Còn nhóm chỉ tiêu chưa có điểm chuẩn được duyệt.', 1;
    IF EXISTS (SELECT 1 FROM YEUCAU_THAYDOI WHERE TenBang='CONGBO' AND MaBanGhi=@MaDot AND TrangThai='CHO_DUYET')
        THROW 50112, N'Đã có đề nghị công bố đang chờ duyệt.', 1;
    BEGIN TRAN;
    INSERT YEUCAU_THAYDOI (TenBang,MaBanGhi,GiaTriCu,GiaTriMoi,LyDo,CanCu,NguoiDeXuat)
    VALUES ('CONGBO', @MaDot, 'XET', 'KHOA', N'Công bố kết quả xét tuyển, khóa dữ liệu đợt', @CanCu, @u);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'YEUCAU_THAYDOI', @MaDot, NULL, N'CONGBO'; COMMIT;
END
GO
/* CN4.4: đề nghị gọi một thí sinh dự bị khi nhóm còn chỉ tiêu trống */
CREATE OR ALTER PROCEDURE sp_DeNghiBoSung @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @trong INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'THU_KY', @u OUTPUT;
    IF NOT EXISTS (SELECT 1 FROM HOSO h JOIN DOTTS d ON d.MaDot=h.MaDot WHERE h.MaHS=@MaHS AND h.TrangThai='DU_BI' AND d.TrangThai='KHOA')
        THROW 50113, N'Chỉ gọi bổ sung thí sinh dự bị của đợt đã công bố.', 1;
    IF EXISTS (SELECT 1 FROM YEUCAU_THAYDOI WHERE TenBang='BOSUNG' AND MaBanGhi=@MaHS AND TrangThai='CHO_DUYET')
        THROW 50114, N'Thí sinh đã có đề nghị đang chờ duyệt.', 1;
    SELECT @trong = ConTrong - DangDeNghi FROM vw_BOSUNG_NHOM WHERE MaHS=@MaHS;
    IF ISNULL(@trong,0) <= 0 THROW 50115, N'Nhóm chỉ tiêu của thí sinh không còn chỗ trống.', 1;
    BEGIN TRAN;
    INSERT YEUCAU_THAYDOI (TenBang,MaBanGhi,GiaTriCu,GiaTriMoi,LyDo,NguoiDeXuat)
    VALUES ('BOSUNG', @MaHS, 'DU_BI', 'TRUNG_TUYEN', N'Gọi trúng tuyển bổ sung (chỉ tiêu còn trống)', @u);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'YEUCAU_THAYDOI', @MaHS, NULL, N'BOSUNG'; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_DeNghiXuat @TenDangNhap VARCHAR(50), @SoBanGhi INT, @LyDo NVARCHAR(500) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @g NVARCHAR(20) = CAST(@SoBanGhi AS NVARCHAR(20));
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI,TIEP_NHAN_NH', @u OUTPUT;
    BEGIN TRAN;
    INSERT YEUCAU_THAYDOI (TenBang,MaBanGhi,GiaTriCu,GiaTriMoi,LyDo,NguoiDeXuat) VALUES ('XUAT', @TenDangNhap, N'-', @g, @LyDo, @u);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'YEUCAU_THAYDOI', @TenDangNhap, NULL, N'XUAT'; COMMIT;
END
GO
/* Chỗ trống từng nhóm sau công bố: chỉ tiêu - (trúng tuyển chưa đến + chờ phúc tra + đã nhập học) */
CREATE OR ALTER VIEW vw_BOSUNG_NHOM AS
WITH g AS (
    SELECT h.MaHS, h.MaDot, p.MaVung, t.GioiTinh, h.TrangThai, v.DiemXetTuyen, t.HoTen
    FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS JOIN TINH p ON p.MaTinh=t.MaTinh
    LEFT JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1)
SELECT g.MaHS, g.HoTen, g.MaDot, g.MaVung, g.GioiTinh, g.DiemXetTuyen, c.SoLuong,
    c.SoLuong - (SELECT COUNT(*) FROM g o WHERE o.MaDot=g.MaDot AND o.MaVung=g.MaVung AND o.GioiTinh=g.GioiTinh
                 AND o.TrangThai IN ('TRUNG_TUYEN','CHO_PHUC_TRA','DA_NHAP_HOC')) AS ConTrong,
    (SELECT COUNT(*) FROM YEUCAU_THAYDOI y JOIN g o ON o.MaHS=y.MaBanGhi
     WHERE y.TenBang='BOSUNG' AND y.TrangThai='CHO_DUYET' AND o.MaDot=g.MaDot AND o.MaVung=g.MaVung AND o.GioiTinh=g.GioiTinh) AS DangDeNghi,
    RANK() OVER (PARTITION BY g.MaDot, g.MaVung, g.GioiTinh ORDER BY g.DiemXetTuyen DESC) AS XepHang
FROM g JOIN CHITIEU c ON c.MaDot=g.MaDot AND c.MaVung=g.MaVung AND c.GioiTinh=g.GioiTinh
JOIN DOTTS d ON d.MaDot=g.MaDot AND d.TrangThai='KHOA'
WHERE g.TrangThai='DU_BI';
GO
CREATE OR ALTER PROCEDURE sp_ApDungCongBo @MaDot VARCHAR(10), @TenDangNhap VARCHAR(50) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @MaHS VARCHAR(12), @kq VARCHAR(20);
    IF OBJECT_ID('tempdb..#MoKhoa') IS NULL THROW 50116, N'Chỉ gọi từ quy trình duyệt.', 1;
    DECLARE c CURSOR LOCAL FAST_FORWARD FOR
        SELECT h.MaHS, IIF(v.KetQua='KHONG','KHONG_TRUNG_TUYEN',v.KetQua)
        FROM HOSO h JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1
        WHERE h.MaDot=@MaDot AND h.TrangThai='DU_DK_XET' AND v.KetQua IS NOT NULL AND h.DangXacMinh=0;
    OPEN c; FETCH NEXT FROM c INTO @MaHS, @kq;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC sp_ChuyenTrangThai @MaHS, @kq, @TenDangNhap, N'Công bố kết quả xét tuyển';
        FETCH NEXT FROM c INTO @MaHS, @kq;
    END
    CLOSE c; DEALLOCATE c;
    MERGE KQ_CONGBO AS k
    USING (SELECT h.MaHS, LEFT(t.HoTen, CHARINDEX(N' ', t.HoTen + N' ')) + N'***' AS HoTenChe,
                  IIF(h.TrangThai IN ('CHO_PHUC_TRA','DA_NHAP_HOC','KHONG_NHAP_HOC'), 'TRUNG_TUYEN', h.TrangThai) AS KetQua
           FROM HOSO h JOIN THISINH_CB t ON t.MaTS=h.MaTS
           WHERE h.MaDot=@MaDot AND h.TrangThai IN ('TRUNG_TUYEN','DU_BI','KHONG_TRUNG_TUYEN','CHO_PHUC_TRA','DA_NHAP_HOC','KHONG_NHAP_HOC')) s
    ON k.MaHS = s.MaHS
    WHEN MATCHED THEN UPDATE SET HoTenChe=s.HoTenChe, KetQua=s.KetQua
    WHEN NOT MATCHED THEN INSERT (MaHS,HoTenChe,KetQua) VALUES (s.MaHS,s.HoTenChe,s.KetQua);
    UPDATE DOTTS SET TrangThai='KHOA' WHERE MaDot=@MaDot;
END
GO
CREATE OR ALTER PROCEDURE sp_DuyetThayDoi @TenDangNhap VARCHAR(50), @MaYC VARCHAR(20), @TrangThai VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @u INT, @bang VARCHAR(50), @khoa VARCHAR(50), @cu NVARCHAR(4000), @moi NVARCHAR(4000), @j NVARCHAR(200),
            @a VARCHAR(50), @b VARCHAR(50), @c VARCHAR(50), @d VARCHAR(50), @trong INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM YEUCAU_THAYDOI WHERE MaYC=@MaYC AND NguoiDeXuat=@u)
        THROW 50074, N'Người đề xuất không được tự duyệt.', 1;
    IF @TrangThai NOT IN ('DA_DUYET','TU_CHOI') THROW 50091, N'Giá trị mới không hợp lệ.', 1;
    BEGIN TRAN;
    SELECT @bang=TenBang, @khoa=MaBanGhi, @cu=GiaTriCu, @moi=GiaTriMoi
    FROM YEUCAU_THAYDOI WITH (UPDLOCK) WHERE MaYC=@MaYC AND TrangThai='CHO_DUYET';
    IF @bang IS NULL THROW 50075, N'Yêu cầu đã được xử lý.', 1;
    UPDATE YEUCAU_THAYDOI SET TrangThai=@TrangThai, NguoiDuyet=@u, NgayDuyet=SYSDATETIME() WHERE MaYC=@MaYC;
    IF @TrangThai = 'DA_DUYET'
    BEGIN
        IF ISNULL(dbo.fn_GiaTriHienTai(@bang,@khoa), N'') <> @cu
            THROW 50092, N'Dữ liệu đã thay đổi từ khi đề xuất. Hãy từ chối và lập yêu cầu mới.', 1;
        CREATE TABLE #MoKhoa (x INT);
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
        IF @bang = 'CONGBO'
            EXEC sp_ApDungCongBo @a, @TenDangNhap;
        IF @bang = 'BOSUNG'
        BEGIN
            SELECT @trong = ConTrong FROM vw_BOSUNG_NHOM WHERE MaHS=@a;
            IF ISNULL(@trong,0) <= 0 THROW 50115, N'Nhóm chỉ tiêu của thí sinh không còn chỗ trống.', 1;
            EXEC sp_ChuyenTrangThai @a, 'TRUNG_TUYEN', @TenDangNhap, N'Trúng tuyển bổ sung';
            UPDATE NGUYENVONG SET KetQua='TRUNG_TUYEN', GhiChuXet=N'Trúng tuyển bổ sung', NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@a AND ThuTu=1;
            UPDATE KQ_CONGBO SET KetQua='TRUNG_TUYEN' WHERE MaHS=@a;
        END
        IF @bang IN ('HOSO','DOTTS','DIEMTHI','DIEMCHUAN')
            EXEC sp_GhiNhatKy @u, 'SUA_SAU_KHOA', @bang, @khoa, @cu, @moi;
    END
    EXEC sp_GhiNhatKy @u, 'APPROVE', 'YEUCAU_THAYDOI', @MaYC, @bang, @TrangThai;
    COMMIT;
END
GO
/* ================= 6. XUẤT DỮ LIỆU CÓ KIỂM SOÁT (Bảng 4.5) ================= */
CREATE OR ALTER PROCEDURE sp_KiemTraXuat @TenDangNhap VARCHAR(50), @Loai VARCHAR(10), @SoBanGhi INT, @LyDo NVARCHAR(300) AS
BEGIN SET NOCOUNT ON; DECLARE @u INT, @n VARCHAR(20) = CAST(@SoBanGhi AS VARCHAR(20));
    IF @Loai = 'TOAN_BO' EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    ELSE IF @Loai = 'BANGIAO' EXEC sp_KiemTraNhom @TenDangNhap, 'TIEP_NHAN_NH', @u OUTPUT;
    ELSE THROW 50120, N'Loại xuất không hợp lệ.', 1;
    IF LEN(LTRIM(ISNULL(@LyDo,N''))) < 5 THROW 50121, N'Phải nêu lý do xuất dữ liệu.', 1;
    IF @SoBanGhi > 500 AND NOT EXISTS (SELECT 1 FROM YEUCAU_THAYDOI WHERE TenBang='XUAT' AND MaBanGhi=@TenDangNhap
           AND TrangThai='DA_DUYET' AND NgayDuyet > DATEADD(DAY,-1,SYSDATETIME()) AND TRY_CAST(GiaTriMoi AS INT) >= @SoBanGhi)
        THROW 50122, N'Xuất trên 500 bản ghi cần lãnh đạo HĐTS duyệt (mục 7.4).', 1;
    EXEC sp_GhiNhatKy @u, 'EXPORT', @Loai, @n, NULL, @LyDo;
END
GO
/* ================= 7. PHÂN NGÀNH VÀ BÀN GIAO HỌC VIÊN (CN4.5) =================
   Xét tuyển không theo ngành; sau khi nhập học học viện mới phân ngành cho từng học viên. */
CREATE OR ALTER PROCEDURE sp_PhanNganh @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @MaNganh VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @cu VARCHAR(10), @tt VARCHAR(20);
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    SELECT @tt=TrangThai, @cu=MaNganh FROM HOSO WITH (UPDLOCK) WHERE MaHS=@MaHS;
    IF @tt IS NULL OR @tt <> 'DA_NHAP_HOC' THROW 50131, N'Chỉ phân ngành cho học viên đã nhập học.', 1;
    IF NOT EXISTS (SELECT 1 FROM NGANH WHERE MaNganh=@MaNganh AND HieuLuc=1) THROW 50132, N'Ngành không tồn tại hoặc đã ngừng.', 1;
    IF EXISTS (SELECT 1 FROM BANGIAO_CT WHERE MaHS=@MaHS) THROW 50133, N'Học viên đã bàn giao, không đổi ngành được.', 1;
    BEGIN TRAN;
    UPDATE HOSO SET MaNganh=@MaNganh, NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@MaHS;
    UPDATE HOSO SET MaKiemTra=dbo.fn_MaKiemTraHoSo(@MaHS) WHERE MaHS=@MaHS;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'HOSO', @MaHS, @cu, @MaNganh; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_LapBanGiao @TenDangNhap VARCHAR(50), @DonViNhan NVARCHAR(150), @MaNganh VARCHAR(10) = NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @bg INT, @k VARCHAR(50), @ds NVARCHAR(MAX);
    EXEC sp_KiemTraNhom @TenDangNhap, 'TIEP_NHAN_NH', @u OUTPUT;
    SELECT h.MaHS INTO #ds FROM HOSO h
    WHERE h.TrangThai='DA_NHAP_HOC' AND h.MaNganh IS NOT NULL AND (@MaNganh IS NULL OR h.MaNganh=@MaNganh)
      AND NOT EXISTS (SELECT 1 FROM BANGIAO_CT c WHERE c.MaHS=h.MaHS);
    IF NOT EXISTS (SELECT 1 FROM #ds) THROW 50130, N'Không còn học viên đã nhập học, đã phân ngành mà chưa bàn giao.', 1;
    SELECT @ds = STRING_AGG(MaHS, ',') WITHIN GROUP (ORDER BY MaHS) FROM #ds;
    BEGIN TRAN;
    INSERT BANGIAO_HV (DonViNhan, MaNganh, NguoiLap, MaBam) VALUES (@DonViNhan, @MaNganh, @u, dbo.fn_BamKhoa(CONCAT(@DonViNhan, N'|', @ds)));
    SET @bg = SCOPE_IDENTITY(); SET @k = CAST(@bg AS VARCHAR(20));
    INSERT BANGIAO_CT (MaBG, MaHS) SELECT @bg, MaHS FROM #ds;
    EXEC sp_GhiNhatKy @u, 'INSERT', 'BANGIAO_HV', @k, NULL, @ds; COMMIT;
END
GO
/* ================= 8. NHẬN TỆP, ĐỐI CHIẾU, TÍNH ĐIỂM (CN3.1–3.3, KS03) ================= */
CREATE OR ALTER PROCEDURE sp_NapTep @TenDangNhap VARCHAR(50), @Loai VARCHAR(10), @TenTep NVARCHAR(200), @MaBam CHAR(64),
    @SoBanGhi INT, @TongDiem DECIMAL(10,2) = NULL, @DuLieu NVARCHAR(MAX) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @lan INT, @k VARCHAR(50);
    EXEC sp_KiemTraNhom @TenDangNhap, 'XU_LY_DIEM', @u OUTPUT;
    IF (SELECT COUNT(*) FROM OPENJSON(@DuLieu)) <> @SoBanGhi THROW 50140, N'E-DT-02: Số bản ghi không khớp biên bản.', 1;
    IF @Loai = 'DIEM' AND (SELECT SUM(CAST(JSON_VALUE(value,'$.diem') AS DECIMAL(10,2))) FROM OPENJSON(@DuLieu)) <> @TongDiem
        THROW 50141, N'E-DT-02: Tổng điểm không khớp biên bản.', 1;
    BEGIN TRAN;
    INSERT LANNHAP_TEP (Loai, TenTep, SoBanGhi, TongDiem, MaBam, NguoiNhap) VALUES (@Loai, @TenTep, @SoBanGhi, @TongDiem, @MaBam, @u);
    SET @lan = SCOPE_IDENTITY(); SET @k = CAST(@lan AS VARCHAR(20));
    IF @Loai = 'DIEM'
        INSERT TAM_DIEMTHI (MaLan, Dong, SoCCCD_Bam, MaMon, NamThi, Diem)
        SELECT @lan, CAST([key] AS INT) + 1, dbo.fn_BamKhoa(JSON_VALUE(value,'$.cccd')), JSON_VALUE(value,'$.mon'),
               CAST(JSON_VALUE(value,'$.nam') AS SMALLINT), CAST(JSON_VALUE(value,'$.diem') AS DECIMAL(4,2))
        FROM OPENJSON(@DuLieu);
    ELSE
        INSERT TAM_NGUYENVONG (MaLan, Dong, SoCCCD_Bam, MaDot, ThuTu, MaToHop)
        SELECT @lan, CAST([key] AS INT) + 1, dbo.fn_BamKhoa(JSON_VALUE(value,'$.cccd')), JSON_VALUE(value,'$.dot'),
               CAST(JSON_VALUE(value,'$.thuTu') AS TINYINT), JSON_VALUE(value,'$.toHop')
        FROM OPENJSON(@DuLieu);
    EXEC sp_GhiNhatKy @u, 'IMPORT', 'LANNHAP_TEP', @k, NULL, @MaBam; COMMIT;
    SELECT @lan AS MaLan;
END
GO
/* Mục 2.3 d - Đối chiếu hồ sơ sơ tuyển; nạp điểm vào DIEMTHI */
CREATE OR ALTER PROCEDURE sp_DoiChieu @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @MaHS VARCHAR(12);
    EXEC sp_KiemTraNhom @TenDangNhap, 'XU_LY_DIEM', @u OUTPUT;
    IF NOT EXISTS (SELECT 1 FROM DOTTS WHERE MaDot=@MaDot AND TrangThai='MO')
        THROW 50100, N'Đợt tuyển sinh đã khóa, không đối chiếu được.', 1;
    BEGIN TRAN;
    /* Điểm thi */
    UPDATE x SET KetQua = IIF(b.MaTS IS NULL, N'Không tìm thấy thí sinh', IIF(m.MaMon IS NULL, N'Sai mã môn', N'Đã nạp'))
    FROM TAM_DIEMTHI x LEFT JOIN THISINH_BM b ON b.SoCCCD_Bam=x.SoCCCD_Bam LEFT JOIN MONTHI m ON m.MaMon=x.MaMon
    WHERE x.KetQua IS NULL;
    MERGE DIEMTHI AS d
    USING (SELECT b.MaTS, x.MaMon, x.NamThi, MAX(x.Diem) AS Diem FROM TAM_DIEMTHI x JOIN THISINH_BM b ON b.SoCCCD_Bam=x.SoCCCD_Bam
           JOIN HOSO h ON h.MaTS=b.MaTS AND h.MaDot=@MaDot
           WHERE x.KetQua=N'Đã nạp' AND x.MaLan=(SELECT MAX(MaLan) FROM TAM_DIEMTHI y WHERE y.SoCCCD_Bam=x.SoCCCD_Bam AND y.MaMon=x.MaMon)
           GROUP BY b.MaTS, x.MaMon, x.NamThi) s
    ON d.MaTS=s.MaTS AND d.MaMon=s.MaMon AND d.NamThi=s.NamThi
    WHEN MATCHED THEN UPDATE SET Diem=s.Diem
    WHEN NOT MATCHED THEN INSERT (MaTS,MaMon,NamThi,Diem) VALUES (s.MaTS,s.MaMon,s.NamThi,s.Diem);
    /* Nguyện vọng */
    UPDATE x SET MaHS = h.MaHS,
        KetQua = CASE WHEN h.MaHS IS NULL THEN N'Có NV – chưa sơ tuyển'
                      WHEN h.TrangThai NOT IN ('HOP_LE','DU_DK_XET') THEN N'Hồ sơ chưa hợp lệ'
                      WHEN NOT EXISTS (SELECT 1 FROM TOHOP n WHERE n.MaToHop=x.MaToHop) THEN N'Sai tổ hợp'
                      ELSE N'Hợp lệ' END
    FROM TAM_NGUYENVONG x
    LEFT JOIN THISINH_BM b ON b.SoCCCD_Bam=x.SoCCCD_Bam
    LEFT JOIN HOSO h ON h.MaTS=b.MaTS AND h.MaDot=x.MaDot
    WHERE x.MaDot=@MaDot AND x.KetQua IS NULL;
    MERGE NGUYENVONG AS v
    USING (SELECT MaHS, ThuTu, MaToHop FROM TAM_NGUYENVONG x
           WHERE MaDot=@MaDot AND KetQua=N'Hợp lệ'
             AND MaLan=(SELECT MAX(MaLan) FROM TAM_NGUYENVONG y WHERE y.MaHS=x.MaHS AND y.ThuTu=x.ThuTu AND y.KetQua=N'Hợp lệ')) s
    ON v.MaHS=s.MaHS AND v.ThuTu=s.ThuTu
    WHEN MATCHED THEN UPDATE SET MaToHop=s.MaToHop, NguoiSua=@u, NgaySua=SYSDATETIME()
    WHEN NOT MATCHED THEN INSERT (MaHS,ThuTu,MaToHop,NguoiTao) VALUES (s.MaHS,s.ThuTu,s.MaToHop,@u);
    DECLARE c CURSOR LOCAL FAST_FORWARD FOR
        SELECT DISTINCT x.MaHS FROM TAM_NGUYENVONG x JOIN HOSO h ON h.MaHS=x.MaHS
        WHERE x.MaDot=@MaDot AND x.KetQua=N'Hợp lệ' AND h.TrangThai='HOP_LE';
    OPEN c; FETCH NEXT FROM c INTO @MaHS;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC sp_ChuyenTrangThai @MaHS, 'DU_DK_XET', @TenDangNhap, N'Đối chiếu nguyện vọng hợp lệ';
        FETCH NEXT FROM c INTO @MaHS;
    END
    CLOSE c; DEALLOCATE c;
    EXEC sp_GhiNhatKy @u, 'RUN', 'DOICHIEU', @MaDot; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_TinhDiemXetTuyen @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @NamThi SMALLINT = NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @tt VARCHAR(20), @dxt DECIMAL(5,2), @g NVARCHAR(50);
    EXEC sp_KiemTraNhom @TenDangNhap, 'XU_LY_DIEM', @u OUTPUT;
    BEGIN TRAN;
    SELECT @tt=TrangThai FROM HOSO WITH (UPDLOCK) WHERE MaHS=@MaHS;
    IF @tt IS NULL OR @tt NOT IN ('DA_NHAN','HOP_LE','CHO_BO_SUNG','DU_DK_XET')
        THROW 50093, N'Hồ sơ đã khóa. Hãy lập yêu cầu thay đổi.', 1;
    SET @dxt = dbo.fn_TinhDXT(@MaHS);
    IF @dxt IS NULL THROW 50094, N'Chưa nhập đủ điểm các môn của tổ hợp (năm thi của đợt).', 1;
    UPDATE NGUYENVONG SET DiemXetTuyen=@dxt, NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@MaHS AND ThuTu=1;
    SET @g = CAST(@dxt AS NVARCHAR(20));
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'NGUYENVONG', @MaHS, NULL, @g; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_TinhDiemLo @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @n INT, @g NVARCHAR(50);
    EXEC sp_KiemTraNhom @TenDangNhap, 'XU_LY_DIEM', @u OUTPUT;
    IF NOT EXISTS (SELECT 1 FROM DOTTS WHERE MaDot=@MaDot AND TrangThai='MO')
        THROW 50100, N'Đợt tuyển sinh đã khóa.', 1;
    BEGIN TRAN;
    UPDATE v SET DiemXetTuyen = dbo.fn_TinhDXT(h.MaHS), NguoiSua=@u, NgaySua=SYSDATETIME()
    FROM NGUYENVONG v JOIN HOSO h ON h.MaHS=v.MaHS
    WHERE h.MaDot=@MaDot AND h.TrangThai IN ('DA_NHAN','HOP_LE','CHO_BO_SUNG','DU_DK_XET')
      AND dbo.fn_TinhDXT(h.MaHS) IS NOT NULL;
    SET @n = @@ROWCOUNT; SET @g = CONCAT(@n, N' nguyện vọng');
    EXEC sp_GhiNhatKy @u, 'RUN', 'NGUYENVONG', @MaDot, NULL, @g; COMMIT;
END
GO
/* ================= 9. DANH MỤC (mục 4.4.1) ================= */
CREATE OR ALTER PROCEDURE sp_NgungNganh @TenDangNhap VARCHAR(50), @MaNganh VARCHAR(10), @HieuLuc VARCHAR(1) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    BEGIN TRAN; UPDATE NGANH SET HieuLuc=@HieuLuc WHERE MaNganh=@MaNganh;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'NGANH', @MaNganh, NULL, @HieuLuc; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_LuuToHop @TenDangNhap VARCHAR(50), @MaToHop CHAR(3), @TenToHop NVARCHAR(100),
    @Mon1 VARCHAR(5), @Mon2 VARCHAR(5), @Mon3 VARCHAR(5) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF @Mon1 IN (@Mon2,@Mon3) OR @Mon2=@Mon3 THROW 50152, N'Ba môn phải khác nhau.', 1;
    IF EXISTS (SELECT 1 FROM HOSO WHERE MaToHop=@MaToHop)
       AND EXISTS (SELECT MaMon FROM TOHOP_MON WHERE MaToHop=@MaToHop EXCEPT SELECT v FROM (VALUES (@Mon1),(@Mon2),(@Mon3)) m(v))
        THROW 50153, N'Tổ hợp đã có hồ sơ, không đổi được môn.', 1;
    BEGIN TRAN;
    UPDATE TOHOP SET TenToHop=@TenToHop WHERE MaToHop=@MaToHop;
    IF @@ROWCOUNT = 0 INSERT TOHOP VALUES (@MaToHop, @TenToHop);
    DELETE TOHOP_MON WHERE MaToHop=@MaToHop;
    INSERT TOHOP_MON SELECT @MaToHop, v FROM (VALUES (@Mon1),(@Mon2),(@Mon3)) m(v);
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'TOHOP', @MaToHop, NULL, @TenToHop; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_LuuMonThi @TenDangNhap VARCHAR(50), @MaMon VARCHAR(5), @TenMon NVARCHAR(50) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    BEGIN TRAN;
    UPDATE MONTHI SET TenMon=@TenMon WHERE MaMon=@MaMon;
    IF @@ROWCOUNT = 0 INSERT MONTHI VALUES (UPPER(@MaMon), @TenMon);
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'MONTHI', @MaMon, NULL, @TenMon; COMMIT;
END
GO
/* Loai: DT (đối tượng), KV (khu vực), TS (tham số) */
CREATE OR ALTER PROCEDURE sp_LuuUuTien @TenDangNhap VARCHAR(50), @Loai VARCHAR(2), @Ma VARCHAR(20), @Ten NVARCHAR(200), @GiaTri DECIMAL(8,2) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @g NVARCHAR(20)=CAST(@GiaTri AS NVARCHAR(20));
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF @GiaTri < 0 OR (@Loai IN ('DT','KV') AND @GiaTri > 9.99) THROW 50154, N'Giá trị không hợp lệ.', 1;
    BEGIN TRAN;
    IF @Loai='DT' BEGIN UPDATE DOITUONG_UT SET TenDT=@Ten, DiemUT=@GiaTri WHERE MaDT=@Ma; IF @@ROWCOUNT=0 INSERT DOITUONG_UT VALUES (@Ma,@Ten,@GiaTri); END
    ELSE IF @Loai='KV' BEGIN UPDATE KHUVUC_UT SET TenKV=@Ten, DiemUT=@GiaTri WHERE MaKV=@Ma; IF @@ROWCOUNT=0 INSERT KHUVUC_UT VALUES (@Ma,@Ten,@GiaTri); END
    ELSE IF @Loai='TS' AND @Ma='NGUONG_UT' UPDATE THAMSO_XT SET GiaTri=@GiaTri WHERE MaThamSo=@Ma;
    ELSE THROW 50155, N'Loại danh mục không hợp lệ.', 1;
    EXEC sp_GhiNhatKy @u, 'UPDATE', @Loai, @Ma, NULL, @g; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_LuuTinh @TenDangNhap VARCHAR(50), @MaTinh CHAR(2), @TenTinh NVARCHAR(50), @MaVung CHAR(2) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    IF EXISTS (SELECT 1 FROM TINH WHERE MaTinh=@MaTinh AND MaVung<>@MaVung)
       AND EXISTS (SELECT 1 FROM THISINH_CB t JOIN HOSO h ON h.MaTS=t.MaTS WHERE t.MaTinh=@MaTinh)
        THROW 50156, N'Tỉnh đã có thí sinh, không đổi được vùng.', 1;
    BEGIN TRAN;
    UPDATE TINH SET TenTinh=@TenTinh, MaVung=@MaVung WHERE MaTinh=@MaTinh;
    IF @@ROWCOUNT = 0 INSERT TINH VALUES (@MaTinh, @TenTinh, @MaVung);
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'TINH', @MaTinh, NULL, @TenTinh; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_LuuMoc @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @MaMoc VARCHAR(10), @TenMoc NVARCHAR(100),
    @NgayKeHoach DATE, @SoLuongKeHoach INT = NULL, @BoPhanPhuTrach NVARCHAR(100) = NULL AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @k VARCHAR(50)=CONCAT(@MaDot,'-',@MaMoc);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    BEGIN TRAN;
    UPDATE KEHOACH_MOC SET TenMoc=@TenMoc, NgayKeHoach=@NgayKeHoach, SoLuongKeHoach=@SoLuongKeHoach, BoPhanPhuTrach=@BoPhanPhuTrach
    WHERE MaDot=@MaDot AND MaMoc=@MaMoc;
    IF @@ROWCOUNT = 0 INSERT KEHOACH_MOC VALUES (@MaDot, UPPER(@MaMoc), @TenMoc, @NgayKeHoach, @SoLuongKeHoach, @BoPhanPhuTrach);
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'KEHOACH_MOC', @k, NULL, @TenMoc; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_XoaMoc @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @MaMoc VARCHAR(10) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @k VARCHAR(50)=CONCAT(@MaDot,'-',@MaMoc);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @u OUTPUT;
    BEGIN TRAN; DELETE KEHOACH_MOC WHERE MaDot=@MaDot AND MaMoc=@MaMoc;
    IF @@ROWCOUNT = 0 THROW 50157, N'Đợt này không có mốc đó.', 1;
    EXEC sp_GhiNhatKy @u, 'DELETE', 'KEHOACH_MOC', @k; COMMIT;
END
GO
/* Nhập học quá hạn (mục 2.3 d, CN4.2): phải ghi căn cứ quyết định của HĐTS */
CREATE OR ALTER PROCEDURE sp_CapNhatNhapHoc
    @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @KQDoiChieu VARCHAR(10) = NULL,
    @KQThamTra VARCHAR(10) = NULL, @KQPhucTra VARCHAR(10) = NULL, @KhongDen BIT = 0, @GhiChu NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @TT VARCHAR(20), @NH VARCHAR(20), @Dich VARCHAR(20), @LyDo NVARCHAR(300), @Han DATE;
    EXEC sp_KiemTraQuyen @TenDangNhap, 'CN4.2', @MaND OUTPUT;
    BEGIN TRAN;
    SELECT @TT = h.TrangThai, @Han = m.NgayKeHoach FROM HOSO h WITH (UPDLOCK)
    LEFT JOIN KEHOACH_MOC m ON m.MaDot = h.MaDot AND m.MaMoc = 'NHAP_HOC' WHERE h.MaHS=@MaHS;
    IF @TT IS NULL OR @TT NOT IN ('TRUNG_TUYEN','CHO_PHUC_TRA')
        THROW 50040, N'Hồ sơ không ở trạng thái chờ nhập học.', 1;
    IF @TT = 'TRUNG_TUYEN' AND @KhongDen = 0 AND @KQDoiChieu IS NOT NULL AND @Han IS NOT NULL
       AND CAST(SYSDATETIME() AS DATE) > @Han AND LEN(LTRIM(ISNULL(@GhiChu, N''))) < 5
        THROW 50041, N'Quá hạn nhập học – cần HĐTS quyết định. Ghi số quyết định vào ô ghi chú rồi lưu lại.', 1;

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
/* ================= 10. CẢNH BÁO (mục 4.2.4) ================= */
CREATE OR ALTER PROCEDURE sp_DanhSachCanhBao @TenDangNhap VARCHAR(50) AS
BEGIN SET NOCOUNT ON; DECLARE @u INT;
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,QUAN_TRI', @u OUTPUT;
    CREATE TABLE #dut (MaNK BIGINT, ThoiGian DATETIME2, HanhDong VARCHAR(20) COLLATE DATABASE_DEFAULT,
        TenBang VARCHAR(50) COLLATE DATABASE_DEFAULT, MaBanGhi VARCHAR(50) COLLATE DATABASE_DEFAULT);
    INSERT #dut EXEC sp_KiemTraNhatKy;
    SELECT TOP 300 c.Muc, c.Loai, CONVERT(CHAR(16), c.ThoiDiem, 120) AS ThoiDiem, ISNULL(n.HoTen, N'') AS NguoiDung, c.ChiTiet
    FROM (
        SELECT N'Cao' AS Muc, N'Chuỗi băm nhật ký không khớp' AS Loai, ThoiGian AS ThoiDiem, NULL AS MaND,
               CONCAT(N'Dòng NK', MaNK, N': ', HanhDong, N' ', TenBang, N' ', MaBanGhi) AS ChiTiet FROM #dut
        UNION ALL
        SELECT N'Cao', N'Sửa dữ liệu sau thời điểm khóa', ThoiGian, MaND, CONCAT(TenBang, N' ', MaBanGhi, N': ', GiaTriCu, N' → ', GiaTriMoi)
        FROM NHATKY WHERE HanhDong = 'SUA_SAU_KHOA'
        UNION ALL
        SELECT N'Cao', N'Xuất trên 500 bản ghi có định danh', ThoiGian, MaND, CONCAT(MaBanGhi, N' bản ghi; lý do: ', GiaTriMoi)
        FROM NHATKY WHERE HanhDong = 'EXPORT' AND TRY_CAST(MaBanGhi AS INT) > 500
        UNION ALL
        SELECT N'Trung bình', N'Đăng nhập ngoài giờ hành chính', ThoiGian, MaND, CONCAT(N'IP ', DiaChiIP)
        FROM NHATKY WHERE HanhDong = 'LOGIN'
          AND (DATEPART(HOUR, ThoiGian) NOT BETWEEN 7 AND 17 OR DATEDIFF(DAY, '19000101', ThoiGian) % 7 IN (5, 6))
        UNION ALL
        SELECT N'Trung bình', N'Tài khoản bị khóa do nhập sai mật khẩu', MAX(ThoiGian), MaND, CONCAT(COUNT(*), N' lần sai trong ngày ', CONVERT(CHAR(10), CAST(ThoiGian AS DATE), 23))
        FROM NHATKY WHERE HanhDong = 'LOGIN_FAIL' GROUP BY MaND, CAST(ThoiGian AS DATE) HAVING COUNT(*) >= 5
    ) c LEFT JOIN NGUOIDUNG n ON n.MaND = c.MaND
    ORDER BY c.ThoiDiem DESC;
END
GO
/* ================= 11. CỔNG TRA CỨU (KS07): chỉ đọc bản sao đã công bố ================= */
CREATE OR ALTER PROCEDURE sp_TraCuuKetQua @MaHS VARCHAR(12) AS
BEGIN SET NOCOUNT ON;
    SELECT MaHS, HoTenChe, KetQua FROM KQ_CONGBO WHERE MaHS = @MaHS;
END
GO
/* ================= 12. ISR TỰ ĐỘNG (mục 5.10.1) ================= */
CREATE OR ALTER PROCEDURE sp_ChayQuyTac @TenDangNhap VARCHAR(50) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @n INT = 0, @g NVARCHAR(50);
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
    SET @n += @@ROWCOUNT;
    /* I04: hồ sơ được nêu trong tin báo */
    INSERT DAUHIEU_NGHIVAN (MaHS, MaQT, MaTin, GiaTriDo)
    SELECT t.MaHS, q.MaQT, MAX(t.MaTin), COUNT(*)
    FROM QUYTAC_DAUHIEU q JOIN TINBAO t ON t.MaHS IS NOT NULL
    WHERE q.MaQT='I04' AND q.HieuLuc=1 AND NOT EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN d WHERE d.MaHS=t.MaHS AND d.MaQT=q.MaQT)
    GROUP BY t.MaHS, q.MaQT;
    SET @n += @@ROWCOUNT;
    /* I05: điểm xét tuyển lệch điểm tính từ điểm thi */
    INSERT DAUHIEU_NGHIVAN (MaHS, MaQT, GiaTriDo)
    SELECT h.MaHS, q.MaQT, ABS(v.DiemXetTuyen - x.D)
    FROM QUYTAC_DAUHIEU q CROSS JOIN HOSO h
    JOIN NGUYENVONG v ON v.MaHS=h.MaHS AND v.ThuTu=1
    CROSS APPLY (SELECT dbo.fn_TinhDXT(h.MaHS) AS D) x
    WHERE q.MaQT='I05' AND q.HieuLuc=1 AND x.D IS NOT NULL AND ABS(v.DiemXetTuyen - x.D) > ISNULL(q.NguongCanhBao, 1)
      AND NOT EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN d WHERE d.MaHS=h.MaHS AND d.MaQT=q.MaQT);
    SET @n += @@ROWCOUNT;
    /* I06: đơn vị có tỷ lệ trả lại cao (ghi theo đơn vị, không tính vào điểm rủi ro từng hồ sơ) */
    INSERT DAUHIEU_NGHIVAN (MaDV, MaQT, GiaTriDo)
    SELECT s.MaDV, q.MaQT, s.TyLe
    FROM QUYTAC_DAUHIEU q
    JOIN (SELECT MaDV, CAST(100.0 * SUM(IIF(TrangThai='TRA_LAI',1,0)) / COUNT(*) AS DECIMAL(10,2)) AS TyLe
          FROM HOSO GROUP BY MaDV HAVING COUNT(*) >= 5) s ON s.TyLe >= ISNULL(q.NguongCanhBao, 30)
    WHERE q.MaQT='I06' AND q.HieuLuc=1
      AND NOT EXISTS (SELECT 1 FROM DAUHIEU_NGHIVAN d WHERE d.MaDV=s.MaDV AND d.MaHS IS NULL AND d.MaQT=q.MaQT AND d.TrangThai<>'LOAI_TRU');
    SET @n += @@ROWCOUNT;
    SET @g = CONCAT(@n, N' dấu hiệu mới');
    EXEC sp_GhiNhatKy @u, 'RUN', 'DAUHIEU_NGHIVAN', NULL, NULL, @g; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_SinhBanTin @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @KyBaoCao NVARCHAR(20) AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @a NVARCHAR(MAX), @b NVARCHAR(MAX), @c NVARCHAR(MAX), @d NVARCHAR(MAX), @nd NVARCHAR(4000);
    EXEC sp_KiemTraNhom @TenDangNhap, 'LANH_DAO,TIEP_NHAN_NH', @u OUTPUT;
    SELECT @a = STRING_AGG(CONCAT(Loai, N': ', SoLuong), N'; ') FROM (
        SELECT q.LoaiDauHieu AS Loai, COUNT(*) AS SoLuong FROM DAUHIEU_NGHIVAN d JOIN QUYTAC_DAUHIEU q ON q.MaQT=d.MaQT
        LEFT JOIN HOSO h ON h.MaHS=d.MaHS WHERE h.MaDot=@MaDot OR d.MaHS IS NULL GROUP BY q.LoaiDauHieu) x;
    SELECT @b = STRING_AGG(CONCAT(TenDV, N': ', SoLuong), N'; ') FROM (
        SELECT v.TenDV, COUNT(*) AS SoLuong FROM DAUHIEU_NGHIVAN d LEFT JOIN HOSO h ON h.MaHS=d.MaHS
        JOIN DONVI_ST v ON v.MaDV=ISNULL(h.MaDV, d.MaDV) WHERE h.MaDot=@MaDot OR d.MaHS IS NULL GROUP BY v.TenDV) x;
    SELECT @c = STRING_AGG(CONCAT(MaHS, N' (', DiemRuiRo, N')'), N', ') WITHIN GROUP (ORDER BY DiemRuiRo DESC)
    FROM HOSO WHERE MaDot=@MaDot AND DiemRuiRo >= 0.6;
    SELECT @d = STRING_AGG(CONCAT(v.TenDV, N': hợp lệ ', x.HopLe, N'/', x.Tong, N', trả lại ', x.TraLai), N'; ') FROM (
        SELECT MaDV, COUNT(*) AS Tong, SUM(IIF(TrangThai='TRA_LAI',1,0)) AS TraLai,
               SUM(IIF(TrangThai NOT IN ('DA_NHAN','CHO_BO_SUNG','TRA_LAI'),1,0)) AS HopLe
        FROM HOSO WHERE MaDot=@MaDot GROUP BY MaDV) x JOIN DONVI_ST v ON v.MaDV=x.MaDV;
    SET @nd = LEFT(CONCAT(N'1. Dấu hiệu theo loại: ', ISNULL(@a, N'không có'), N'. 2. Theo đơn vị gửi: ', ISNULL(@b, N'không có'),
        N'. 3. Hồ sơ đề nghị trinh sát (rủi ro ≥ 0,6): ', ISNULL(@c, N'không có'), N'. 4. Chất lượng nguồn: ', ISNULL(@d, N'chưa có hồ sơ'), N'.'), 4000);
    BEGIN TRAN;
    INSERT BANTIN_TB (MaDot,KyBaoCao,NgayLap,NoiDungTomTat,DoMat,NguoiLap) VALUES (@MaDot,@KyBaoCao,CAST(SYSDATETIME() AS DATE),@nd,'MAT',@u);
    EXEC sp_GhiNhatKy @u, 'INSERT', 'BANTIN_TB', @MaDot, NULL, @KyBaoCao; COMMIT;
END
GO
/* Quản trị chỉ được khóa đợt để xét tuyển (MO -> XET). Mở khóa, công bố phải qua yêu cầu hai người. */
CREATE OR ALTER PROCEDURE sp_CapNhatDotTS @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @TrangThai VARCHAR(10) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Cu VARCHAR(10);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    SELECT @Cu = TrangThai FROM DOTTS WHERE MaDot = @MaDot;
    IF @Cu IS NULL THROW 50052, N'Không tìm thấy đợt tuyển sinh.', 1;
    IF NOT (@Cu = 'MO' AND @TrangThai = 'XET')
        THROW 50053, N'Chỉ được khóa đợt đang mở để xét tuyển. Mở khóa phải lập yêu cầu thay đổi; khóa hẳn thực hiện khi công bố.', 1;
    BEGIN TRAN;
    UPDATE DOTTS SET TrangThai = @TrangThai WHERE MaDot = @MaDot;
    EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'DOTTS', @MaDot, @Cu, @TrangThai;
    COMMIT;
END
GO
/* ================= QUYỀN ================= */
DECLARE @s NVARCHAR(MAX) = (SELECT STRING_AGG(CAST(N'GRANT EXECUTE ON ' + QUOTENAME(name) + N' TO r_UngDung;' AS NVARCHAR(MAX)), N'')
    FROM sys.procedures WHERE name IN ('sp_GhiNhatKyApp','sp_CapNhatDotTS','sp_ChuyenTrangThai','sp_DangNhap','sp_DuyetDiemChuan','sp_DeXuatThayDoi',
    'sp_DeNghiCongBo','sp_DeNghiBoSung','sp_DeNghiXuat','sp_DuyetThayDoi','sp_KiemTraXuat','sp_LapBanGiao','sp_NapTep','sp_DoiChieu',
    'sp_TinhDiemXetTuyen','sp_TinhDiemLo','sp_NgungNganh','sp_PhanNganh','sp_LuuToHop','sp_LuuMonThi','sp_LuuUuTien',
    'sp_LuuTinh','sp_LuuMoc','sp_XoaMoc','sp_CapNhatNhapHoc','sp_DanhSachCanhBao','sp_TraCuuKetQua','sp_ChayQuyTac','sp_SinhBanTin'));
EXEC (@s);
GO
PRINT N'Đã bổ sung chức năng theo báo cáo.';
GO
