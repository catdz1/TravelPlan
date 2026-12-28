# ARCHITECTURE.md — TravelPlan

Tài liệu mô tả cấu trúc thư mục, mô hình dữ liệu, luồng trạng thái và kế hoạch chuyển tiếp từ Frontend (`localStorage`) lên Full-stack.

## 1. Kiến trúc tổng thể (Giai đoạn 1: Frontend + localStorage)

```text
Page / Feature UI (src/app, src/features)
    ├── Server-like State: TanStack Query (hooks trong src/hooks/)
    │       └── Async Services (src/services/*Service.ts)
    │               └── Storage Adapter (src/services/storage.ts -> localStorage + seed.ts)
    └── Client UI State: Zustand (src/store/useUiStore.ts)
            └── exploreCartIds, selectedDayId, activeFilters, openModals
```

- **Tại sao không lưu tất cả vào Zustand?** UI gọi qua `TanStack Query` + `src/services/*` trả `Promise`, nên khi chuyển sang Backend (Next.js Route Handlers + Prisma + PostgreSQL) ở Giai đoạn 2, chỉ cần đổi phần thân trong `src/services/*` sang `fetch`/`axios`, toàn bộ UI và cache invalidation giữ nguyên.
- **Tầng tính toán thuần (`src/lib/`):** Không mutate mảng gốc; nhận entity và trả về số liệu phái sinh để mọi màn hình khớp 100%.

## 2. Cấu trúc thư mục

```text
travelplan/
├── AGENTS.md
├── ARCHITECTURE.md
├── public/images/                  # Ảnh bìa chuyến đi, địa điểm, avatar (+ fallback UI)
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Font Plus Jakarta Sans, QueryProvider, TopNavBar, Toaster
│   │   ├── globals.css             # Tailwind v4 @theme tokens + @media print
│   │   ├── page.tsx                # Redirect -> /overview
│   │   ├── itinerary/page.tsx      # SCR-01: Lịch trình kéo-thả (@dnd-kit) + MapLibre
│   │   ├── explore/page.tsx        # SCR-02: Khám phá điểm đến + giỏ lịch trình
│   │   ├── places/[id]/page.tsx    # SCR-03: Chi tiết địa điểm & thêm nhanh vào ngày
│   │   ├── overview/page.tsx       # SCR-04: Hero banner, KPI, timeline, ghi chú, checklist
│   │   ├── budget/page.tsx         # SCR-05: KPI, Progress bar, Donut, Split Cost, Bảng chi tiêu
│   │   └── share/page.tsx          # SCR-06: Quyền truy cập, thành viên, preview & export
│   ├── components/
│   │   ├── layout/TopNavBar.tsx
│   │   ├── providers/QueryProvider.tsx
│   │   └── ui/                     # Button, Card, Badge, Modal, Select, Checkbox, SafeImage
│   ├── features/                   # Component nghiệp vụ tách theo màn (itinerary, explore...)
│   ├── hooks/                      # TanStack Query hooks (useTripData, useBudgetMutations...)
│   ├── services/
│   │   ├── storage.ts              # Đọc/ghi localStorage có schema version & seed tự động
│   │   ├── tripService.ts          # Trip, Days, Activities, Notes, Checklist
│   │   ├── placeService.ts         # Places, Reviews, tìm kiếm/lọc địa điểm
│   │   ├── budgetService.ts        # Expenses, Settlement flags
│   │   └── shareService.ts         # Members, Invite, Share Access
│   ├── store/useUiStore.ts         # Zustand: chỉ UI state (explore cart, selectedDayId, modals)
│   ├── data/seed.ts                # Bộ dữ liệu mẫu duy nhất: Đà Nẵng – Hội An 4N3Đ
│   ├── lib/
│   │   ├── format.ts               # Tiền VNĐ, ngày DD/MM/YYYY, giờ 24h, %, km
│   │   ├── category-theme.ts       # Bảng màu 5 hạng mục dùng chung (Badge + Donut + Map)
│   │   ├── selectors.ts            # Single Source of Truth selectors (KPI, timeline, preview)
│   │   ├── split-cost.ts           # Thuật toán greedy tối ưu số lần chuyển tiền nhóm
│   │   ├── geo.ts                  # Tính Haversine fallback + gọi OSRM public demo route
│   │   ├── export-csv.ts           # Xuất .csv UTF-8 BOM cho bảng chi tiêu SCR-05
│   │   └── export-ics.ts           # Xuất .ics chuẩn iCalendar cho nút Đồng bộ SCR-06
│   └── types/travel.ts             # TypeScript interfaces dùng chung toàn app
```

