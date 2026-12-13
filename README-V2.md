# DAICANAU MAIL V2.0 — TẾT ĐINH MÙI EDITION

Bản ZIP cập nhật cho dự án Cloudflare Workers + D1 V1.1. Giải nén **nội dung** ZIP vào thư mục dự án đang chạy, không tạo project mới. Không dùng bản ZIP như cấu hình Cloudflare độc lập.

## 1. Tóm tắt

- Giao diện responsive Tết 2027, animation tùy chọn, 6 theme (Tết, Classic, Dark, Blue, Trung thu, Giáng sinh), Theme Studio trong Admin, lên lịch và lịch sử thiết lập. Hỗ trợ VI/EN với cờ và chuyển ngôn ngữ.
- Hộp thư theo đường dẫn `https://mail.daicanau.site/test@daicanau.site` (phải được tạo trước), dropdown email riêng không lặp, copy địa chỉ/URL/OTP, search, lọc chưa đọc/OTP, lịch sử, ghim, xóa thư đã chọn hoặc toàn bộ, giải phóng địa chỉ riêng hoặc địa chỉ công khai đã tạo khi đăng nhập. Public guest cũ không gắn owner, chỉ admin có quyền xóa các địa chỉ đó.
- Username/password, avatar, hiện và copy mật khẩu, đổi mật khẩu. Mật khẩu gốc chỉ nằm trong bộ nhớ tab sau đăng nhập/đăng ký/đổi mật khẩu, không lưu ở localStorage, D1 hay cookie. Tải lại trang sẽ yêu cầu nhập lại mật khẩu để hiển thị. Không có email recovery. Password hash V1 được nâng cấp khi đăng nhập thành công; giữ nguyên mật khẩu tối thiểu 10 ký tự của V1.1.
- Domain Directory; official, community, private (chỉ tài khoản chủ domain), members-only (cần đăng nhập). Member có thể mở public mailboxes của members-only domain nhưng khách không được mở. Xác minh TXT + MX, test nhận thư, admin duyệt; tên miền từ tài khoản khác sử dụng bridge Worker riêng. Bridge mã nguồn trong thư mục bridge/ và người dùng tải ở trang Custom Domain.
- API Docs và API key read/read+write có ngày hết hạn, thu hồi, hash key và giới hạn truy cập; chỉ API key thuộc người sở hữu được truy cập hộp thư của họ.
- Ticket support/abuse, Contact, FAQ, Terms, Privacy, Acceptable Use, Status, Changelog; CMS sửa nội dung trang tĩnh ở cả VI/EN. Công cụ TOTP 6 chữ số Base32 chạy trong browser (không phải bật 2FA cho tài khoản đăng nhập).
- Admin Dashboard, quản lý tài khoản, khóa người dùng, domain, hộp thư, API key, ticket, audit, IP block, banner, maintenance, theme, CMS. Admin UI không hiển thị nội dung thư riêng/mật khẩu; chủ hạ tầng D1 vẫn có quyền đọc dữ liệu trực tiếp.
- Service worker network-only, không cache API hoặc nội dung thư; thông báo trình duyệt khi web đang mở.

## 2. Cực kỳ quan trọng — trước khi cài

Bản patch **không chứa** wrangler.toml chính, file secrets, package.json chính, migrations 0001/0002. Không xóa thư mục project, database, Worker, DNS, MX, Catch-all hay Custom Domain đang có. Main Worker tên daicanau-tempmail, D1 tên daicanau-tempmail, PUBLIC_ORIGIN và database_id giữ nguyên từ dự án thực tế. Bên trong bridge/ chỉ có file .example riêng, không phải cấu hình chính.

Mật khẩu V2 dùng hash PBKDF2 + HMAC pepper từ secret RATE_SECRET đã có. Không đổi/xóa RATE_SECRET một cách tùy tiện sau khi triển khai: mật khẩu V2 phụ thuộc khóa này. Không chia sẻ secret.

Chạy từng bước trong Terminal PowerShell của VS Code. Ví dụ thư mục dự án thực tế:

```powershell
cd "E:\Code\Temp mail\daicanau-tempmail"
```

### Bước 1 — Sao lưu

