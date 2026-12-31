# TravelPlan

## 1. Giới thiệu

TravelPlan giúp các nhóm bạn lập lịch trình du lịch trên máy tính, theo dõi ngân sách và chia tiền. Dữ liệu chuyến đi được lưu trong PostgreSQL. Khách xem giới thiệu tại `/`, đăng ký hoặc đăng nhập. Sau khi đăng nhập, bạn vào lịch trình của chuyến cập nhật gần nhất hoặc `/workspace/itinerary` nếu chưa có chuyến. Bạn có thể khám phá, lưu địa điểm và chọn thêm địa điểm vào ngày đầu khi tạo chuyến. Liên kết `/s/[shareToken]` chỉ cho xem lịch trình đã công khai.

## 2. Sáu màn hình và tính năng chính

| Mã | Màn hình | Đường dẫn | Tính năng |
| --- | --- | --- | --- |
| SCR-01 | Lịch trình | `/trips/[tripId]/itinerary` | Kéo thả bằng `@dnd-kit`, sửa hoạt động, xem tuyến MapLibre với OSRM và Haversine dự phòng. |
| SCR-02 | Khám phá | `/explore` và `/trips/[tripId]/explore` | Tìm kiếm, lọc, sắp xếp và thêm nhiều địa điểm vào một ngày. |
| SCR-03 | Chi tiết địa điểm | `/places/[id]` | Xem ảnh, bản đồ, đánh giá, địa điểm lân cận và thêm hoạt động theo giờ. |
| SCR-04 | Tổng quan | `/trips/[tripId]/overview` | Sửa thông tin chuyến đi, xem lịch từng ngày, ghi chú và đánh dấu đồ cần mang. |
| SCR-05 | Ngân sách | `/trips/[tripId]/budget` | Quản lý khoản chi, biểu đồ vành khuyên Recharts, tối ưu giao dịch chia tiền và xuất `.csv` có UTF-8 BOM. |
| SCR-06 | Chia sẻ | `/trips/[tripId]/share` | Quản lý thành viên, xem trước lịch trình, xuất `.ics`, in hoặc lưu PDF với `@media print`. |

Khi tab hiển thị, TanStack Query làm mới chi tiết chuyến đang mở mỗi 15 giây và kiểm tra lại dữ liệu cũ khi quay về tab. Việc làm mới tạm dừng khi đang nhập, kéo thả, ghi dữ liệu hoặc chờ xử lý lỗi lưu. Khi mất quyền truy cập hoặc chuyến đã bị xóa, ứng dụng dừng hỏi lại máy chủ. Trên màn Ngân sách, nhãn cạnh tiêu đề phản ánh trạng thái lưu khoản chi và thanh toán.

## 3. Công nghệ sử dụng

- Next.js 16.5.3 (App Router), React 19.3.1 và TypeScript 5.
- Tailwind CSS 4.3.3, Lucide React và phông Plus Jakarta Sans qua `next/font/google`.
- TanStack Query 5 cho dữ liệu, Zustand 5 cho trạng thái giao diện, React Hook Form 7 và Zod 4 cho biểu mẫu.
- `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, Recharts 3 và MapLibre GL JS 6.

## 4. Cài đặt và chạy cục bộ

Dùng Node.js 22 và PostgreSQL. Tạo `.env.local` theo `.env.example`, cấu hình kết nối, APP_URL và hai khóa JWT riêng. Chạy các lệnh sau trên cơ sở dữ liệu phát triển.

```bash
npm ci
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Lệnh seed chỉ thêm hoặc cập nhật địa điểm và đánh giá. Đăng ký, xác minh email qua liên kết trong terminal phát triển rồi tạo chuyến tại `/trips/new`. Xem [kiến trúc](ARCHITECTURE.md) và [quy tắc bảo mật](SECURITY.md).

Khi thiếu ảnh địa điểm, `<SafeImage/>` hiển thị nền nhạt và biểu tượng theo hạng mục. Sau khi chép ảnh vào `public/images/places/`, thêm tên tệp bỏ đuôi `.jpg` vào tập `files` trong `src/features/places/PlaceImage.tsx`. Nếu bổ sung `reviewer-3.jpg`, bỏ quy tắc thay bằng `thao-vy.jpg` trong `src/features/places/Information.tsx`.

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

Tạo cơ sở dữ liệu trống `travelplan_test` riêng trên PostgreSQL cục bộ. Dùng một terminal mới và thay thông tin kết nối mẫu bằng tài khoản kiểm thử. Kiểm tra tên DB **trước khi chạy migration** vì bộ kiểm thử chỉ kiểm tra URL sau bước này. Không dùng DB phát triển `travelplan`. Kho hiện có 4 migration trong `prisma/migrations`.

```powershell
$env:DATABASE_URL = "postgresql://tester:password@localhost:5432/travelplan_test"
npm run db:generate
npx prisma migrate deploy
npm run test:integration
```

Trên Bash, dùng `export DATABASE_URL="postgresql://tester:password@localhost:5432/travelplan_test"` rồi chạy ba lệnh tương tự. Bộ kiểm thử chỉ nhận `localhost`, `127.0.0.1` hoặc `[::1]` với đúng tên DB, không có tham số truy vấn hoặc fragment. Các ca tự tạo và dọn dữ liệu thử, không cần chạy seed.

### GitHub Actions

Workflow [TravelPlan CI](.github/workflows/ci.yml) chạy khi đẩy mã lên `main`, mở hoặc cập nhật yêu cầu hợp nhất vào `main`, hoặc kích hoạt thủ công.

- **quality** kiểm tra kiểu, lint, chạy Vitest và dựng ứng dụng.
- **e2e** chỉ chạy sau khi `quality` đạt. Job dựng lại trên máy riêng để tránh chuyển thư mục `.next` giữa hai máy. Cả hai bước dựng đều ghi thời gian thực tế vào nhật ký. Khi có lỗi, GitHub lưu báo cáo Playwright và kết quả kiểm thử trong 7 ngày.
- **integration** chạy song song với `quality` trên PostgreSQL `postgres:16-alpine`. Job đợi `pg_isready`, chạy `npm ci`, `npx prisma generate`, `npx prisma migrate deploy`, `npm run test:integration` và kết thúc bằng bước `npm audit --omit=dev --audit-level=high`.