## 3. Data Schema (`src/types/travel.ts`)

Không lưu các trường dẫn xuất (`estimated_cost`, `daily_cost`, `total_duration_minutes`, `amount_due`). Mọi số tổng được tính bởi `src/lib/selectors.ts` và `src/lib/split-cost.ts`.

| Interface | Các trường chính | Ghi chú |
| :--- | :--- | :--- |
| `Trip` | `id`, `slug`, `title`, `cover_image_url`, `start_date`, `end_date`, `destination`, `departure_city`, `total_budget`, `transport_mode`, `estimated_distance_km`, `share_access` (`'private' \| 'public'`), `share_url` | `status` hiển thị tính động theo ngày hiện tại (`upcoming` / `ongoing` / `completed`) |
| `Day` | `id`, `trip_id`, `day_number`, `date` (ISO `YYYY-MM-DD`), `title` | Tổng thời lượng & chi phí ngày tính từ `activities` |
| `Activity` | `id`, `day_id`, `place_id` (`string \| null`), `order_index`, `start_time` (`HH:mm`), `duration_minutes`, `title`, `cost`, `note`, `category` (`'accommodation' \| 'food' \| 'transport' \| 'sightseeing' \| 'shopping'`) | Hỗ trợ activity không gắn POI (ví dụ: ra sân bay, thuê xe) |
| `Place` | `id`, `name`, `city`, `full_address`, `category` (`'Văn hóa' \| 'Ẩm thực' \| 'Thiên nhiên' \| 'Mua sắm' \| 'Giải trí'`), `expense_category`, `rating`, `review_count`, `open_hours`, `suggested_duration`, `suggested_duration_minutes`, `ticket_price`, `description`, `short_description`, `highlights`, `images`, `lat`, `lng`, `distance_from_center`, `nearby_place_ids` | `nearby_place_ids` liên kết trực tiếp giữa các thẻ SCR-03, không bao giờ 404 |
| `Review` | `id`, `place_id`, `user_name`, `user_avatar`, `date`, `rating`, `comment` | Hiển thị tại SCR-03 |
| `Expense` | `id`, `trip_id`, `date`, `category` (`'Lưu trú' \| 'Ăn uống' \| 'Di chuyển' \| 'Tham quan' \| 'Mua sắm'`), `description`, `payer_id`, `amount`, `status` (`'paid' \| 'pending'`), `participant_ids` (`string[]`) | `participant_ids` mặc định rỗng = chia đều toàn bộ thành viên `accepted` |
| `SettlementRecord` | `id`, `trip_id`, `from_member_id`, `to_member_id`, `amount`, `settled_at` | Lưu các giao dịch user đã bấm *"Đánh dấu đã trả"* (có thể hoàn tác) |
| `Member` | `id`, `trip_id`, `name`, `email`, `avatar_url`, `role` (`'owner' \| 'editor' \| 'viewer'`), `invite_status` (`'accepted' \| 'pending'`), `is_current_user` | Chỉ `invite_status === 'accepted'` được tính vào `Split Cost` |
| `Note` | `id`, `trip_id`, `content`, `created_at` | Tự động lưu (debounced) vào `localStorage` ở SCR-04 |
| `ChecklistItem` | `id`, `trip_id`, `label`, `is_checked` | Tiến độ `checked / total` hiển thị trên progress bar SCR-04 |

## 4. Hợp đồng ánh xạ danh mục

| `Activity.category` | `Expense.category` | Nhãn tiếng Việt | Nền badge / Chữ & Donut |
| :--- | :--- | :--- | :--- |
| `accommodation` | `Lưu trú` | Lưu trú | `#cce4fc` / `#006194` |
| `food` | `Ăn uống` | Ăn uống | `#fcdcc0` / `#894d00` |
| `transport` | `Di chuyển` | Di chuyển | `#86f2e4` / `#006a61` |
| `sightseeing` | `Tham quan` | Tham quan | `#e0f2fe` / `#007bb9` |
| `shopping` | `Mua sắm` | Mua sắm | `#fcd8d4` / `#ba1a1a` |

## 5. Luồng dữ liệu giữa 6 màn hình (Single Source of Truth)

