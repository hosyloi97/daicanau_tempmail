# Daicanau Mail V3.1 — Themed SaaS Dashboard

Bản V3.0 đã dùng nền trung tính cho cả khung địa chỉ và inbox. V3.1 khôi phục màu theo thiết kế đã duyệt, giữ quy trình Temp Mail nhanh của V3.0.

## Thay đổi giao diện
- Khung địa chỉ gradient màu chủ đạo → màu sâu; địa chỉ và thông tin quyền truy cập nằm trong ô màu sâu. Sao chép dùng màu nhấn, Tạo nhanh nền trắng, các thao tác phụ sử dụng màu sâu có đường viền.
- Hộp thư đến có thanh tiêu đề đậm màu theme, badge số thư màu nhấn, bộ lọc nền tint, danh sách thư nền sáng (nền tối cho Midnight Dark), thư chưa đọc có nền tint, thanh nhấn và avatar màu theme.
- Màu tương ứng cho 6 theme: Tết, Classic Green, Modern Blue, Midnight Dark, Trung thu, Giáng sinh. Sidebar active, focus, OTP, các nút và bản preview Admin dùng cùng bộ token thiết kế.
- Theme Studio preview dùng trực tiếp palette và các lớp component thật. Màu custom trong Admin vẫn được giữ trong cấu hình; khi render, màu quá sáng được điều chỉnh sắc độ để chữ trắng dễ đọc, và màu chữ trên accent được chọn tự động. Không ghi đè hay đổi dữ liệu cấu hình đã lưu.
- Hiệu ứng mùa lễ nằm phía sau hai khung chức năng. Vùng đọc email vẫn giữ nền trắng/nội dung HTML nguyên gốc, mặc định tự tải ảnh như V3.0. Các lựa chọn riêng tư cũ vẫn được tôn trọng.
- Mobile giữ nút sao chép icon dễ bấm; địa chỉ dài tự xuống dòng. Font ưu tiên Be Vietnam Pro/Inter có sẵn trên thiết bị, hệ thống dùng fallback nếu thiếu font. Không gọi dịch vụ font ngoài.

## Cập nhật
1. Sao lưu project đang chạy. Giải nén toàn bộ ZIP vào thư mục gốc chứa wrangler.toml, ghi đè file trùng tên.
2. Giữ nguyên wrangler.toml, secrets, public/audio, domain, D1 và tài khoản. Không cần chạy lại migration nếu đã áp dụng 0004.
3. Chạy:
```powershell
npm.cmd test
npm.cmd run deploy
```
4. Ctrl+F5 để cập nhật các asset V3.1. Kiểm tra phiên bản cuối sidebar và thử đổi từng theme trong Cài đặt hoặc Theme Studio.

## Xem trước trước khi deploy
```powershell
node test/inbox-browser-server.js
```
Mở http://127.0.0.1:8174, Tạo nhanh để có thư giả, đổi theme trong Cài đặt. Không ảnh hưởng production hoặc D1. Dữ liệu giả chỉ nằm trong RAM.

## Kiểm thử
- 51 test pass, 0 fail, 1 skip (PostalMime chưa cài trong môi trường làm patch).
- Kiểm tra palette mặc định 6 theme, 384 tổ hợp tùy chỉnh primary/accent (64 cho mỗi theme), độ tương phản tối thiểu 4.5:1 cho các cặp chữ/nền chức năng được kiểm thử, 3:1 cho các viền điều khiển có ý nghĩa. Kiểm tra applyTheme trên DOM stub, không rò palette cũ khi đổi theme, đồng bộ preview và màu theo admin/user.
- Bộ smoke test trình duyệt tùy chọn kiểm tra màu tính toán ở 1350px, 390px và 320px cho 6 theme. Chưa chạy được smoke test thực vì môi trường tạo patch có Playwright nhưng thiếu binary Chromium; chưa kiểm chứng hình ảnh production sau Cloudflare deploy. Trên máy có Playwright/Chromium chạy node test/inbox-browser-run.js.
- Backend src, migrations, quy trình tạo mail, API và data không đổi so với V3.0.