Copy toàn bộ thư mục project hiện tại sang thư mục khác (đặc biệt src/, public/, migrations/, test/, wrangler.toml). Sao lưu database đang dùng:

```powershell
npx.cmd wrangler d1 export daicanau-tempmail --remote --output=backup-before-v2.sql
```

Nếu lỗi, kiểm tra tài khoản Cloudflare, tên database và database_id trước rồi mới tiếp tục. Kiểm tra file backup có dữ liệu; giữ file ở nơi riêng tư ngoài public/, vì có thể chứa thư và hash mật khẩu. Có thể xem thêm D1 Time Travel trong Dashboard để biết khả năng khôi phục. Không restore đè database đang hoạt động chỉ để thử.

### Bước 2 — Giải nén patch

Mở daicanau-tempmail-v2.0-update.zip, copy tất cả thư mục và file trong ZIP vào đúng thư mục dự án. Chọn merge/replace file trùng tên. Kiểm tra wrangler.toml vẫn là file cũ, migrations vẫn có 0001, 0002 và thêm 0003_platform.sql.

### Bước 3 — Kiểm thử tùy chọn nhưng khuyến nghị

Dùng Node.js 22.13+ hoặc bản LTS mới (cần node:sqlite trong test). Không cần cài thư viện mới cho main Worker.

```powershell
node -v
npm.cmd install
npm.cmd test
```

Test sử dụng SQLite in-memory và mô phỏng D1/Email Routing; không gọi database live. Test kiểm tra môi trường DNS giả lập. Đây không phải chứng nhận an toàn hoặc test Cloudflare thật.

### Bước 4 — Migration database

```powershell
npx.cmd wrangler d1 migrations list daicanau-tempmail --remote
```

Đảm bảo 0001_initial.sql và 0002_password_auth.sql đã áp dụng từ phiên bản trước. Nếu thấy tên database hoặc migration cũ có vấn đề, DỪNG để kiểm tra backup và schema. Không chạy SQL trong 0003 hai lần thủ công.

```powershell
npx.cmd wrangler d1 migrations apply daicanau-tempmail --remote
```

Chỉ migration 0003 mới phải được áp dụng nếu V1.1 đúng chuẩn. Migration thêm cột/bảng/index/trigger, **không xóa hoặc đổi ID dữ liệu hiện có**. Các trigger xóa con chỉ hoạt động khi admin/chủ sở hữu chủ động xóa mailbox hoặc email. Hãy lưu kết quả CLI.

### Bước 5 — Deploy code, không sửa hạ tầng

```powershell
npm.cmd run deploy
```

Kiểm tra Wrangler deploy vào đúng Worker daicanau-tempmail, đúng tài khoản. Nếu CLI yêu cầu xóa/đổi route, custom domain, cron hoặc binding đang có, không chấp nhận; dừng và kiểm tra wrangler.toml. Không tạo Worker mới và không deploy thư mục bridge vào main Worker. Sau đó mở https://mail.daicanau.site/ và refresh cứng Ctrl+F5. Xác nhận Workers & Pages > daicanau-tempmail > Domains vẫn giữ mail.daicanau.site, Email Routing của daicanau.site vẫn route Catch-all như trước. Gửi mail test thật đến địa chỉ cũ đã có để kiểm tra.

**Nếu gặp lỗi sau migration:** không reset database, không xóa D1. Nếu migration thành công nhưng chưa deploy được, code V1.1 vẫn tương thích với các cột thêm. Có thể triển khai lại phiên bản Worker trước từ backup src/public nếu cần, giữ DB đã thêm cột. Nhận thư và thao tác xóa/đổi khóa sau V2 có thể không tương thích hoàn toàn khi rollback code (đặc biệt hash V2, các domain bridge), nên nên ưu tiên sửa đúng V2. Không hoàn tác database nếu chưa xác định ảnh hưởng dữ liệu mới. D1 restore chỉ thực hiện khi chủ hệ thống xác nhận và có backup dữ liệu phát sinh sau lỗi.

## 3. Bổ nhiệm Admin đầu tiên

Không tự mặc định tài khoản đầu tiên làm admin. Đăng ký/đăng nhập vào username do chính bạn kiểm soát. Trong Cloudflare D1 Dashboard > daicanau-tempmail > Console, kiểm tra username (ví dụ tài khoản test, **chỉ khi chắc chắn là tài khoản của mình**):