- **SCR-02 → Giỏ → SCR-01:** Chọn điểm ở SCR-02 lưu `placeId` vào `useUiStore.exploreCartIds` (hiển thị *"Đã chọn trong giỏ"*). Khi bấm *"Thêm vào lịch trình ngày"*, `tripService` tạo các `Activity` mới trong ngày đích, invalidate `['trip']` và xóa giỏ.
- **SCR-03 → SCR-01:** Chọn ngày + khung giờ + bấm *"Thêm vào lịch trình"* gọi cùng mutation `addActivityToDay`.
- **SCR-01 ↔ SCR-04 ↔ SCR-06:** Thay đổi thứ tự / thêm / xóa `Activity` lập tức cập nhật KPI tổng điểm đến, chi phí dự kiến, timeline ở SCR-04 và khung xem trước ở SCR-06.
- **SCR-05 (`split-cost.ts`):**
  1. Lọc `acceptedMembers = members.filter(m => m.invite_status === 'accepted')`.
  2. Tính `paid[m]` (tổng chi người đó ứng) và `owed[m]` (phần chia theo `participant_ids`, rỗng thì chia đều `acceptedMembers`).
  3. Tính `balance[m] = paid[m] - owed[m]`.
  4. Dùng thuật toán greedy khớp người âm lớn nhất với người dương lớn nhất → tối đa `N - 1` giao dịch chuyển tiền.
  5. Trừ/gắn trạng thái đã trả theo `SettlementRecord` khi user bấm *"Đánh dấu đã trả"* (có nút *"Hoàn tác"*).
  6. Làm tròn số dư về số nguyên đồng (`Math.round`), dồn sai số ±1 đ (nếu có) vào người nhận lớn nhất để tổng nợ === tổng cần nhận.
- **SCR-01 / SCR-03 Bản đồ (`geo.ts`):**
  - Mặc định tính nhanh khoảng cách đường chim bay bằng **Haversine** (`× 1,25` để ước lượng đường bộ).
  - Thử gọi **OSRM public demo** để vẽ polyline & thời gian lái xe thật; nếu bị rate-limit/offline thì fallback đường nối nét đứt + Haversine kèm nhãn *"Ước lượng"*.

## 6. Lưu trữ `localStorage` & Versioning

- Key duy nhất: `travelplan:v2:state` (lưu JSON `{ version: 2, trip, days, activities, places, reviews, expenses, settlements, members, notes, checklist }`).
- Khi `version` không khớp hoặc JSON hỏng: reset an toàn về `SEED_DATA` (tránh crash trắng màn hình).
- Cung cấp hàm `resetDemoData()` để dễ khôi phục dữ liệu mẫu khi demo.

## 7. Kiến trúc Giai đoạn 2 (đang triển khai)

TravelPlan dùng Next.js fullstack trong cùng repo. Route Handlers mỏng ở `src/app/api/**` nhận request, gọi `src/server/auth/**` để xác thực và chuyển xử lý nghiệp vụ cho `src/server/services/**`. Các service kiểm tra quyền trên tài nguyên và dùng Prisma qua `src/server/db.ts` để truy cập PostgreSQL cục bộ. PR 1 tạo lớp DB. PR 2 bổ sung JWT, refresh token xoay vòng, đăng nhập bằng mật khẩu, Google và Facebook.

Ba phạm vi dữ liệu khi chuyển đổi:

- **Public Catalog** cung cấp địa điểm, đánh giá và nội dung mẫu đã chọn lọc. Chuyến mẫu là bản riêng tư dùng làm nguồn sao chép, không có thành viên hay công nợ giả.
- **`/demo/*`** tiếp tục dùng `localStorage` với dữ liệu mẫu tách biệt. PR 1 giữ nguyên URL và luồng của sáu màn hình hiện tại.
- **`/trips/[tripId]/*`** dùng PostgreSQL. TripInvitation tách khỏi TripMember. Chỉ User thật tham gia mới được tính tiền. Với lời mời, PR 4 kiểm tra trạng thái chấp nhận và cấm cấp OWNER. Khóa ngoại ghép theo tripId giữ người ứng, người chia và hai bên thanh toán trong cùng chuyến.

Trong PR 2–4, giữ `cacheComponents` và `partialPrefetching`. Xử lý động theo request cho Route Handlers và trang cá nhân, đặt `Cache-Control: no-store` cho phản hồi riêng và không cache chung dữ liệu phiên. Xem [SECURITY.md](SECURITY.md) trước khi thêm endpoint. Chỉ triển khai lên môi trường thật sau khi kiểm tra ổn định tại máy cục bộ.
