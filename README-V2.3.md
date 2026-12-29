# Daicanau Mail V2.3 — HTML reader and image layout

## Vì sao V2.2 hiển thị khác Gmail?
Email đã nhận đầy đủ HTML ở V2.2. Trường hợp được báo có hình minh họa 146×146 dùng CSS background hai lớp, không phải thẻ img. Khi V2.2 chặn URL CSS, khối đó và padding của bảng vẫn còn. Logo có alt nhưng phần chứa dùng font-size:0, khiến chữ thay thế khó nhìn. Email cũng nằm trong iframe cố định chiều cao và khung detail có scrollbar riêng.

## Thay đổi V2.3
- Hiển thị hình ảnh dạng img và CSS background-image nhiều lớp sau khi người đọc chủ động bấm **Hiện hình ảnh**. Mặc định vẫn chặn ảnh từ xa; khi tắt ảnh, loại bỏ nhánh bảng trống chỉ chứa ảnh nền đã bị chặn, đảm bảo alt đọc được.
- Giữ các ảnh raster nhúng data URI; chỉ cho phép URL ảnh từ xa HTTPS rõ ràng. Không cho tải font từ xa, SVG data URI, CID, script, forms, iframe, embedded objects hoặc @import. Bỏ ảnh tracking 1–2px có kích thước khai báo; không thể nhận biết mọi phương pháp tracking.
- Trình đọc chạy trên một shell riêng có CSP riêng, sandbox opaque-origin, chỉ chạy hai script trình đọc tin cậy. Không cấp allow-same-origin, không thực thi script của email; message handshake kiểm tra origin, window và channel. Hình ảnh không được proxy qua Worker.
- Khung iframe tự điều chỉnh chiều cao, bỏ giới hạn chiều cao của detail; nút **Mở rộng** mở toàn chiều rộng vùng hộp thư. Với email đặc biệt dài, chiều cao iframe tối đa 40.000px để tránh làm trang quá lớn.
- Không đụng MIME, database, API, domain, guest mode, OTP, theme hay nhạc. Mail có HTML đã nhận ở V2.2 đọc được ngay; mail từ V2.1 không còn HTML thì vẫn chỉ đọc plain text.
- Opt-in theo từng thư, không lưu bật ảnh toàn hệ thống. Ảnh từ xa được tải thẳng từ trình duyệt nên người gửi có thể nhận IP/lượt xem; nếu nguồn ảnh lỗi/hết hạn/chặn truy cập, ảnh vẫn không hiển thị. Không cam kết giống Gmail từng pixel vì còn khác cơ chế lọc, proxy ảnh, font và CSS.
- Không có dữ liệu thư thực, link hoặc token từ response mà người dùng cung cấp trong file patch hay test.

## Cập nhật trên V2.2 (Windows PowerShell)
1. Copy project đang chạy vào thư mục backup. Giải nén NỘI DUNG patch v2.3 vào đúng thư mục project (chứa wrangler.toml), ghi đè file trùng tên.
2. Chạy `npm.cmd test`. Nếu thiếu dependency, chạy `npm.cmd install` trước. Không cần dependency mới.
3. Chạy `npm.cmd run deploy`. Dùng đúng Worker và account hiện tại. Không chỉnh binding, DNS, catch-all, secrets.
4. Mở https://mail.daicanau.site, nhấn Ctrl+F5. Mở lại email V2.2 đã nhận, thấy nút HTML / Văn bản / Hiện hình ảnh / Mở rộng. Kiểm tra khung đọc mặc định không còn vùng minh họa trắng bất thường; bấm Hiện hình ảnh nếu tin tưởng email, logo và hình nền có thể tải. Bấm Ẩn hình ảnh để dựng lại khung không tải thêm ảnh từ xa (không thu hồi request đã gửi).
5. Bản này **không có migration mới** nếu đã deploy V2.2 và migration 0004. Nếu đang ở V2.1, cần nâng cấp V2.2 trước, bao gồm 0004, theo README-V2.2. Không chạy migration 0004 lần hai bằng SQL thủ công.

## Kiểm thử giao diện trước khi deploy
Trên máy phát triển, ở root project, chạy:
```powershell
node test/browser-server.js
```
Mở http://127.0.0.1:8173/test/email-viewer-browser.html trên Chrome/Edge. Kiểm tra PASS hoặc thông tin FAIL. Server chỉ phục vụ một số file kiểm thử trên localhost, không đọc database hay thư thật. Dừng bằng Ctrl+C. Sau đó chạy các bước deploy và kiểm thử với thư V2.2 đã có.

Kiểm thử Node xác nhận CSP của app không bị nới lỏng; CSP của iframe chỉ cho tải ảnh HTTPS khi opt-in, kiểm tra URL, tracking pixel, CSS layers, migration và các regression từ V2.2. Browser harness kiểm tra cấu trúc mail tổng hợp (không chứa thư/token thật). Không phải chứng nhận bảo mật toàn diện.
