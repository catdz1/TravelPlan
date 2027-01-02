# TravelPlan

## 1. Giới thiệu

TravelPlan giúp nhóm bạn lập lịch trình, theo dõi ngân sách và chia tiền. Khách có thể đăng ký hoặc đăng nhập tại `/`. Liên kết `/s/[shareToken]` chỉ cho xem lịch trình đã công khai.

Sau khi đăng nhập, nếu không có đích nội bộ cụ thể, ứng dụng ưu tiên chuyến mở lần cuối còn quyền truy cập, rồi đến chuyến cập nhật gần nhất. Nếu chưa xác minh email hoặc chưa có chuyến, bạn vào `/workspace/itinerary`.

**Phạm vi hiện tại chỉ gồm phát triển cục bộ.** Triển khai production, cấu hình Facebook OAuth, gửi email thật và thiết lập HTTPS/cookie `Secure` nằm ngoài phạm vi.

## 2. Sáu màn hình và tính năng chính

| Mã | Màn hình | Đường dẫn | Tính năng |
| --- | --- | --- | --- |
| SCR-01 | Lịch trình | `/trips/[tripId]/itinerary` | Kéo thả bằng `@dnd-kit`, sắp xếp bằng bàn phím hoặc nút Đưa lên/Đưa xuống. Bản đồ MapLibre dùng OSRM cho Ô tô, Haversine × 1,25 khi cần dự phòng và đường chim bay cho Đi bộ. |
| SCR-02 | Khám phá | `/explore` và `/trips/[tripId]/explore` | Tìm tiếng Việt có hoặc không dấu, lọc theo khu vực và 6 lựa chọn mức giá, sắp xếp theo khoảng cách từ điểm mốc và thêm nhiều địa điểm vào một ngày. |
| SCR-03 | Chi tiết địa điểm | `/places/[id]` | Xem ảnh, bản đồ, đánh giá, địa điểm lân cận và thêm hoạt động theo giờ. |
| SCR-04 | Tổng quan | `/trips/[tripId]/overview` | Sửa thông tin chuyến đi, xem lịch từng ngày, ghi chú và đánh dấu đồ cần mang. |
| SCR-05 | Ngân sách | `/trips/[tripId]/budget` | Quản lý khoản chi, biểu đồ vành khuyên Recharts, tối ưu giao dịch chia tiền và xuất `.csv` có UTF-8 BOM. |
| SCR-06 | Chia sẻ | `/trips/[tripId]/share` | Quản lý thành viên, xem trước lịch trình, xuất `.ics`, in hoặc lưu PDF với `@media print`. |

Khi tab hiển thị, TanStack Query kiểm tra chi tiết chuyến mỗi 15 giây. Polling tạm dừng khi mất mạng, đang nhập, kéo thả, ghi dữ liệu hoặc còn xung đột lưu. Giao diện phân biệt 8 trạng thái gồm đang tải, trống, lỗi, ngoại tuyến, xung đột, bản nháp chưa lưu, đang lưu và đã lưu. Hết thời gian chờ, lỗi phiên và lỗi quyền có thông báo và hành động phù hợp.

Danh mục có **64 địa điểm thuộc 10 khu vực** và **5 đánh giá mẫu**. Bộ lọc gộp Đà Nẵng (7 điểm) và Hội An (3 điểm), còn PostgreSQL giữ `city` gốc. Cả 54 điểm bổ sung dùng `ticketPrice: null` để biểu thị chưa cập nhật giá và tọa độ gần đúng. Giao diện hiển thị nhãn dữ liệu, nguồn tham khảo và ghi công ảnh.

**63/64 địa điểm** có ảnh cục bộ trong `public/images/places/`. Danh mục giữ 15 ảnh cũ và bổ sung 53 JPEG từ Wikimedia Commons, mỗi ảnh rộng 800px, tổng khoảng 6,11 MiB. Vườn quốc gia Phú Quốc dùng nền và biểu tượng dự phòng Meridian.

## 3. Công nghệ sử dụng

- Next.js 16.5.3 (App Router), React 19.3.1 và TypeScript 5.
- REST API qua Route Handlers, Prisma 7.10.1 và PostgreSQL 16 trên CI.
- Tailwind CSS 4.3.3, Lucide React 1.96.0 và phông Plus Jakarta Sans qua `next/font/google`.
- TanStack Query 5 cho dữ liệu, Zustand 5 cho trạng thái giao diện, React Hook Form 7 và Zod 4 cho biểu mẫu.
- `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, Recharts 3.11.3 và MapLibre GL JS 6.23.1.
- Vitest 5.1.2 và Playwright 1.66.1 với Chromium.

## 4. Cài đặt và chạy cục bộ

Dùng Node.js 22 và PostgreSQL. Tạo DB phát triển `travelplan` và sao chép `.env.example` thành `.env.local`. Đặt `DATABASE_URL` cho DB này, `APP_URL=http://localhost:3000` và hai khóa ngẫu nhiên khác nhau `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (mỗi khóa ít nhất 32 ký tự). Chỉ dùng `COOKIE_SECURE=false` với HTTP cục bộ.

```bash
npm ci
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Lệnh `npm run db:seed` thêm hoặc cập nhật địa điểm và đánh giá mẫu theo ID cố định. Chạy lại cũng cập nhật đường dẫn ảnh và ghi công. Mở `http://localhost:3000`, đăng ký rồi mở URL sau `Liên kết TravelPlan:` trong terminal chạy `npm run dev`. Khi trang `/verify-email` báo thành công, bạn có thể tạo chuyến tại `/trips/new`. Xem [kiến trúc](ARCHITECTURE.md) và [quy tắc bảo mật](SECURITY.md).

