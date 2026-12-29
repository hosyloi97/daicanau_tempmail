# Daicanau Mail V3.0 — Temp Mail workspace

## Cập nhật bản đang chạy
1. Sao lưu project hiện tại. Giải nén toàn bộ ZIP vào thư mục gốc có wrangler.toml và ghi đè file trùng tên. Đây là bản vá gộp từ V2.5.1, không cần cài lần lượt các patch.
2. Giữ nguyên wrangler.toml, secrets, domain, D1 và thư mục public/audio hiện có. Không reset database. V2.2+ đã dùng migration 0004 thì không cần chạy lại migration.
3. Chạy:
```powershell
npm.cmd test
npm.cmd run deploy
```
Nếu chưa cài package thì npm.cmd install trước. Ctrl+F5 trên website để nhận asset V3.0. Phiên bản ở cuối sidebar/admin.

## Điểm mới
- Trang chính ưu tiên địa chỉ đang sử dụng, nút sao chép, tạo nhanh và tùy chỉnh. Một click tạo mail ngẫu nhiên trên domain gần nhất còn khả dụng (ưu tiên official nếu chưa có lựa chọn), tự mở hộp thư mới. Khách tạo public; đăng nhập mặc định private như trước.
- Popup tùy chỉnh có username, tạo tên ngẫu nhiên, domain, quyền truy cập và xem trước địa chỉ. Validation trùng quy tắc API. Domain private yêu cầu hộp thư private. Giữ nguyên tài khoản, API, xác thực và rate limit.
- Danh sách thư một cột, avatar theo tên gửi, thư chưa đọc đậm và nền nhẹ, OTP sao chép trực tiếp, lịch sử gần đây và QR chạy hoàn toàn trong trình duyệt. QR mã hóa địa chỉ dạng text, không gọi dịch vụ ngoài, không chứa mật khẩu hoặc token.
- Khi mở thư, chỉ còn vùng đọc rộng và nút quay lại, thông tin người gửi có thể bung ra. Không còn các nút HTML/Văn bản/Ẩn ảnh/Tự tải ảnh/Thu gọn. Tự chọn HTML, tự chuyển sang text nếu không có HTML hoặc trình đọc lỗi. Tự tải ảnh mặc định; tùy chọn tắt được chuyển sang Cài đặt và giữ lựa chọn tắt cũ nếu đã lưu. Ảnh từ xa tải trực tiếp và có thể theo dõi, không phải proxy như Gmail.
- Sidebar theo thứ tự Hộp thư → Công cụ → Tên miền → Hỗ trợ → Hệ thống, accordion và thu gọn thành icon trên desktop. Mobile dùng menu dạng drawer. Giao diện màu theme hiện tại, banner lễ chuyển xuống dưới inbox; không để hiệu ứng hạt che vùng đọc. Compact list bật trong Cài đặt.
- Alt+N tạo nhanh, Alt+C sao chép, Alt+R làm mới, Ctrl/Cmd+K tìm nhanh. Không chặn shortcut khi đang gõ hoặc có dialog mở. Thông báo trình duyệt có thư mới vẫn theo quyền cấp trong Cài đặt.
- Số thư chưa đọc lấy từ dữ liệu đang tải; khi có nhiều trang ghi rõ số của trang hiện tại. API hiện chưa hỗ trợ đánh dấu chưa đọc ngược lại, không thêm thao tác này để tránh thay đổi backend.
- Không tạo mailbox tự động khi truy cập trang, không đổi địa chỉ hiện tại cho đến khi người dùng bấm tạo hoặc mở. Không có thay đổi database, mail ingest hoặc Worker trong src so với V2.5.1.

## Kiểm thử
```powershell
npm.cmd test
```
46 test pass, 0 fail, 1 skip do postal-mime chưa cài trong môi trường tạo bản vá. Kiểm thử QR đối chiếu biểu đồ bit của một thư viện độc lập ở nhiều phiên bản, và kiểm thử frontend import graph, lựa chọn domain, lịch sử, cấu hình ảnh, bảo mật email, regression sidebar/backend.

### Xem thử bằng dữ liệu giả, không cần Cloudflare hay D1
```powershell
node test/inbox-browser-server.js
```
Mở http://127.0.0.1:8174. Tạo nhanh để có hộp thư giả gồm một mail HTML và một mail văn bản. Có thể dùng --member để thử giao diện đăng nhập giả. Dữ liệu chỉ trong RAM và mất khi đóng server. KHÔNG nhập dữ liệu thật hoặc dùng server này để triển khai công khai.

Kiểm thử trình duyệt tự động tùy chọn trên máy có Playwright và Chromium:
```powershell
node test/inbox-browser-run.js
```
Nếu dùng Chromium đã cài, đặt biến CHROMIUM_PATH trỏ executable. Môi trường tạo bản vá có Playwright nhưng thiếu binary Chromium, chưa chạy được kiểm thử giao diện thực bằng trình duyệt; fixture server và API giả đã kiểm tra thành công. Chưa xác nhận deploy Cloudflare. Sau deploy nên thử desktop và mobile, đọc một thư HTML và copy OTP, đổi ngôn ngữ, tạo mail nhanh và mail tùy chỉnh.
