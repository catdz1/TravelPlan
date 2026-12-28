# TravelPlan

## 1. Giới thiệu

TravelPlan giúp các nhóm bạn lập lịch trình du lịch trên máy tính, theo dõi ngân sách và chia tiền. Giai đoạn 1 chạy ở phía trình duyệt và lưu dữ liệu bằng `localStorage`.

Chuyến đi mẫu là **Đà Nẵng – Hội An 4 Ngày 3 Đêm (09/01/2027 – 12/01/2027)**.

## 2. Sáu màn hình và tính năng chính

| Mã | Màn hình | Đường dẫn | Tính năng |
| --- | --- | --- | --- |
| SCR-01 | Lịch trình | `/itinerary` | Kéo thả bằng `@dnd-kit`, sửa hoạt động, xem tuyến MapLibre với OSRM và Haversine dự phòng. |
| SCR-02 | Khám phá | `/explore` | Tìm kiếm, lọc, sắp xếp và thêm nhiều địa điểm vào một ngày. |
| SCR-03 | Chi tiết địa điểm | `/places/[id]` | Xem ảnh, bản đồ, đánh giá, địa điểm lân cận và thêm hoạt động theo giờ. |
| SCR-04 | Tổng quan | `/overview` | Sửa thông tin chuyến đi, xem lịch từng ngày, ghi chú và đánh dấu đồ cần mang. |
| SCR-05 | Ngân sách | `/budget` | Quản lý khoản chi, biểu đồ vành khuyên Recharts, tối ưu giao dịch chia tiền và xuất `.csv` có UTF-8 BOM. |
| SCR-06 | Chia sẻ | `/share` | Quản lý thành viên, xem trước lịch trình, xuất `.ics`, in hoặc lưu PDF với `@media print`. |

## 3. Công nghệ sử dụng

