# NsN_XMLcheck

**NsN_XMLcheck** là công cụ web độc lập của **Nguyễn Sơn Nam (Nsnnam)** để đọc file XML hồ sơ chứa 15 bảng, giải mã `NOIDUNGFILE` theo Base64, lấy các dòng `CHI_TIET_DVKT` của XML3, kiểm tra cảnh báo thời lượng (thời gian tối thiểu & tối đa) theo `MA_NHOM`, cảnh báo thông tin thầu `TT_THAU` trên XML2 và XML3, cảnh báo mã bệnh không được quỹ BHYT chi trả (`Z00.0`, `Z30.1` KHHGĐ), hỗ trợ xem hồ sơ 15 bảng XML (XML1–XML15) của từng bệnh nhân, hovercard thông tin bệnh nhân, bộ giao diện kỹ thuật số đẳng cấp & font tiếng Việt Be Vietnam Pro, quản lý thư viện dịch vụ & thuốc loại trừ, nhập/xuất file Excel mẫu danh mục, tùy biến ẩn/hiện và kéo thả độ rộng cột trên toàn bộ các tab, sao lưu backup và gửi báo cáo qua Telegram.

> Dữ liệu được xử lý hoàn toàn ngay trong trình duyệt của người dùng (Client-Side), cam kết bảo mật và tuyệt đối không tải dữ liệu bệnh nhân lên máy chủ.

## Tính năng

