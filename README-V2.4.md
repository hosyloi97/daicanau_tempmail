# Daicanau Mail V2.4 — Sidebar accordion

## Thay đổi
- 5 nhóm Hộp thư, Tên miền, Công cụ, Hỗ trợ, Hệ thống mặc định đóng khi tải mới.
- Click tiêu đề để mở nhóm; chỉ một nhóm mở tại một thời điểm. Click nhóm đang mở để đóng.
- Nhóm đã mở được giữ khi chuyển trang trong cùng tab. Trang hiện tại được đánh dấu ở mục con và ở tiêu đề nhóm khi đóng.
- Dùng details/summary native, có điều hướng bàn phím, icon, mũi tên và giao diện responsive. Phần Email của tôi, Tạo email mới giữ như cũ. Admin Dashboard vẫn chỉ xuất hiện khi tài khoản có role admin. Menu riêng bên trong Admin Dashboard không thay đổi.
- Giữ nguyên trình đọc HTML V2.3, backend, database, API, OTP, domain, theme và nhạc.

## Cập nhật trên V2.3
Sao lưu project hiện tại. Giải nén nội dung patch vào thư mục chứa wrangler.toml, ghi đè file trùng tên. Kiểm thử và deploy:
```powershell
npm.cmd test
npm.cmd run deploy
```
Nếu thiếu dependencies thì chạy npm.cmd install trước. Không cần migration D1; không đổi DNS, binding hay secret. Sau khi deploy, Ctrl+F5, bấm từng nhóm trên sidebar và kiểm tra chuyển trang trên desktop/mobile.

Bản patch có các bài kiểm thử Node cho markup, trạng thái mặc định, mở riêng từng nhóm, thu gọn và giữ nhóm khi render lại. Chưa kiểm thử trực quan bằng Chrome trong môi trường này.