- Next.js 16.5.3 (App Router), React 19.3.1 và TypeScript 5.
- Tailwind CSS 4.3.3, Lucide React và phông Plus Jakarta Sans qua `next/font/google`.
- TanStack Query 5 cho dữ liệu, Zustand 5 cho trạng thái giao diện, React Hook Form 7 và Zod 4 cho biểu mẫu.
- `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, Recharts 3 và MapLibre GL JS 6.

## 4. Cài đặt và chạy cục bộ

Cài Node.js và npm, sau đó chạy tại thư mục chứa `package.json`.

```bash
npm install
npm run dev
```

Mở [TravelPlan trên máy](http://localhost:3000). Trang chủ tự chuyển sang `/overview`.

## 5. Cấu trúc thư mục và kiến trúc dữ liệu

```text
src/
├── app/          Các trang, bố cục và kiểu hiển thị chung
├── components/   Điều hướng, thành phần giao diện và nhà cung cấp dữ liệu
├── features/     Thành phần riêng cho từng màn hình
├── hooks/        Đọc và cập nhật dữ liệu qua TanStack Query
├── services/     Thao tác dữ liệu và lưu trữ trên trình duyệt
├── store/        Trạng thái giao diện trong Zustand
├── lib/          Tính toán, định dạng, định tuyến và xuất tệp
├── types/        Kiểu dữ liệu dùng chung
└── data/         Dữ liệu mẫu trong seed.ts
```

Ứng dụng dùng một nguồn dữ liệu duy nhất (Single Source of Truth). Các màn hình tính tổng từ hoạt động và khoản chi gốc. Zustand chỉ giữ trạng thái giao diện như ngày đang chọn và giỏ địa điểm.

Dữ liệu nằm ở khóa `travelplan:v2:state` với `version: 2`. Để khôi phục mẫu, mở DevTools → Application → Local Storage, chọn đúng trang, xóa riêng khóa này rồi tải lại. Trong mã, có thể gọi `resetDemoData()` từ `src/services/storage.ts`. Cả hai cách đều làm mất các chỉnh sửa cục bộ của bản v2.

## 6. Ghi chú dữ liệu demo và bản đồ

- Dữ liệu chỉ lưu trên trình duyệt hiện tại. Chưa có máy chủ ứng dụng, xác thực hay gửi thư mời thật.
- Chỉ thành viên đã tham gia được tính khi chia tiền. Khoản chờ xác nhận chứng từ vẫn được tính vào tổng chi và công nợ.
- MapLibre dùng bản đồ nền OpenFreeMap. Khi mất mạng hoặc dịch vụ OSRM công khai không trả về tuyến, ứng dụng ước lượng khoảng cách đường bộ bằng Haversine nhân 1,25 và nối các điểm bằng nét đứt.
- Để xuất PDF, chọn lưu dưới dạng PDF trong hộp thoại in của trình duyệt. Để đưa lịch trình vào Google Calendar hoặc Apple Calendar, tải và nhập tệp `.ics`.

## 7. Bổ sung ảnh địa điểm (tùy chọn)

Đối chiếu các đường dẫn trong `src/data/seed.ts` với `public/images/` cho kết quả sau.

| Thư mục | Tệp đã có | Tệp còn thiếu |
| --- | --- | --- |
| `places/` | `hoi-an-1.jpg`, `hoi-an-2.jpg`, `hoi-an-3.jpg`, `hoi-an-4.jpg`, `cho-dem-hoi-an-1.jpg`, `rung-dua-1.jpg` | `my-khe-1.jpg`, `my-khe-2.jpg`, `be-man-1.jpg`, `cau-rong-1.jpg`, `ba-na-1.jpg`, `ba-na-2.jpg`, `mi-quang-1.jpg`, `ngu-hanh-son-1.jpg`, `cho-han-1.jpg` |
| `avatars/` | `minh-anh.jpg`, `hoang-nam.jpg`, `tuan-kiet.jpg`, `thao-vy.jpg`, `reviewer-1.jpg`, `reviewer-2.jpg` | `reviewer-3.jpg` |
| `trips/` | `danang-cover.jpg` | Không thiếu |

Thư mục `trips/` còn có hai ảnh bìa tùy chọn ngoài dữ liệu mẫu là `heritage.jpg` và `hoi-an.jpg`.

Khi thiếu ảnh địa điểm, `<SafeImage/>` hiển thị nền nhạt và biểu tượng theo hạng mục. Sau khi chép ảnh vào `public/images/places/`, thêm tên tệp bỏ đuôi `.jpg` vào tập `files` trong `src/features/places/PlaceImage.tsx`. Nếu bổ sung `reviewer-3.jpg`, bỏ quy tắc thay bằng `thao-vy.jpg` trong `src/features/places/Information.tsx`.

## 8. Lộ trình Giai đoạn 2 (dự kiến)

Xây dựng API phía máy chủ với PostgreSQL và Prisma, triển khai xác thực và phân quyền theo vai trò (RBAC), gửi lời mời qua email và đồng bộ dữ liệu giữa các thiết bị.

## 9. Kiểm thử & CI

CI dùng Node.js 22. Chạy `npm run db:generate` sau khi cài gói để sinh Prisma Client trước khi kiểm tra kiểu hoặc build. Bước này không cần kết nối PostgreSQL. Sau khi cài các gói, chạy `npx playwright install chromium` lần đầu hoặc sau khi nâng phiên bản Playwright.

```bash
npm run typecheck  # Kiểm tra kiểu TypeScript
npm run lint       # Kiểm tra mã với ESLint
npm test           # Chạy kiểm thử đơn vị với Vitest
npm run build      # Dựng bản phát hành
npm run test:e2e   # Khởi động máy chủ và kiểm thử sáu màn hình trên Chromium
```

Dùng `npm run test:watch` để tự kiểm tra lại khi sửa mã. Playwright dùng lại máy chủ cục bộ ở cổng 3000 nếu có. Để kiểm tra đúng bản vừa dựng, dừng máy chủ phát triển hoặc đặt biến môi trường `PORT` thành một cổng trống. Bản dựng cần tải phông từ Google Fonts. Khi kiểm thử, Playwright giả lập OpenFreeMap và OSRM, đồng thời chặn các yêu cầu ra ngoài khác.

Workflow [TravelPlan CI](.github/workflows/ci.yml) chạy khi đẩy mã lên `main`, mở hoặc cập nhật yêu cầu hợp nhất vào `main`, hoặc kích hoạt thủ công.

- **quality** kiểm tra kiểu, lint, chạy Vitest và dựng ứng dụng.
- **e2e** chỉ chạy sau khi `quality` đạt. Job dựng lại trên máy riêng để tránh chuyển thư mục `.next` giữa hai máy. Cả hai bước dựng đều ghi thời gian thực tế vào nhật ký. Khi có lỗi, GitHub lưu báo cáo Playwright và kết quả kiểm thử trong 7 ngày.
- **audit** chạy song song với `quality` để kiểm tra các gói dùng khi chạy ứng dụng. Cảnh báo từ job này không chặn hợp nhất.
