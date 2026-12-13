# Daicanau Mail V2.1 — Seasonal Theme & Music
## Yêu cầu
Đây là patch bổ sung cho **V2.0 đang chạy**. Giữ nguyên project, wrangler.toml, database_id, RATE_SECRET, D1 migrations 0001–0003, DNS, Catch-all, Email Routing, Worker, Custom Domain. Không tạo DB mới và **không có migration SQL mới**. V2.1 dùng bảng settings/theme_history đã tồn tại trong V2.0, lưu themeProfiles trong JSON, không thay đổi dữ liệu mail, user hoặc routing.

### Cài đặt 
1. Sao lưu project, đặc biệt src/, public/, test/, wrangler.toml. Nên sao lưu D1:
   ```powershell
   npx.cmd wrangler d1 export daicanau-tempmail --remote --output=backup-before-v21.sql
   ```
   Không để file backup trong public/ và không chia sẻ nó.
2. Mở ZIP cập nhật V2.1, giải nén NỘI DUNG vào project V2.0 đang hoạt động. Ghi đè file trùng, không xóa file khác.
3. Kiểm thử (Node.js 22.13+ hoặc bản LTS mới):
   ```powershell
   npm.cmd test
   ```
4. Deploy vào Worker hiện tại:
   ```powershell
   npm.cmd run deploy
   ```
   Nếu được yêu cầu xóa hoặc chỉnh Custom Domain/route/binding, dừng và kiểm tra wrangler.toml. Không chạy migration hoặc chỉnh DNS.
5. Mở https://mail.daicanau.site, Ctrl+F5. Gửi email test thật đến địa chỉ cũ để xác nhận hạ tầng nhận mail vẫn hoạt động.

## Theme Studio
- Admin > Theme Studio. Mỗi card mở cấu hình riêng của theme. Sửa banner tiếng Việt/English, màu, hiệu ứng, nhạc và âm lượng. Khi chuyển card, nội dung đang chỉnh được giữ ở bản nháp. Bấm **Lưu tất cả & xuất bản theme đang chọn** để ghi cả 6 profile vào D1 và áp dụng theme đang chọn toàn hệ thống.
- Banner cũ của V2.0 được giữ cho theme Tết; các theme khác có mặc định độc lập. Màu tùy chỉnh/animation cũ được giữ cho theme đang lưu ở V2.0. Người dùng chọn VI/EN và theme cá nhân (nếu được phép), không sửa banner. Có lịch sử cấu hình, restore và lịch đổi theme.
- Giáng sinh: mặc định “Giáng sinh an lành!” / “Merry Christmas!”, cây thông, quà, tuyết rơi. Countdown tới ngày 25/12 theo giờ Việt Nam. Trung thu: “Trung thu đoàn viên!” / “Happy Mid-Autumn Festival!”, trăng, đèn lồng, ánh sáng. Countdown tới rằm tháng 8 âm lịch. Tết tới mùng 1 tháng Giêng âm lịch. Trong ngày lễ hiển thị 0 và “Hôm nay!”, từ nửa đêm hôm sau chuyển mục tiêu sang năm tiếp theo.
- Lịch âm Việt Nam cài sẵn 2026–2045, tự chuyển năm không cần chỉnh mỗi năm; cần bổ sung dữ liệu lịch sau 2045. Ngày Giáng sinh tự tính không giới hạn bảng. Tham khảo dữ liệu ngày lễ tại https://amlichvn.net/en/festivals/tet-nguyen-dan/ và https://amlichvn.net/en/festivals/mid-autumn-festival/. Giờ UTC+7, không phụ thuộc múi giờ máy khách.
- Hiệu ứng tuyết, sao/hoa có 3 mức Full/Light/Off và tôn trọng prefers-reduced-motion. Tắt đếm ngược/hiệu ứng theo từng theme.