| Nhóm        | Nội dung                                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Nạp dữ liệu | Chọn một hoặc nhiều file `.xml` XML1–XML15 Base64                                                                                              |
| Phân tích   | Giải mã `NOIDUNGFILE`, nhận diện XML3 và đọc `CHI_TIET_DVKT`                                                                                   |
| Hồ sơ 15 Bảng| Mục **Hồ sơ & Xem XML 15 bảng**: tra cứu từng bệnh nhân (lỗi & không lỗi), xem chi tiết 15 tab XML (XML1–XML15) dạng Data Grid & Raw XML          |
| Hovercard   | Rê chuột vào dòng cảnh báo: hiển thị popup thông tin bệnh nhân (XML1: ngày vào, ngày ra), thời gian XML3 (chỉ định, thực hiện, KQ) & chi tiết lỗi |
| Giao diện   | Kho Giao diện kỹ thuật số & hiện đại (Clinical Teal, Cyber Digital Neon 4.0, Luxury Obsidian Gold, Ocean Digital, Pure Minimalist)             |
| Font chữ    | Hỗ trợ chọn font chữ tiếng Việt tối ưu hiển thị, với **Be Vietnam Pro** là font chủ đạo mặc định (kèm Inter, Plus Jakarta Sans, Lexend, Roboto)   |
| Định dạng VN| Hiển thị ngày giờ theo chuẩn Việt Nam **`DD/MM/YYYY HH:mm`** và **`DD/MM/YYYY`** thay vì bị đảo định dạng                                      |
| Thời lượng  | Tính `NGAY_KQ − NGAY_TH_YL`: cảnh báo khi **thời lượng ≤ 0 phút** (hoặc dưới thời gian tối thiểu) hoặc **> 70 phút** (hoặc vượt tối đa)        |
| Quy ước Min | Quy ước thời gian tối thiểu mặc định `> 0` phút (tối thiểu 1 phút); cho phép cấu hình ngưỡng tối thiểu riêng theo từng mã dịch vụ kỹ thuật   |
| Trình tự    | Kiểm tra `NGAY_YL → NGAY_TH_YL → NGAY_KQ` trên mọi mã nhóm; cảnh báo mốc ngược hoặc trùng                                                      |
| Cảnh báo ICD| Cảnh báo mã bệnh không được thanh toán BHYT: **`Z00.0`** (khám sức khỏe) và **`Z30.1`** (đặt dụng cụ tránh thai - KHHGĐ theo Khoản 10 Điều 23 Luật BHYT) trên toàn bộ 15 bảng XML |
| XML1        | Kiểm tra `SO_CCCD` có nội dung phải đủ 12 chữ số (cảnh báo khi dưới 12 ký tự hoặc sai định dạng); đồng thời kiểm tra `MA_DKBD = MA_CSKCB` với `MA_DOITUONG_KCB` khác `1.1` |
| XML2        | Cột 15 `TT_THAU` bắt buộc không được để rỗng (trừ thuốc trong danh mục loại trừ); cảnh báo `XML2. Chi tiết thứ xxx: Thiếu thông tin TT_THAU` |
| Thuốc XML2  | Cho phép thêm các mã thuốc cần loại trừ khỏi cảnh báo TT_THAU ở XML2 vào Thư viện; có nút bấm loại trừ trực tiếp trên dòng cảnh báo XML2      |
| XML3        | Khi `MA_NHOM` bằng 10 hoặc 11 (VTYT), bắt buộc cột `TT_THAU` không để rỗng; cảnh báo `XML3: TT_THAU không được để trống khi mã nhóm bằng 10 hoặc 11` |
| Mã máy XML3 | Cột 44 `MA_MAY` bắt buộc đối với 3,471 DVKT theo danh mục chuẩn (so sánh cột 3 `MA_DICH_VU`); kiểm tra chuẩn `XX.3[xxx].Z` (ngăn cách bằng `;`) |
| Trùng máy   | Cảnh báo DVKT trùng thời gian thực hiện y lệnh (`NGAY_TH_YL`) cho một hoặc nhiều người bệnh trên cùng mã máy; hiển thị chi tiết đối chiếu trong modal Xem (👁️) |
| Xuất trùng máy| Xuất riêng file Excel đối chiếu trùng mã máy (`Doi_chieu_trung_ma_may_XML3.xlsx`) gồm Sheet Tóm tắt và Sheet Đối chiếu chi tiết (phân biệt cùng/khác BN) |
| Tùy chỉnh màu| Tùy chỉnh bảng màu riêng biệt cho từng loại cảnh báo (12 nhóm), kèm Color picker, Palette mẫu và lưu `localStorage` |
| Bộ lọc lỗi  | Thanh Filter Chips lọc theo 12 nhóm cảnh báo, hiển thị swatch màu tùy chỉnh và tự động chuyển tab tương ứng |
| XML4        | Với XML3 `MA_NHOM=2`, đối chiếu `MA_DICH_VU`/`NGAY_KQ`, cảnh báo thiếu `KET_LUAN`/`NGAY_KQ`, kèm mã và tên dịch vụ                             |
| Trùng khoảng TG| Rà soát **trùng khoảng thời gian (Interval Overlap)** giữa các dịch vụ của cùng người bệnh (`[NGAY_TH_YL, NGAY_KQ]`), hiển thị nổi bật trên chip bộ lọc và nội dung cảnh báo |
| Ngày giường > 1| Cảnh báo trùng ngày giường cùng người bệnh với **ngưỡng giao thoa tùy chọn (mặc định 60 phút)**; nếu thời gian giao thoa nhỏ hơn ngưỡng cấu hình sẽ tự động bỏ qua không cảnh báo |
| Giường KT251| Cảnh báo KT251: phát hiện giường nằm ghép (> 4 giờ), giường gối đầu liên tiếp (≥ 2 ngày), trùng mốc phút chuyển tiếp (12:00 ➔ 12:00), kê giường vượt giờ ra viện (`NGAY_KQ > NGAY_RA`), thiếu `MA_GIUONG`; áp dụng nguyên tắc giám định thực tế: giữ lại 01 giường cao nhất / vào trước (0 đ XT), chỉ xuất toán các giường thứ 2 trở đi; phân loại vượt giờ ra viện là cảnh báo thủ tục |
| ICD-9-CM (QĐ1184)| Rà soát & gợi ý mã `MA_PTTT_QT` (ICD-9-CM Volume 3) cho XML3 và tổng hợp vào XML1 theo **Quyết định 1184/QĐ-BYT (25/04/2026)** (8,067 DVKT, thay thế QĐ 4466/QĐ-BYT); hỗ trợ tùy chọn **chỉ rà soát nhóm Phẫu thuật (8) & Thủ thuật (18)** (mặc định bật) |
| Đối tượng KCB | Rà soát `MA_DOITUONG_KCB` (`1.15` / `1.16` theo Phụ lục II TT01/2025, `1.7` khi `NGAY_SINH` trùng ngày `NGAY_VAO`), tự động đồng bộ chéo với **XML14** (Giấy hẹn khám theo QĐ 3176) |
| Báo cáo KT251| Nút **📊 Báo cáo & Infographics**: tùy chỉnh tên đơn vị (mặc định: **Bệnh viện hữu nghị Lạc Việt**), xuất Infographic HTML tương tác đa chiều (lọc theo loại lỗi, khoa phòng, rủi ro, xuất Excel đối chiếu trực tiếp từ Infographic), xuất Báo cáo chuyên đề Markdown (.md), tải Slide PowerPoint (.pptx) và xuất bảng đối chiếu Excel |
| Đa chọn Shift/Ctrl| Giữ phím `Shift` để chọn hàng loạt dải dòng (range selection) hoặc phím `Ctrl` để thêm/bớt chọn linh hoạt trên bảng dữ liệu XML3 và bảng cảnh báo |
| Tùy biến cột| Tùy chỉnh ẩn/hiện cột và kéo thả viền cột (resizable) trên **TẤT CẢ các tab** (XML1, XML2, XML3, XML4); tự động lưu cấu hình vào localStorage|
| Thư viện    | Quản lý quy tắc DVKT (thời gian tối thiểu & tối đa), Thuốc loại trừ XML2 và **3,471 DVKT bắt buộc mã máy** kèm Simulator kiểm tra nhanh      |
| Excel Import| Hỗ trợ **nhập file Excel** (.xlsx) nạp danh mục thư viện nhanh với 2 chế độ Gộp (Merge) hoặc Ghi đè (Overwrite)                                |
| Excel Mẫu   | Cho phép tải file Excel mẫu chuẩn 3 sheet (`mau_nhap_thu_vien_nsn_xmlcheck.xlsx`) để dễ dàng nhập liệu và xuất toàn bộ thư viện ra Excel       |
| Backup      | Xuất file sao lưu Thư viện (.json) hoặc Cấu hình toàn trang (.json); hỗ trợ khôi phục (Restore) trực tiếp từ file backup                       |
| Telegram    | Cấu hình Bot Token & Chat ID: kiểm tra kết nối, gửi file báo cáo Excel và file backup trực tiếp về kênh Telegram                                |
| Sửa trực tiếp| Nút **✏️ Sửa** trực tiếp trên từng dòng lỗi: hộp thoại đối chiếu 3 mốc thời gian, gợi ý trừ lùi giờ thực hiện hoặc cộng dồn giờ kết quả, đồng bộ công khám, copy GIA_TRI sang KET_LUAN XML4, gợi ý XML7 (+1 ngày sau ra viện) |
| Sửa mọi dòng | Chế độ **✏️ Cho phép sửa mọi dòng (XML 1 - 15)** trong Hồ sơ BN: sửa bất kỳ trường nào của bất kỳ bảng nào kể cả không có cảnh báo để đưa vào Kế hoạch sửa |
| XML7        | Kiểm tra `NGOAITRU_TUNGAY` không được nhỏ hơn ngày ra viện `NGAY_RA`; gợi ý sửa thông minh `+1 ngày` sau ngày ra viện |
| Sửa hàng loạt| Tính năng **⚡ Sửa hàng loạt** trên từng tab cảnh báo: giảm thời lượng, sao chép kết luận XML4, sửa thời gian cho nhiều dịch vụ cùng lúc |
| Kế hoạch sửa | Quản lý **Kế hoạch chỉnh sửa tự động (Correction Plan)**: đối chiếu chính xác theo cả `STT` và **thời gian thực hiện y lệnh gốc (`NGAY_TH_YL`)** khi 1 bệnh nhân dùng cùng dịch vụ nhiều lần; lưu trữ danh sách cần sửa, xuất file JSON/Excel nạp vào Extension VNPT HIS |
| Báo cáo     | Xuất XLSX XML3 gồm `Tóm tắt`, `Chi tiết`, `Nhật ký` (kèm cột `MA_MAY`); xuất riêng danh sách cảnh báo XML1/XML2/XML4                           |
| Phát hành   | Bản web portable và single HTML offline                                                                                                        |

