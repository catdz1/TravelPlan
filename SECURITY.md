# Bảo mật TravelPlan

Khách chỉ được xem trang giới thiệu, các trang xác thực và lịch trình được chia sẻ công khai. Proxy kiểm tra chữ ký JWT và phiên chưa bị thu hồi trước khi chuyển hướng. API địa điểm yêu cầu đăng nhập và trả 401 kèm `Cache-Control: no-store` cho khách. Mỗi API nội bộ tự kiểm tra phiên và quyền.

## Tài khoản và phiên

- Mật khẩu dùng `crypto.scrypt` của Node.js với N=16384, r=8, p=1, salt ngẫu nhiên 16 byte và khóa 64 byte. So sánh bằng `timingSafeEqual`. Giới hạn tần suất theo IP và endpoint trong bộ nhớ. Trước khi triển khai nhiều instance, dùng Redis, cấu hình proxy ghi đè header IP và bổ sung giới hạn theo tài khoản. Đăng nhập sai và quên mật khẩu trả thông báo chung. Đăng ký email trùng trả 409.
- JWT access có hạn 15 phút. Kiểm tra chữ ký, danh sách thuật toán được phép, issuer, audience và hạn dùng. Tách riêng hai secret ngẫu nhiên cho access và refresh. Thay các giá trị mẫu trước khi triển khai xác thực.
- Refresh token có hạn 7 ngày. Chỉ lưu hash SHA-256 của token ngẫu nhiên có entropy cao. Khi đổi token, trong cùng giao dịch kiểm tra hạn, thu hồi bản cũ có điều kiện và ghi token kế tiếp cùng `familyId`, nối qua `replacedByTokenId`. Nếu phát hiện dùng lại token đã đổi, thu hồi cả họ token và yêu cầu đăng nhập lại. Đăng xuất phải thu hồi phiên trên server và xóa cookie.
- Cookie dùng `HttpOnly`, `SameSite=Lax` và không đặt Domain rộng. `tp_access_token` dùng `Path=/`, `tp_refresh_token` dùng `Path=/api/auth`. Chỉ dùng `COOKIE_SECURE=false` với HTTP cục bộ. Production bắt buộc HTTPS và `Secure` với `COOKIE_SECURE=true`. Kiểm tra Origin và bảo vệ CSRF cho thao tác ghi dùng cookie. Không lưu token phiên vào localStorage.

## OAuth và liên kết tài khoản

- Google dùng Authorization Code với PKCE S256 và `state`. Facebook dùng `state`. Gắn state ngẫu nhiên với phiên khởi tạo, kiểm tra hạn và chỉ dùng một lần. Giới hạn redirect URI theo cấu hình. Xác thực thông tin nhà cung cấp trên server và nhận diện qua cặp provider và providerAccountId.
- Khi Facebook không trả email, cấp phiên giới hạn để hoàn tất hồ sơ tại `/complete-profile`, yêu cầu nhập và xác minh email trước khi tạo phiên đầy đủ.
- Để tránh chiếm tài khoản đăng ký trước, không tự liên kết OAuth theo email trùng với tài khoản mật khẩu chưa xác minh. Yêu cầu chứng minh quyền sở hữu cả hai danh tính trước khi liên kết.

## Quyền truy cập dữ liệu