## Nhạc nền
- 6 bản nhạc nền không lời nguyên bản (loop 17–27 giây), tự tổng hợp từ giai điệu riêng, không lấy bản thu bên thứ ba. File MP3 tại public/audio/ (tet, christmas, midautumn, classic, dark, blue). Có mã tái tạo trong tools/generate_theme_audio.py nếu muốn (không cần chạy khi deploy).
- Admin chỉnh từng theme: bật/tắt nhạc mặc định, âm lượng ban đầu mặc định 28%, link file tùy chỉnh. Nút **Nghe thử** / **Dừng** cho phép nghe nhạc trước khi lưu. Để trống link để dùng file mặc định.
- Cách tùy chỉnh an toàn được đề xuất: lưu file hợp pháp, ví dụ public/audio/christmas-custom.mp3, deploy lại, nhập /audio/christmas-custom.mp3 trong Theme Studio. Hoặc nhập link HTTPS trỏ thẳng file MP3/OGG/WAV/M4A từ nơi lưu trữ cho phép tải/phát. Không hỗ trợ nhúng trang YouTube, Spotify, link HTTP, JavaScript hay upload file nhạc vào D1. Không cần thêm R2 hay hạ tầng mới. Link bên ngoài có thể tiết lộ IP người nghe cho máy chủ lưu nhạc; admin chỉ sử dụng nơi tin cậy, xem xét cập nhật Privacy Policy.
- Khách và thành viên có nút loa trên thanh điều hướng; trong Settings còn có công tắc và thanh chỉnh âm lượng. Lựa chọn tắt nhạc/âm lượng được ghi nhớ trên thiết bị trình duyệt. Nếu admin tắt nhạc theme thì nút bị vô hiệu. Khi đổi theme, phát bài tương ứng, không phát hai bài cùng lúc; dừng nhạc khi tab bị ẩn và thử tiếp tục khi mở lại.
- Trình duyệt có thể chặn tự động phát âm thanh khi chưa tương tác. Hệ thống thử phát khi vào trang, nếu không được thì chờ lần bấm hoặc phím đầu tiên. Không thể ép trình duyệt bỏ chính sách autoplay. Thiết bị di động có thể ưu tiên âm lượng hệ thống.
- Link nhạc tùy chỉnh không phát được: kiểm tra định dạng/link bằng nút Nghe thử; khi media báo lỗi, website thử quay về bản đi kèm. Không thể đảm bảo máy chủ bên ngoài luôn phản hồi.
- Static assets được phục vụ từ Worker hiện có. CSP thêm media-src self/HTTPS, không nới quyền chạy JavaScript hoặc gọi API bên ngoài.

## Checklist sau deploy
- [ ] User/mailbox/mail cũ còn nguyên; gửi và đọc thư.
- [ ] Admin mở Christmas, banner đúng VI/EN, bấm lưu, reload. Đổi Trung thu và quay lại Christmas, nội dung lưu độc lập.
- [ ] Countdown Giáng sinh đúng 25/12; Trung thu 15/8 âm lịch. Bật/tắt tuyết và reduced motion.
- [ ] Theme cá nhân của khách không thay đổi cấu hình global.
- [ ] Nhạc bắt đầu tự động nếu browser cho phép, hoặc sau thao tác đầu; mute, refresh vẫn mute; đổi theme lấy đúng bài; âm lượng thay đổi.
- [ ] Thử link nhạc custom hợp pháp, nghe thử/dừng, chuyển trang Admin không còn nhạc preview. 
- [ ] Kiểm tra mobile, Chrome, Firefox, Safari (đặc biệt autoplay và âm lượng).
- [ ] Nếu lỗi, deploy lại code V2.0 từ backup project. ThemeProfiles JSON mới không ảnh hưởng mail cũ.
## Kiểm thử
24/24 bài test tự động Node/SQLite và mock Audio đạt; kiểm tra file MP3 bằng ffprobe. Chưa có kiểm thử giao diện/phát âm thanh bằng trình duyệt thật trong môi trường này, chưa kiểm thử Cloudflare thật, chưa deploy hay thay hạ tầng. 