```sql
SELECT username, role FROM users WHERE username = 'test';
```

Nếu đúng một tài khoản thuộc bạn:

```sql
UPDATE users SET role = 'admin' WHERE username = 'test';
SELECT username, role FROM users WHERE username = 'test';
```

Thay test bằng username thật. Tránh lệnh UPDATE không có WHERE. Refresh hoặc đăng nhập lại; mở https://mail.daicanau.site/admin. Mọi API admin đều kiểm tra role bên máy chủ. Admin không thể tự khóa/tự hạ quyền từ UI; để có thêm admin, dùng quản lý Users hoặc SQL có kiểm soát.

## 4. Hướng dẫn dùng

- Khách: tạo ngẫu nhiên hoặc đặt tên, hộp thư public có thể được người khác xem bằng địa chỉ. Không dùng để lưu dữ liệu nhạy cảm.
- Thành viên: mặc định tạo private; dropdown danh sách địa chỉ của mình, bấm để mở. Hộp thư riêng không thể bị khách hoặc thành viên khác tạo lại/xem. Copy URL không cấp quyền xem hộp thư riêng.
- Quản lý địa chỉ: chọn một/nhiều hoặc All — xóa địa chỉ và thư vĩnh viễn, địa chỉ được giải phóng. Cảnh báo: một người khác có thể đăng ký địa chỉ này và nhận mail được gửi trong tương lai. Xóa thư trong inbox không giải phóng địa chỉ.
- Mật khẩu: mở menu avatar, bấm dấu **** để hiện; sau refresh trình duyệt cần nhập lại để xác thực. Nút Email|pass dùng địa chỉ đang mở và password tài khoản (nếu chưa có, yêu cầu mở hộp thư/đăng nhập lại); không đồng nghĩa mailbox có mật khẩu riêng. Clipboard có thể được đọc bởi các ứng dụng khác trên thiết bị, không lưu ở máy công cộng.
- Admin: Theme Studio xem trước, Save/Publish áp dụng global; scheduling theo thời gian trình duyệt chuyển sang timestamp; cá nhân có thể chọn theme nếu admin cho phép. Có thể tắt hiệu ứng/tuân thủ reduced motion.
- Admin CMS: sửa song ngữ các trang tĩnh Terms, Privacy, AUP, FAQ, Changelog, About. API Docs, Status, Contact/Support, Abuse chạy theo chức năng động. Contact email và Telegram chỉnh từ Settings.
- Admin Analytics: dữ liệu nhận theo ngày bắt đầu từ V2, không dựng giả thống kê lịch sử. Số lượng tài khoản, hộp thư, thư gồm dữ liệu cũ. rawBytes là tổng kích thước thư gốc được ghi nhận, không phải dung lượng D1 thực tế.
- API Key: xuất hiện một lần khi tạo, không thể khôi phục; nếu mất thì thu hồi và tạo key mới. Không nhúng key vào frontend công khai. API Docs có ví dụ.

## 5. Community Domain / Private Domain / Members Only

Không thay đổi định tuyến chính. Domain chính hiện đang nhận mail theo Email Routing cũ và tiếp tục dùng native ingress. Domain mới từ admin có thể thêm dạng official nhưng mặc định bị tắt; chỉ bật sau khi chủ hệ thống đã thiết lập định tuyến tương ứng và test.

Với người đóng góp domain, mã bridge được cung cấp tại bridge/ hoặc tải từ /custom-domain. Đọc bridge/README.md. Người đóng góp dùng **Cloudflare account của họ**, không dùng tài khoản admin của daicanau.site. Cần domain/subdomain nhận mail riêng và có quyền DNS, không thay bản ghi MX nếu domain đang phục vụ mail công việc.