- Với mọi `/api/trips/[tripId]/**`, xác thực phiên và tra TripMember theo cả userId và tripId từ DB. VIEWER chỉ đọc, EDITOR được sửa nội dung, OWNER quản lý thành viên và chia sẻ. Kiểm tra quyền từng thao tác và giới hạn cả truy vấn bản ghi con theo chuyến để chống IDOR. Không tin role, userId hoặc tripId do trình duyệt tự khai.
- Từ chối lời mời OWNER. Chỉ tạo TripMember cho User thật sau khi chấp nhận lời mời còn hiệu lực đúng email đã xác minh, trong cùng giao dịch cập nhật lời mời. Chỉ chia tiền giữa các TripMember của cùng chuyến. Không đưa lời mời đang chờ vào phép chia.
- Với `/s/[shareToken]`, kiểm tra token hiện hành và PUBLIC trong DB. Chọn rõ trường được phép trả về ngay trên server. Loại bỏ toàn bộ Note, ghi chú hoạt động, email thành viên, Expense và SettlementRecord khỏi HTML, dữ liệu React và JSON. Vô hiệu hóa liên kết khi chuyển sang PRIVATE.
- Giữ `cacheComponents` và `partialPrefetching` trong `next.config.ts`. Route Handler và trang riêng phải xác thực động mỗi request, trả `Cache-Control: no-store` cho phản hồi cá nhân. Đọc phiên trong phạm vi request, tách phần động bằng Suspense khi cần. Không đưa dữ liệu riêng vào `use cache`, HTML tĩnh hay cache dùng chung. Cache chi tiết dùng khóa tài khoản và chuyến. `AuthProvider` bỏ dữ liệu truy vấn riêng khi danh tính thay đổi hoặc đăng xuất. Header `X-Place-View: summary` chỉ chọn dạng phản hồi, quyền vẫn do máy chủ xác minh.

## Đầu vào, cấu hình và nhật ký

- Dùng Zod phía server cho params, query, body và dữ liệu ngoài. Giới hạn độ dài, số tiền, ngày giờ và các giá trị enum. Dùng truy vấn tham số hóa qua Prisma. Không ghép chuỗi SQL từ input. Khi xuất CSV, escape dấu ngoặc kép, dấu phẩy, xuống dòng và vô hiệu hóa ô có thể thành công thức với các tiền tố `=`, `+`, `-`, `@` kể cả sau khoảng trắng.
- `catalogQuery` trong `src/lib/validation/trip.ts` kiểm tra giá, phân trang, tọa độ và độ dài từ khóa của `/api/places`. Tham số không hợp lệ trả HTTP 400. Truy vấn đếm địa điểm trong `src/server/services/trips.ts` dùng tagged template `$queryRaw` truyền `user.id` dưới dạng tham số.
- `sourceLink` trong `src/lib/place-info.ts` cho phép `http:` hoặc `https:` và loại URL chứa thông tin đăng nhập. `Provenance.tsx` mở các liên kết nguồn và giấy phép bằng `rel="noopener noreferrer"`. URL ghi công Commons đến từ metadata cố định.
- Ảnh seed lưu cục bộ. `prisma/validate-catalog.ts` kiểm tra đường dẫn dưới `/images/places/`, phần mở rộng `jpg`, `webp`, `png`, sự tồn tại và kích thước tệp lớn hơn 0. Ảnh của điểm mới cần ghi công. `PlaceImage.tsx` dùng allowlist cục bộ kết hợp `src/lib/place-photos.ts`. Helper hiển thị `photos()` còn nhận URL `https://`; validator seed từ chối hotlink.
- Giữ bí mật trong biến môi trường hoặc `.env.local` trên máy cá nhân. Không commit tệp này, không dùng tiền tố NEXT_PUBLIC cho khóa bí mật. Chỉ đưa placeholder vào `.env.example`.
- Token mời, xác minh email và đặt lại mật khẩu phải ngẫu nhiên, có hạn, đúng mục đích, dùng một lần và chỉ lưu hash. Tạo link từ APP_URL đã kiểm soát. Trong dev cục bộ có thể in link ra console server để thử. Production gửi qua kênh email, che token, URL nhạy cảm, cookie và mật khẩu trong log ứng dụng, proxy và công cụ theo dõi lỗi.

Quét 40 client chunk JS của bản build Phase 6 cho 0 kết quả với các dấu hiệu `PrismaClient`, `DATABASE_URL` và `expense_requests`. Quét chuỗi là kiểm tra vệ sinh bundle. Cách ly dữ liệu dựa vào kiểm tra quyền phía máy chủ và kiểm thử hợp đồng API.

Phạm vi hiện tại là development. Trước khi triển khai cần cấu hình OAuth cho môi trường đích, email thật, HTTPS và reverse proxy, cookie Secure, giới hạn tần suất phân tán và kiểm thử bảo mật chuyên sâu.

Tham khảo [OWASP về lưu mật khẩu](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP về phiên](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) và [RFC 9700 về OAuth](https://www.rfc-editor.org/rfc/rfc9700.html).