## Cài đặt và chạy

Yêu cầu Node.js 18+.

```bash
npm install
npm run dev
```

Mở địa chỉ Vite hiển thị trong terminal. Build production:

```bash
npm run build
npm run build:offline
```

Artifact được tạo tại `releases/web/` và `releases/single-page/xml3-duration-checker.html`. Có thể mở file single HTML trực tiếp bằng trình duyệt.

## Sử dụng trực tiếp trên web

Ứng dụng được xuất bản tại **[https://nsnnam.github.io/xml3-duration-checker/](https://nsnnam.github.io/xml3-duration-checker/)**. GitHub Actions sẽ tự build và cập nhật GitHub Pages mỗi khi có commit mới vào nhánh `main`. File single HTML nằm tại `releases/single-page/xml3-duration-checker.html` trong repo để tải về và sử dụng offline.

## Hướng dẫn nhanh

1. **Phân tích XML**: Chọn file XML hồ sơ, bấm **Bắt đầu Phân tích XML**. Công cụ tự động liên kết bệnh nhân từ XML1, kiểm tra thời lượng XML3, kiểm tra thông tin thầu TT_THAU trên XML2 và XML3, kiểm tra KET_LUAN XML4 và kiểm tra ngày giường.
2. **Quy ước thời gian tối thiểu & tối đa**:
   - Mặc định thời gian thực hiện dịch vụ phải **`> 0 phút`** (tối thiểu 1 phút) và **`≤ 70 phút`**.
   - Trong Thư viện, bạn có thể thiết lập thời gian tối thiểu và tối đa riêng cho từng mã dịch vụ kỹ thuật.
3. **Nhập / Xuất Excel Thư viện**:
   - Bấm **`📥 Tải Excel mẫu`** để nhận file Excel chuẩn gồm 2 sheet (`DVKT_VTYT` và `THUOC_XML2`) có sẵn cột dữ liệu và ghi chú mẫu.
   - Điền dữ liệu và bấm **`📤 Nạp từ Excel`** để nạp danh mục hàng loạt vào hệ thống (lựa chọn chế độ Gộp hoặc Ghi đè).
   - Bấm **`📊 Xuất Excel Thư viện`** để xuất toàn bộ quy tắc ra file Excel.
4. **Tùy chỉnh cột đa tab**: Bấm **`⚙️ Tùy chỉnh cột`** ở bất kỳ tab nào để ẩn/hiện cột hoặc kéo thả viền tiêu đề cột để thay đổi kích thước.
5. **Cấu hình & Backup & Telegram**: Hỗ trợ sao lưu và khôi phục **toàn bộ** hoặc **từng phần** dữ liệu ứng dụng (Thư viện DVKT/Thuốc/Mã máy, Danh mục 6 bảng TT12, Danh mục ICD-9-CM, Kế hoạch sửa, Cấu hình kiểm tra/Giao diện/Cột, Telegram Bot) với chế độ Ghi đè hoặc Gộp; đồng thời hỗ trợ gửi báo cáo Excel và file backup qua Telegram.

## Bảo mật dữ liệu

Ứng dụng xử lý file bằng API trình duyệt, không gửi nội dung XML lên server. Không commit file XML thật, dữ liệu bệnh án, `.env`, token hoặc thông tin định danh nhạy cảm vào Git.

## Phiên bản

Phiên bản hiện tại: **2.30.0** · ngày **2026-12-10** · múi giờ **Asia/Ho_Chi_Minh (GMT+7)**. Xem [CHANGELOG.md](CHANGELOG.md) để biết lịch sử thay đổi.

## Tác giả và hỗ trợ

Tác giả: **Nguyễn Sơn Nam (Nsnnam)** · [GitHub](https://github.com/Nsnnam). Xem [SUPPORT.md](SUPPORT.md) nếu muốn ủng hộ dự án.