- Đăng nhập để tạo request, chọn Community (khách và member), Private (chủ domain, luôn private inbox), Members Only (member).
- Thêm TXT, triển khai bridge ở tài khoản contributor, lưu BRIDGE_SECRET bằng Wrangler secret, đưa domain catch-all vào bridge, gửi test mail thật tới probe.
- Verify DNS, Admin kiểm tra TXT, MX và probe; Admin nên tự gửi thư test từ email khác rồi mới Approve. Probe ký số chứng minh bridge gửi được dữ liệu tới API; không tự nó chứng minh mail thật đã đi qua MX. Không yêu cầu API token Cloudflare của người dùng.
- Admin có thể disable domain ngay, giữ nguyên dữ liệu; health check chỉ kiểm tra dấu hiệu DNS/MX/TXT, không tự kết luận end-to-end. Cron hiện có sẽ kiểm tra tối đa 10 domain theo vòng, không thêm cron mới.
- Chủ domain cộng đồng kiểm soát tuyến nhận thư của domain, không dùng cho dữ liệu nhạy cảm. Không có kiểm chứng domain-owner tuyệt đối hoặc dịch vụ SLA.

## 6. Checklist smoke test sau deploy

- [ ] D1 còn số lượng user/mailbox/messages cũ; mở địa chỉ cũ và nội dung thư cũ.
- [ ] Đăng nhập password cũ, reload, dropdown không nhân đôi; dùng hộp thư trực tiếp qua URL.
- [ ] Guest tạo public, incognito mở được; member A tạo private, member B và guest không mở/đăng ký lại được.
- [ ] Dùng mail thử thật gửi vào public và private; OTP có thể bấm copy và hiện thông báo; không copy/thử OTP thật từ tài khoản khác.
- [ ] Thử xóa 1 thư, toàn bộ thư; test trên mailbox dùng một lần. Giải phóng địa chỉ, tài khoản B tạo lại được nhưng không thấy thư cũ.
- [ ] VI/EN, điện thoại, theme, motion, countdown, menu account, copy URL.
- [ ] Admin dashboard, role user, CMS, ticket; thử API key read-only không ghi được, revoke key không dùng được.
- [ ] Nếu muốn dùng community domain: thử một domain riêng không có mail đang hoạt động, kiểm tra đủ TXT + probe + approve, gửi email thật sau duyệt.
- [ ] D1/Workers metrics và billing; theo dõi quota. Mỗi lần refresh inbox thêm truy vấn D1; nếu lượng lớn cần tối ưu, giới hạn và theo dõi usage.

## 7. Phạm vi kiểm thử và giới hạn

Bản này đã đạt 17/17 bài test Node/SQLite, test mock API và native receipt, không có quyền cloud thật nên **chưa deploy hoặc chỉnh hạ tầng thực**, chưa nhận thư end-to-end trên Cloudflare. Máy kiểm thử thiếu Chromium executable nên chưa kiểm tra được giao diện qua trình duyệt trực tiếp. Không tuyên bố fully production-hardened.

- Đây là dịch vụ chỉ nhận mail: lưu plain text tối đa 120.000 ký tự; tối đa 2 MiB raw, lưu attachment count, chưa tải file đính kèm hoặc hiển thị HTML gốc. Không có email gửi đi.
- Không tự xóa thư theo TTL; giữ dữ liệu cũ, vẫn cần quản trị dung lượng. Backup/export/restore qua Cloudflare CLI/Console, không tự restore từ UI.
- TOTP local là công cụ tạo mã, không phải MFA của account. Không lưu secret TOTP. Đồng hồ thiết bị phải đúng.
- Status page phản ánh trạng thái API, lịch nhận và DNS hiện có, không phải hệ thống giám sát độc lập. Private/Member domain không được liệt kê public trong Status.
- Guest có thể gửi ticket và lưu mã, nhưng không tra cứu nội dung ticket công khai; thành viên xem trạng thái ticket. Admin note nội bộ, chưa hỗ trợ file đính kèm/hội thoại ticket hai chiều. Policies là mẫu nội dung ban đầu cần chủ site chỉnh cho hoạt động và quy định áp dụng.
- PWA tối giản; chưa có push khi đóng web. Một số nhãn kỹ thuật ở admin/status và category vẫn tiếng Anh.
- Admin là cấp tin cậy cao: có thể khóa/giải phóng mailbox, phân quyền tài khoản và sửa policy; Admin không có UI đọc nội dung inbox riêng nhưng người có quyền quản trị D1 có thể truy cập dữ liệu. Không có mã hóa đầu cuối.
