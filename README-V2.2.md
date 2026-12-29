# Daicanau Mail V2.2 — HTML Email Reader

## Lỗi và thay đổi

V2.1 chỉ lưu text trong messages.body. HTML, định dạng, nút và href không có trong API detail. Hàm htmlText cũ còn giữ lại khoảng trắng, comment và HTML entity số; Outlook conditional markup (ví dụ PixelsPerInch 96) có thể sinh số rác trong preview. V2.2 lưu HTML riêng trong messages.body_html, tạo text dự phòng, chuẩn hóa preview trước khi cắt 140 ký tự, duy trì OTP độc lập và cho phép HTML / Văn bản trong khung chi tiết.

- Native Worker và Bridge v2.2 đều giữ text và HTML; Bridge cũ vẫn tiếp nhận theo định dạng cũ.
- API detail thêm trường html (chuỗi HTML **không đáng tin cậy**). API list không chứa HTML, chỉ có preview và codes. Không chèn trường html trực tiếp vào innerHTML của website.
- Trình đọc dựng lại các phần tử/thuộc tính HTML được cho phép, chỉ giữ CSS trình bày có giới hạn, bỏ script, form, frame, SVG, CSS tải tài nguyên và thuộc tính sự kiện. Iframe sandbox không cấp script, same-origin hoặc top-navigation; CSP hạn chế tải tài nguyên. URL HTTP(S) tuyệt đối mở tab mới với noopener/noreferrer. Hình ảnh từ xa, CID và tải file đính kèm chưa hỗ trợ; ảnh raster nhúng dạng data URI phù hợp được hỗ trợ.
- HTML tối đa 350.000 byte; nếu lớn hơn hoặc Bridge JSON vượt 1 MiB thì vẫn lưu phần text. Raw email tối đa 2 MiB như trước, text tối đa 120.000 ký tự. Không lưu MIME raw.
- Không thay đổi cơ chế tài khoản, API key, phân quyền, guest, domain, theme, nhạc, DNS hay binding. Mail public vẫn có thể đọc bởi bất kỳ ai biết địa chỉ, bao gồm link đăng nhập. Dùng mailbox private cho nội dung nhạy cảm.
- Thư cũ đã mất HTML không thể khôi phục liên kết/nút nếu không còn MIME gốc. Thư cũ vẫn đọc được dưới dạng text với khoảng trắng được chuẩn hóa khi trả API; dữ liệu DB cũ không bị ghi đè.

## Cài đặt vào Worker cũ (Windows PowerShell)

1. Mở Terminal trong **project thật đang deploy** (thư mục chứa wrangler.toml). Kiểm tra đúng account, tên Worker, tên và ID D1. Sao lưu source sang nơi không public.
2. Sao lưu D1 hiện tại vào chỗ riêng tư. **Không đưa file backup lên web**. Nếu sao lưu lỗi, dừng lại.

   ```powershell
   npx.cmd wrangler d1 export daicanau-tempmail --remote --output=backup-before-v22.sql
   ```

3. Giải nén nội dung file `daicanau-tempmail-v2.2-patch.zip` vào thư mục project hiện tại, chọn ghi đè các file trùng tên. Patch không chứa wrangler.toml, secret, database backup, media hoặc node_modules. Nếu dùng ZIP full source thì giữ lại wrangler.toml và các cấu hình môi trường của project hiện tại.
4. Dùng Node.js 22.13+ hoặc bản LTS mới; chạy:

   ```powershell
   npm.cmd install
   npm.cmd test
   npx.cmd wrangler d1 migrations list daicanau-tempmail --remote
   ```

   Đảm bảo 0001, 0002, 0003 đã apply. Chỉ migration 0004_html_email.sql mới được pending. Nếu thấy migration khác pending, sai database/account, hoặc 0004 đã chạy tay, dừng kiểm tra trước.

5. **Apply migration trước khi deploy code.** Migration 0004 chỉ thêm một cột body_html với giá trị mặc định rỗng, không xóa thư, tài khoản, mailbox hay domain.

   ```powershell
   npx.cmd wrangler d1 migrations apply daicanau-tempmail --remote
   npm.cmd run deploy
   ```

   Không tạo DB/Worker mới, không reset D1, không đổi DNS, route, Catch-all, token, binding. Nếu Wrangler yêu cầu đổi hoặc xóa custom domain/route/binding, dừng và kiểm tra trước.

6. Vào https://mail.daicanau.site, nhấn Ctrl+F5, gửi thư HTML mới vào mailbox riêng và mở thư: thấy nút HTML / Văn bản, link HTTP(S) mở tab mới; tiếp theo thử email OTP text, một thư cũ và trên mobile. Kiểm tra API message detail có html và list có preview bình thường. Không dùng email đăng nhập thật trong mailbox công khai.
7. Nếu có các domain nhận qua Bridge, cập nhật source Bridge từ bridge/ (kèm email-content.js) hoặc ZIP trong public/downloads; deploy đúng Worker Bridge của domain đó sau khi main Worker đã nâng cấp. Giữ config và BRIDGE_SECRET hiện tại. Không cần đổi Email Routing.

Nếu lỗi deploy sau migration, có thể deploy lại source V2.1 đã sao lưu; cột thêm không cản trở code cũ. Không xóa cột, reset hoặc restore DB chỉ để rollback code, vì có thể mất thư phát sinh sau backup.

## Kiểm thử

`npm.cmd test` dùng SQLite in-memory, kiểm tra logic API, migrations, Native/Bridge, HMAC, OTP, quyền đọc riêng tư, theme và nhạc. Test multipart thật cần dependency postal-mime được cài (sẽ báo skip nếu thiếu). Browser harness tại test/email-viewer-browser.html có thể mở qua máy chủ local, ví dụ chạy `python -m http.server 8000` tại root project trong máy phát triển, rồi truy cập http://localhost:8000/test/email-viewer-browser.html và kiểm tra PASS. Không public thư mục này lên Internet. Đây không phải chứng nhận an toàn, và chưa xác nhận end-to-end trên Cloudflare thật.
