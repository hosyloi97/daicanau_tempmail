# Daicanau Mail V2.5.1 — tự động hiện hình ảnh email

Theo yêu cầu, ảnh từ xa được bật mặc định ngay khi mở thư HTML. Không cần bấm “Hiện hình ảnh” hoặc “Tự tải ảnh” lần đầu. “Ẩn hình ảnh” chỉ ẩn ảnh của thư đang mở; “Tự tải ảnh” điều khiển việc tự động tải ảnh của các thư tiếp theo. Nếu trình duyệt đã lưu lựa chọn chủ động tắt tự tải ảnh, lựa chọn đó vẫn được tôn trọng.

Ảnh được tải trực tiếp từ máy chủ ảnh, không qua proxy Gmail; người gửi có thể ghi nhận lượt xem/IP. Trình đọc vẫn chặn pixel theo kích thước nhỏ khai báo, script, form, các loại URL ảnh không được phép. Việc hiện đầy đủ nội dung phụ thuộc HTML được lưu và máy chủ ảnh còn hoạt động.

Bản vá gộp V2.5.1 giữ các thay đổi V2.5 về trình đọc HTML cục bộ, bố cục rộng và các bản sửa trước đó. Giải nén toàn bộ vào root project hiện có, ghi đè file trùng tên, giữ nguyên wrangler.toml, audio, secrets và database. Không cần migration mới nếu đã áp dụng 0004.

```powershell
npm.cmd test
npm.cmd run deploy
```

Ctrl+F5 và mở thư để kiểm tra. Tất cả các asset chính được cập nhật URL phiên bản để tránh lỗi trộn module cũ/mới.

Không triển khai trực tiếp lên Cloudflare trong môi trường tạo bản vá. Xem README-V2.5.md về trình đọc (lựa chọn mặc định tắt ảnh trong tài liệu đó đã được thay bằng mặc định bật ở bản này).
