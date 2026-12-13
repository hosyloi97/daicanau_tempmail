# Daicanau Mail — bản MVP tự host trên Cloudflare

Ứng dụng web tiếng Việt để **nhận** email tạm thời trên nhiều tên miền. Backend là Cloudflare Worker, database D1, frontend HTML/CSS/JS tĩnh. Nhận email bằng Email Routing và xử lý MIME với postal-mime. Không cần VPS hay máy chủ SMTP riêng.

**Chưa triển khai lên Cloudflare của bạn.** Mã nguồn đã được kiểm thử cục bộ bằng SQLite giả lập D1; cần kiểm tra tích hợp thực tế sau khi cấu hình Cloudflare và Google.

## Các quy tắc sở hữu

- Khách chỉ tạo/mở địa chỉ công khai. Người khác biết đúng địa chỉ có thể đọc hộp thư.
- Thành viên đăng nhập Google để tạo địa chỉ riêng tư (mặc định). Thành viên cũng có thể chọn công khai.
- Email riêng được đặt chỗ cho ID người dùng cố định từ Google. Khách và thành viên khác không thể tạo lại, mở hay đọc thư bằng API (kể cả biết ID hộp thư/thư).
- Một địa chỉ công khai đã được tạo không thể chuyển sang riêng tư. Địa chỉ riêng không tự trở thành công khai.
- Hai tên miền khác nhau có thể dùng cùng một phần tên email.
- Bản đầu không tự xóa thư hay tái cấp phát địa chỉ. Cron chỉ dọn phiên đăng nhập và bộ đếm giới hạn đã hết hạn.
- Chỉ nhận thư cho địa chỉ đã được tạo trên website và domain đang bật; email gửi đến địa chỉ chưa đăng ký bị từ chối.
- Nhà quản trị Cloudflare/D1 vẫn có khả năng quản trị dữ liệu; đây không phải mã hóa đầu cuối.

## 1. Chuẩn bị

- Node.js 22.13 trở lên (khuyến nghị Node.js 24 LTS để chạy tests).
- Tên miền daicanau.site đã dùng nameserver Cloudflare; tài khoản Cloudflare có quyền Workers/D1 và Email Routing.
- Giải nén thư mục và mở Terminal/PowerShell tại thư mục dự án.

```bash
npm install
npx wrangler login
npx wrangler d1 create daicanau-tempmail
```

Sao chép database_id Wrangler trả về vào trường database_id trong wrangler.toml, giữ nguyên binding DB.
Kiểm tra đang chọn đúng tài khoản, không chia sẻ API token hoặc secrets.

```bash
npx wrangler d1 migrations apply daicanau-tempmail --remote
```

Migration đã khởi tạo domain daicanau.site.

## 2. Deploy Worker

```bash
npm run deploy
```

Sau khi Worker do Wrangler tạo tên daicanau-tempmail:

1. Cloudflare Dashboard → Workers & Pages → chọn Worker → Settings → Domains & Routes.
2. Add → Custom Domain → mail.daicanau.site (chỉ tiếp tục nếu tên này chưa dành cho website khác).
3. Đợi domain TLS hoạt động.

Thiết lập biến secret chống spam cho bộ giới hạn tạo địa chỉ/đăng nhập:

```bash
npx wrangler secret put RATE_SECRET
```

Nhập chuỗi dài ngẫu nhiên do trình quản lý mật khẩu tạo (ít nhất 32 ký tự). Không ghi secret vào mã nguồn. Giữ nguyên PUBLIC_ORIGIN = "https://mail.daicanau.site" trong wrangler.toml. Nếu muốn web ở tên khác, sửa PUBLIC_ORIGIN, cấu hình domain và redirect URI khớp nhau rồi deploy lại.

## 3. Nhận email thật: Email Routing

1. Trong Cloudflare Dashboard vào Email Service → Email Routing (giao diện cũ có thể nằm ở Email → Email Routing).
2. Onboard Domain → daicanau.site. Xem kỹ DNS được đề xuất. Nếu đã có dịch vụ email/MX khác **không xóa/sửa ngay**: cần kế hoạch di chuyển để tránh gián đoạn nhận thư hiện có.
3. Trong Routing Rules, bật Catch-all và chọn Send to a Worker → daicanau-tempmail. Nếu đang có catch-all cũ thì xác nhận muốn đổi trước khi chỉnh.
4. Truy cập https://mail.daicanau.site, tạo một địa chỉ công khai rồi gửi thư đến địa chỉ đó từ tài khoản email khác. Kiểm tra Inbox và Worker logs nếu chưa nhận được.

Không cần cấu hình từng địa chỉ email trong Cloudflare. Worker kiểm tra người nhận trong D1.

## 4. Bật đăng nhập thành viên

Bản này dùng Google OAuth (không tự lưu mật khẩu).

