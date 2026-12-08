/* =====================================================================
   09 – Điểm thi chỉ lấy từ hệ thống đào tạo (tệp do Ban TSQS tỉnh gửi).
   - Lúc tiếp nhận hồ sơ (Ban CHQS / Ban TSQS gửi) chưa có điểm:
     sp_TiepNhanHoSo nhận @DiemXetTuyen = NULL (đã cho phép từ 02).
   - Ban Thư ký sửa hồ sơ không được sửa điểm (sp_SuaHoSo giữ nguyên điểm).
   - Không cho khóa đợt nếu còn hồ sơ "Đủ điều kiện xét" chưa có điểm.
   Chạy sau 08. Chạy lại nhiều lần không lỗi.
   ===================================================================== */
USE TuyenSinhQS;
GO
CREATE OR ALTER PROCEDURE sp_SuaHoSo @TenDangNhap VARCHAR(50), @MaHS VARCHAR(12), @HoTen NVARCHAR(100), @NgaySinh DATE,
    @SoCongVan VARCHAR(30), @DiemXetTuyen DECIMAL(5,2) = NULL /* bỏ qua: điểm chỉ lấy từ tệp điểm */ AS
BEGIN SET NOCOUNT ON; SET XACT_ABORT ON; DECLARE @u INT, @tt VARCHAR(20), @ts BIGINT, @cu NVARCHAR(300), @moi NVARCHAR(300);
    EXEC sp_KiemTraNhom @TenDangNhap, 'THU_KY', @u OUTPUT;
    BEGIN TRAN;
    SELECT @tt=h.TrangThai, @ts=h.MaTS, @cu=CONCAT_WS(N'; ', t.HoTen, CONVERT(CHAR(10),t.NgaySinh,23), h.SoCongVan)
    FROM HOSO h WITH (UPDLOCK) JOIN THISINH_CB t ON t.MaTS=h.MaTS WHERE h.MaHS=@MaHS;
    IF @tt IS NULL OR @tt NOT IN ('DA_NHAN','HOP_LE','CHO_BO_SUNG')
        THROW 50068, N'Hồ sơ đã khóa. Hãy lập yêu cầu thay đổi (mục 3.5).', 1;
    IF LEN(LTRIM(@HoTen)) < 3 THROW 50069, N'Họ tên không hợp lệ.', 1;
    SET @moi=CONCAT_WS(N'; ', @HoTen, CONVERT(CHAR(10),@NgaySinh,23), @SoCongVan);
    UPDATE THISINH_CB SET HoTen=@HoTen, NgaySinh=@NgaySinh WHERE MaTS=@ts;
    UPDATE HOSO SET SoCongVan=@SoCongVan, NguoiSua=@u, NgaySua=SYSDATETIME() WHERE MaHS=@MaHS;
    UPDATE HOSO SET MaKiemTra=dbo.fn_MaKiemTraHoSo(@MaHS) WHERE MaHS=@MaHS;
    EXEC sp_GhiNhatKy @u, 'UPDATE', 'HOSO', @MaHS, @cu, @moi; COMMIT;
END
GO
CREATE OR ALTER PROCEDURE sp_CapNhatDotTS @TenDangNhap VARCHAR(50), @MaDot VARCHAR(10), @TrangThai VARCHAR(10) AS
BEGIN
    SET NOCOUNT ON; SET XACT_ABORT ON;
    DECLARE @MaND INT, @Cu VARCHAR(10), @n INT, @msg NVARCHAR(300);
    EXEC sp_KiemTraNhom @TenDangNhap, 'QUAN_TRI', @MaND OUTPUT;
    SELECT @Cu = TrangThai FROM DOTTS WHERE MaDot = @MaDot;
    IF @Cu IS NULL THROW 50052, N'Không tìm thấy đợt tuyển sinh.', 1;
    IF NOT (@Cu = 'MO' AND @TrangThai = 'XET')
        THROW 50053, N'Chỉ được khóa đợt đang mở để xét tuyển. Mở khóa phải lập yêu cầu thay đổi; khóa hẳn thực hiện khi công bố.', 1;
    SELECT @n = COUNT(*) FROM HOSO h LEFT JOIN NGUYENVONG v ON v.MaHS = h.MaHS AND v.ThuTu = 1
    WHERE h.MaDot = @MaDot AND h.TrangThai = 'DU_DK_XET' AND v.DiemXetTuyen IS NULL;
    IF @n > 0
    BEGIN
        SET @msg = CONCAT(N'Còn ', @n, N' hồ sơ đủ điều kiện xét chưa có điểm. Tổ xử lý điểm cần nạp tệp điểm và chạy "Tính điểm theo lô" trước khi khóa.');
        THROW 50054, @msg, 1;
    END
    BEGIN TRAN;
    UPDATE DOTTS SET TrangThai = @TrangThai WHERE MaDot = @MaDot;
    EXEC sp_GhiNhatKy @MaND, 'UPDATE', 'DOTTS', @MaDot, @Cu, @TrangThai;
    COMMIT;
END
GO
GRANT EXECUTE ON sp_SuaHoSo TO r_UngDung;
GRANT EXECUTE ON sp_CapNhatDotTS TO r_UngDung;
GO
