# Daicanau Mail V2.4.1 — cumulative recovery patch

## Lỗi đã xác định
Console: The requested module './email-viewer.js' does not provide an export named 'mountEmailFrame'.
App V2.3/V2.4 yêu cầu export mountEmailFrame, nhưng module email-viewer V2.2 không có hàm này. Nguyên nhân trực tiếp là các file trình duyệt nhận không cùng phiên bản; có thể do cài patch V2.4 lên V2.2, deploy thiếu file, hoặc cache. Đó là lỗi ES module trước khi init chạy, nên website đứng ở boot spinner. Cloudflare Insights beacon bị CSP chặn là cảnh báo khác, không phải nguyên nhân treo. Không nới CSP của app.

## Cách cập nhật (từ V2.2, V2.3 hoặc V2.4)
1. Sao lưu thư mục project đang chạy. Giải nén TOÀN BỘ nội dung ZIP này vào root project (nơi có wrangler.toml), ghi đè các file trùng tên. Không giải nén vào thư mục con. Đây là bản vá gộp, chứa các file public và src đầy đủ, các migrations, test và bridge, không cần cài các patch trước riêng lẻ. Không chứa wrangler.toml, secret, database backup, node_modules hay các file nhạc cũ; giữ nguyên chúng trong project.
2. Nếu chưa cài phụ thuộc, chạy npm.cmd install. Sau đó:
```powershell
npm.cmd test
npm.cmd run deploy
```
Kiểm tra đúng tên Worker, D1 và account hiện tại. Với V2.2 trở lên đã chạy migration 0004: không chạy migration nữa. Nếu nguồn vẫn ở V2.1 và 0004 chưa áp dụng, sao lưu D1, kiểm tra migrations list và áp dụng migration 0004 theo README-V2.2 trước khi deploy; không thực hiện SQL thủ công lần hai. Không tạo DB mới, sửa DNS hoặc thay đổi secrets.
3. Mở mail.daicanau.site; nhấn Ctrl+F5 (hoặc thử cửa sổ ẩn danh). Footer phải là V2.4.1. Kiểm tra mở menu và đọc thư cũ có HTML. Nếu vẫn nhận JS lỗi cũ, mở DevTools > Network, bật Disable cache, reload; kiểm tra boot.js?v=2.4.1, app.js?v=2.4.1 và email-viewer.js?v=2.4.1 khi mở thư. Nếu có Cloudflare Cache Rule đang ép cache JS/HTML, kiểm tra/purge chỉ các asset frontend bị stale. Không xóa database.

## Thay đổi
- Versioned URL cho entry, CSS, sidebar module, admin UI và các asset đọc mail.
- Module đọc HTML tải khi mở thư, không còn static named import làm toàn bộ trang chết khi email-viewer cũ. Nếu không tải được hoặc thiếu hàm phù hợp, hiển thị plain text an toàn.
- Bootstrap có thông báo lỗi và nút tải lại nếu một module thiết yếu không thể load, không để quay vô hạn vì lỗi import.
- Worker gửi no-store cho file JS/CSS/HTML; không đổi CSP của app, không nới quyền cho script beacon.
- Bản vá vẫn giữ menu accordion V2.4, trình đọc HTML V2.3, dữ liệu thư, OTP, theme, admin và đa miền.
- Test frontend entry liên kết thật module graph trong Node với DOM stub, test tình huống module V2.2 thiếu export, module không tải được, cache header và regression trước. Chưa kiểm thử bằng trình duyệt/deploy Cloudflare live.

## Hoàn tác
Nếu cần khôi phục dịch vụ nhanh, dùng bản source/deployment đã chạy ổn ngay trước khi deploy lỗi. Không xóa hoặc reset D1 để sửa lỗi JavaScript.