1. Vào Google Cloud Console, tạo/chọn project → Google Auth Platform.
2. Cấu hình Branding, Audience và Data Access. Bật scope openid, email, profile. Nếu đang Testing, thêm email test users.
3. Clients → Create Client → Web application.
4. Authorized redirect URI: https://mail.daicanau.site/api/auth/callback
5. Sao chép Client ID và Client Secret vào Worker secrets, từng giá trị khi lệnh yêu cầu:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

6. Khi muốn cho nhiều người dùng, cấu hình audience phù hợp và hoàn thành quy trình publish/xác minh của Google nếu cần.
7. Kiểm tra đăng nhập 2 tài khoản Google khác nhau: tài khoản A tạo địa chỉ riêng, đăng xuất, B đăng nhập và thử mở/tạo lại địa chỉ A. Cả khi biết chính xác địa chỉ B vẫn không được đọc.

Không chia sẻ client secret, session cookie hoặc token Google.

## 5. Thêm một domain khác

Với domain khác cũng được quản lý trong Cloudflare cùng tài khoản, bật Email Routing và định tuyến catch-all về **cùng Worker** như mục 3. Chỉ sau khi routing hoạt động mới chạy lệnh thêm domain vào database (thay example.net bằng domain thật, dùng chữ thường):

```bash
npx wrangler d1 execute daicanau-tempmail --remote --command "INSERT INTO domains(name) VALUES ('example.net') ON CONFLICT(name) DO UPDATE SET enabled=1"
```

Tên mới sẽ xuất hiện trong dropdown tự động, không cần deploy lại frontend. Để tạm ngừng tạo email mới và nhận thư trên một domain, đặt enabled=0 (hộp thư và thư cũ vẫn được giữ):

```bash
npx wrangler d1 execute daicanau-tempmail --remote --command "UPDATE domains SET enabled=0 WHERE name='example.net'"
```

Không xóa hàng domain/mailbox tùy tiện: có ràng buộc quyền sở hữu và dữ liệu liên kết. Bản này quản lý domain qua CLI, chưa có trang admin.

## 6. Thử cục bộ

```bash
npm install
npm test
npx wrangler d1 migrations apply daicanau-tempmail --local
```

Sao chép .dev.vars.example thành .dev.vars và điền RATE_SECRET ngẫu nhiên riêng cho môi trường dev. Chạy:

```bash
npm run dev
```

Mở http://localhost:8787. Muốn thử đăng nhập cục bộ thì cần thêm URI http://localhost:8787/api/auth/callback vào OAuth client và đặt hai biến Google trong .dev.vars.

Thử gửi email qua endpoint local của Wrangler (chỉ dùng ở máy dev): xem tài liệu Cloudflare "Test email routing locally", đường dẫn bên dưới.

## 7. Giới hạn trước khi mở dịch vụ cho nhiều người dùng

- Bản MVP nhận thư văn bản, có chuyển HTML thành văn bản cơ bản; không render HTML thật, không tải ảnh từ xa, không thực thi script/link.
- Giới hạn mỗi thư gốc 2 MiB và phần văn bản 120.000 ký tự; chỉ lưu số lượng đính kèm, chưa lưu/tải file. Nội dung dài có thể bị cắt.
- Chỉ nhận thư, không gửi/reply.
- Google OAuth là phương thức đăng nhập duy nhất; không có username/password, khôi phục mật khẩu riêng hay trang quản trị.
- Rate limit tạo địa chỉ/đăng nhập cơ bản. Chưa có CAPTCHA, quota từng hộp thư, lọc spam nâng cao, backup/khôi phục hay audit logging. Cần bổ sung trước khi quảng bá công khai.
- API có phân trang; giao diện danh sách email riêng tối đa 200 địa chỉ.
- Trên Free plan cần theo dõi quota D1, CPU Worker và Email Routing. Dung lượng DB sẽ tăng vì không tự xóa thư. Không nên cam kết miễn phí vô hạn.
- Địa chỉ công khai **không phải bí mật**. Không dùng dịch vụ cho mã khôi phục hay thông tin nhạy cảm của tài khoản chính.
- Test sử dụng Node SQLite và mô phỏng parser/OAuth, chưa khẳng định triển khai thực tế, DNS, TLS, Cloudflare D1, Google OAuth hay MIME đã được thử end-to-end.

## Tài liệu chính thức

- Email Routing: https://developers.cloudflare.com/email-service/get-started/route-emails/
- Email Worker handler: https://developers.cloudflare.com/email-service/api/route-emails/email-handler/
- Quy tắc routing: https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/
- D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- Local testing: https://developers.cloudflare.com/email-service/observability/local-development/routing/
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Google OAuth web server: https://developers.google.com/identity/protocols/oauth2/web-server
