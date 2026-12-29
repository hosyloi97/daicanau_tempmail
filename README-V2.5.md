# Daicanau Mail V2.5 — bản vá trình đọc HTML

## Vấn đề
Bản cũ dùng iframe điều hướng tới /email-frame.html. Ảnh báo lỗi cho thấy trình duyệt không hiển thị tài liệu iframe; không có log Console/Network của lần đó nên chưa khẳng định nguyên nhân chính xác. V2.5 không còn phụ thuộc đường dẫn frame trên server trong trình đọc mới.

## Cập nhật
1. Sao lưu project đang chạy. Giải nén toàn bộ ZIP vào đúng root (nơi có wrangler.toml), ghi đè file trùng tên. ZIP là bản vá gộp; không cần cài lần lượt các patch trước. Giữ nguyên wrangler.toml, secrets, cấu hình D1, nhạc và dữ liệu hiện tại.
2. Chạy tại root:
```powershell
npm.cmd test
npm.cmd run deploy
```
Nếu thiếu phụ thuộc, npm.cmd install trước khi test. Không chạy lại migration 0004 nếu đã áp dụng ở V2.2 trở lên. Nếu nâng cấp từ bản chưa có 0004, xem README-V2.2 và kiểm tra trạng thái migration trước khi áp dụng.
3. Ctrl+F5 trên website. Kiểm tra phiên bản V2.5. Mở một thư đã có trường HTML. Chọn “Hiện hình ảnh” để hiển thị logo và ảnh từ xa. Nếu muốn trình đọc luôn tải ảnh, chọn “Luôn hiện ảnh” và xác nhận; thiết lập này lưu trên trình duyệt đó. Nút “Danh sách thư” quay lại inbox, “Thu gọn” mở lại khung danh sách song song.

## Thay đổi
- Mở thư ở vùng đọc rộng, giữ thiết kế Daicanau Mail. Hiển thị HTML, bảng, CSS được phép và hình ảnh gốc của email, nền trắng, tự đo chiều cao, không cuộn trong khung nhỏ. Không dựng lại giao diện hoặc nội dung Claude/Gmail thủ công.
- Dựng tài liệu cục bộ qua srcdoc sau khi làm sạch HTML; không điều hướng đến /email-frame.html, không cần script hay postMessage trong frame. Nếu lỗi, tự chuyển về văn bản.
- Frame sandbox không allow-scripts; allow-same-origin chỉ để ứng dụng cha đo chiều cao. CSP riêng của tài liệu chặn script, kết nối, form, frame, font ngoài và chỉ cho ảnh raster dạng data, thêm HTTPS khi người dùng bật ảnh.
- CSP trang cha cho phép ảnh HTTPS để iframe srcdoc có thể tải ảnh gốc khi được phép. Script và connect-src vẫn chỉ cho cùng origin; ảnh từ xa trong email mặc định tắt, sanitizer loại URL cùng origin, pixel 1×1/2×2 có kích thước khai báo và các phần tử hoạt động. Bật ảnh có thể tiết lộ lượt xem/IP với máy chủ ảnh; đây không phải proxy ảnh của Gmail.
- Bố cục thực tế phụ thuộc HTML email đã lưu, CSS hợp lệ và tình trạng máy chủ ảnh. Email cũ không có HTML trong database chỉ có thể hiển thị bản văn bản.

## Kiểm thử
- npm test: 40 pass, 0 fail, 1 skip (postal-mime chưa được cài trong môi trường kiểm thử).
- Kiểm tra trình duyệt trên máy đang có project: chạy node test/browser-server.js, mở http://127.0.0.1:8173/test/email-viewer-browser.html; kết quả phải là PASS. Đây là mẫu giả lập, không chứa nội dung thư riêng tư.
- Chưa chạy được kiểm thử trình duyệt đầy đủ hoặc xác nhận deployment Cloudflare từ môi trường làm bản vá. Kiểm tra lại sau deploy với một thư thử nghiệm; nếu lỗi, lấy Console/Network và phiên bản frontend.