Ảnh danh mục bổ sung phải có giấy phép mở từ Wikimedia Commons. Lưu ảnh cục bộ và khai báo tác giả, giấy phép và nguồn trong `src/lib/place-photos.ts` để seed và giao diện dùng chung.

## 5. Kiểm thử & CI

CI dùng Node.js 22. Chạy `npm run db:generate` sau khi cài gói để sinh Prisma Client trước khi kiểm tra kiểu hoặc build. Bước này không cần kết nối PostgreSQL. Sau khi cài các gói, chạy `npx playwright install chromium` lần đầu hoặc sau khi nâng phiên bản Playwright.

```bash
npm run typecheck  # Kiểm tra kiểu TypeScript
npm run lint       # Kiểm tra mã với ESLint
npm test           # Chạy kiểm thử đơn vị với Vitest
npm run build      # Dựng bản phát hành
npm run test:e2e   # Khởi động máy chủ và kiểm thử sáu màn hình trên Chromium
```

Dùng `npm run test:watch` để tự kiểm tra lại khi sửa mã. Playwright khởi động riêng máy chủ production trên cổng 3000 hoặc cổng trống do `PORT` chỉ định. Bộ kiểm thử dùng khóa tạm, mô phỏng truy vấn phiên và API, không cần PostgreSQL. Bản dựng cần tải phông từ Google Fonts.

### Kiểm thử tích hợp PostgreSQL

Tạo DB trống `travelplan_test` trên một cụm PostgreSQL tạm riêng ở máy cục bộ. Dùng một terminal mới và thay tài khoản, mật khẩu, cổng trong ví dụ cho khớp cụm tạm. Kiểm tra tên DB **trước khi chạy migration** vì bộ kiểm thử chỉ kiểm tra URL sau bước này. Không dùng DB phát triển `travelplan`. Thư mục [`prisma/migrations/`](prisma/migrations/) có **9 migration**, mới nhất là `20270101090000_place_provenance`.

```powershell
$env:DATABASE_URL = "postgresql://tester:password@localhost:5432/travelplan_test"
npm run db:generate
npx prisma migrate deploy
npm run test:integration
```

Trên Bash, dùng `export DATABASE_URL="postgresql://tester:password@localhost:5432/travelplan_test"` rồi chạy ba lệnh tương tự. Bộ kiểm thử chỉ nhận `localhost`, `127.0.0.1` hoặc `[::1]` với đúng tên DB, không có tham số truy vấn hoặc fragment. Các ca tự tạo và dọn dữ liệu thử, không cần chạy seed. `vitest.integration.config.ts` đặt `fileParallelism: false` vì các file dùng chung schema. Sau khi kiểm thử, đóng terminal đã đặt `DATABASE_URL`, dừng và dọn cụm tạm.

### E2E với PostgreSQL thật

Chạy các lệnh sau theo thứ tự. Dùng `npx playwright test --workers=3` nếu muốn giới hạn số worker của bộ mock cục bộ.

```bash
npm run build
npm run test:e2e:real
```

Runner `tests/e2e-real/run.mjs` cần các lệnh PostgreSQL `initdb`, `pg_ctl`, `createdb` trong PATH và Chromium đã cài. Runner tạo cụm mới trên loopback, áp dụng migration, seed, chạy Next.js trên cổng 3100 mặc định (đổi qua `E2E_REAL_PORT)), rồi dừng máy chủ và xóa cụm `travelplan_test`.

### GitHub Actions

Workflow [TravelPlan CI](.github/workflows/ci.yml) chạy khi đẩy mã lên `main`, mở hoặc cập nhật yêu cầu hợp nhất vào `main`, hoặc kích hoạt thủ công.

- **quality** kiểm tra kiểu, lint, chạy Vitest và dựng ứng dụng.
- **e2e** chỉ chạy sau khi `quality` đạt. Job dựng lại trên máy riêng để tránh chuyển thư mục `.next` giữa hai máy. Cả hai bước dựng đều ghi thời gian thực tế vào nhật ký. Khi có lỗi, GitHub lưu báo cáo Playwright và kết quả kiểm thử trong 7 ngày.
- **integration** chạy song song với `quality` trên PostgreSQL `postgres:16-alpine`. Job đợi `pg_isready`, chạy `npm ci`, `npx prisma generate`, `npx prisma migrate deploy`, `npm run test:integration` và kết thúc bằng bước `npm audit --omit=dev --audit-level=high`.

Kiểm chứng cục bộ cuối Phase 6 đạt 193 unit test, 55 integration test, 132 Playwright mock và 7 E2E với PostgreSQL thật. Typecheck, lint và build cũng đạt.

### Phạm vi & giới hạn hiện tại

- Development only. Deployment, cấu hình Facebook OAuth, email thật, HTTPS và reverse proxy thuộc giai đoạn triển khai.
- Ưu tiên desktop `1280×720` và `1440×900`. Bộ Playwright kiểm tra bố cục ở `768px` và `390×844`. Thiết kế riêng cho tablet/mobile, WebKit và kiểm thử với NVDA/JAWS chưa nằm trong phạm vi đã xác minh.
- 54 điểm bổ sung có tọa độ tham khảo. Vườn quốc gia Phú Quốc đang thiếu ảnh có giấy phép mở. Tuyến Đi bộ và thời gian đi bộ là ước lượng theo đường chim bay.
- Đo lại tìm kiếm khi danh mục tiến gần 1.000 điểm trước khi cân nhắc cột `searchText` hoặc index mới.
