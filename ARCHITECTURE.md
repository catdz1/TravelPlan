# ARCHITECTURE.md — TravelPlan

## 1. Phân luồng

`src/proxy.ts` xác minh phiên qua `src/server/auth/guards.ts`. Khách vào trang riêng được chuyển sang đăng nhập với đích nội bộ đã kiểm tra. Nếu không có đích nội bộ hợp lệ, máy chủ ưu tiên `User.lastTripId` sau khi kiểm tra lại quyền thành viên, rồi mới chọn chuyến được cập nhật gần nhất còn truy cập được. Khi đổi chuyến, giao diện gọi `PUT /api/trips/[tripId]/visit` để ghi nhớ theo tài khoản. Tạo chuyến và chấp nhận lời mời cũng cập nhật trường này trong cùng giao dịch. Khi chưa có chuyến, năm tab ở `/workspace/*` dùng danh mục địa điểm thật và các khung trống. `/dashboard` chỉ chuyển hướng để tương thích đường dẫn cũ. Các API tự kiểm tra phiên, vai trò và phạm vi chuyến đi. Trang công khai chỉ lấy các trường lịch trình được phép từ API chia sẻ.

## 2. Dữ liệu

React và TanStack Query gọi `src/services/api.ts` → REST Route Handlers → `src/server/services/` → Prisma → PostgreSQL. Zustand chỉ giữ trạng thái giao diện. Dữ liệu trong `tests/fixtures/` dùng riêng cho kiểm thử. Khi tạo chuyến, máy chủ tạo các ngày trống và một chủ chuyến.

- `prisma/catalog-data.ts` và `prisma/catalog-vietnam-data.ts` tạo danh mục 64 địa điểm và 5 đánh giá mẫu. Seed, `PlaceImage.tsx` và `Provenance.tsx` cùng dùng `src/lib/place-photos.ts` để ánh xạ 53 ảnh Wikimedia Commons và ghi công. Danh sách 15 ảnh cũ nằm trong `PlaceImage.tsx`.
- `catalog.ts` lấy ứng viên theo bộ lọc Prisma rồi dùng `src/lib/text-search.ts` để hạ chữ thường, bỏ dấu tổ hợp và chuyển `đ/Đ` thành `d`. Sau khi lọc và sắp xếp, service mới lấy các trường của trang kết quả. Đo lại khi danh mục gần 1.000 điểm để quyết định có cần `searchText` hay index mới.
- `X-Place-View: summary` chọn tập trường thẻ địa điểm cho danh mục, gợi ý và chi tiết chuyến. Client không gửi header vẫn nhận dữ liệu theo hợp đồng đầy đủ. API chi tiết địa điểm luôn có mô tả, giờ mở cửa, điểm nổi bật và đánh giá. Phân trang giữ `total` và giá chưa biết giữ `null` (`ticketPrice` trong DB, `ticket_price` trong DTO).
- `src/lib/trip-queries.ts` khóa cache chi tiết theo tài khoản và chuyến. Thao tác ghi làm mới đúng dữ liệu liên quan. Workspace kiểm tra dữ liệu sau 15 giây và chỉ poll khi tab hiện, có mạng và chưa có lượt tải. Tạm dừng khi nhập, kéo thả, lưu hoặc còn xung đột 409. Ghi chú và checklist giữ xung đột riêng cho từng dòng. `src/hooks/useOffline.ts` theo dõi kết nối và `src/lib/feedback.ts` ánh xạ lỗi mạng, thời gian chờ và HTTP sang thông báo. Tám trạng thái giao diện gồm đang tải, trống, lỗi, ngoại tuyến, xung đột, bản nháp chưa lưu, đang lưu và đã lưu.
- Danh sách chuyến đếm địa điểm bằng `COUNT(DISTINCT ...)`. Đổi ngày đi cập nhật ngày theo lô và `createMany` cho ngày mới. Thêm địa điểm và kiểm tra công nợ khi thanh toán chỉ đọc các trường dùng trong nghiệp vụ. Các lượt đọc thành viên, khoản chi và thanh toán trong transaction công nợ chạy tuần tự trên cùng kết nối.
- `cacheComponents: true` cho phép React `Activity` giữ DOM và trạng thái của tối đa ba route. `src/hooks/useNearViewport.ts` dùng `IntersectionObserver` để trì hoãn ảnh danh sách và MapLibre ở Chi tiết địa điểm, đồng thời giữ sẵn kích thước khung. `SafeImage` phục vụ tệp cục bộ với `unoptimized`. Navbar và Tổng quan tắt prefetch Ngân sách.

PostgreSQL có **9 migration**. Các khóa và index chính trong `prisma/schema.prisma` gồm:

| Bảng | Khóa và index chính |
| --- | --- |
| `trips`, `trip_members`, `trip_invitations` | `slug` và `shareToken` duy nhất. Thành viên duy nhất theo `(tripId, userId)`, tra theo `userId`. Lời mời tra theo `(tripId, email, status)`. |
| `trip_days`, `activities`, `notes`, `checklist_items` | Ngày duy nhất theo `(tripId, dayNumber)`, hoạt động tra theo `(dayId, orderIndex)`, ghi chú và checklist tra theo `tripId`. |
| `expenses`, `expense_participants`, `settlement_records` | Khoản chi tra theo `(tripId, date)`. Người tham gia dùng khóa `(expenseId, memberId)`. Thanh toán tra theo `tripId`. |
| `trip_requests`, `activity_requests`, `expense_requests`, `settlement_requests` | Khóa idempotency `(userId, requestId)` cho chuyến và `(userId, tripId, requestId)` cho các bảng còn lại. |
| `places`, `reviews`, `favorite_places` | `slug` địa điểm duy nhất, đánh giá tra theo `placeId`, yêu thích dùng khóa `(userId, placeId)`. |

## 3. Data Schema (`src/types/travel.ts`)

Không lưu các trường dẫn xuất (`estimated_cost`, `daily_cost`, `total_duration_minutes`, `amount_due`). Mọi số tổng được tính bởi `src/lib/selectors.ts` và `src/lib/split-cost.ts`.

`Day`, `Activity`, `Expense`, `Note` và `ChecklistItem` mang `version` để kiểm tra cập nhật đồng thời. Máy chủ dùng `expectedVersion` cho bản ghi và `expectedDayVersion` khi sắp xếp lại ngày.

| Interface | Các trường chính | Ghi chú |
| :--- | :--- | :--- |
| `Trip` | `id`, `slug`, `title`, `cover_image_url`, `start_date`, `end_date`, `destination`, `departure_city`, `total_budget`, `transport_mode`, `estimated_distance_km`, `share_access` (`'private' \| 'public'`), `share_url` | `status` hiển thị tính động theo ngày hiện tại (`upcoming` / `ongoing` / `completed`) |
| `Day` | `id`, `trip_id`, `day_number`, `date` (ISO `YYYY-MM-DD`), `title` | Tổng thời lượng & chi phí ngày tính từ `activities` |
| `Activity` | `id`, `day_id`, `place_id` (`string \| null`), `order_index`, `start_time` (`HH:mm`), `duration_minutes`, `title`, `cost`, `note`, `category` (`'accommodation' \| 'food' \| 'transport' \| 'sightseeing' \| 'shopping'`) | Hỗ trợ activity không gắn POI (ví dụ: ra sân bay, thuê xe) |
| `Place` | `id`, `slug`, `name`, `city`, `category`, `expense_category`, `rating`, `review_count`, `suggested_duration`, `suggested_duration_minutes`, `ticket_price`, `images`, `lat`, `lng` và các trường nguồn | `PlaceDetails` bổ sung địa chỉ, giờ mở cửa, mô tả, điểm nổi bật, khoảng cách và ID lân cận. |
| `Review` | `id`, `place_id`, `user_name`, `user_avatar`, `date`, `rating`, `comment`, `isSample` | Hiển thị nhãn minh họa cho đánh giá mẫu. |
| `Expense` | `id`, `trip_id`, `date`, `category` (`'Lưu trú' \| 'Ăn uống' \| 'Di chuyển' \| 'Tham quan' \| 'Mua sắm'`), `description`, `payer_id`, `amount`, `status` (`'paid' \| 'pending'`), `participant_ids` (`string[]`) | Phải có ít nhất một thành viên của chuyến |
| `SettlementRecord` | `id`, `trip_id`, `from_member_id`, `to_member_id`, `amount`, `settled_at` | Lưu các giao dịch user đã bấm *"Đánh dấu đã trả"* (có thể hoàn tác) |
| `Member` | `id`, `trip_id`, `name`, `email`, `avatar_url`, `role` (`'owner' \| 'editor' \| 'viewer'`), `invite_status` (`'accepted' \| 'pending'`), `is_current_user` | Chỉ `invite_status === 'accepted'` được tính vào `Split Cost` |
| `Note` | `id`, `trip_id`, `content`, `created_at` | Lưu qua API ghi chú của chuyến đi |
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

- **SCR-02 → Giỏ → SCR-01:** Giỏ trong `useCart` tách theo tài khoản và chuyến. API thêm hàng loạt tạo hoạt động trong ngày đích, sau đó giao diện tải lại dữ liệu chuyến và xóa giỏ.
- **SCR-03 → SCR-01:** Chọn ngày + khung giờ + bấm *"Thêm vào lịch trình"* gọi cùng mutation `addActivityToDay`.
- **SCR-01 ↔ SCR-04 ↔ SCR-06:** Thay đổi thứ tự / thêm / xóa `Activity` lập tức cập nhật KPI tổng điểm đến, chi phí dự kiến, timeline ở SCR-04 và khung xem trước ở SCR-06.
- **SCR-05 (`split-cost.ts`):**
  1. Lọc `acceptedMembers = members.filter(m => m.invite_status === 'accepted')`.
  2. Chỉ khoản `paid` được cộng vào tổng chi, thống kê và công nợ. Nhật ký và CSV giữ cả khoản `pending` kèm trạng thái.
  3. Chia nguyên từng khoản cho thành viên trong `participant_ids` (rỗng thì chia cho cả nhóm đã tham gia). Mỗi đồng dư được giao cho một người theo ID tăng dần trong nhóm chia.
  4. Tính số dư từng người bằng tiền đã ứng trừ phần chịu.
  5. Với mỗi `SettlementRecord` hợp lệ của chuyến, cộng số tiền vào số dư người trả và trừ khỏi số dư người nhận. Giữ nguyên khoản đã ứng và phần chịu. Hoàn tác xóa đúng bản ghi theo ID.
  6. Ghép số dư âm lớn nhất về độ lớn với số dư dương lớn nhất cho đến khi cân bằng. Chỉ các khoản còn thiếu mới tính vào giới hạn `N - 1` giao dịch đề xuất.
- **Bản đồ Lịch trình và quãng đường Tổng quan** dùng `src/lib/geo.ts`, `RoutePanel.tsx`, `RouteMap.tsx` và `useTripDistance.ts`.
  - Ô tô gọi OSRM. Lỗi hoặc mất mạng dùng nét đứt, Haversine × 1,25 và tốc độ ước lượng 30 km/h. Đi bộ dùng đường chim bay và 5 km/h.
  - Tọa độ thiếu tách lộ trình thành các chặng hợp lệ. Cache khóa theo phương tiện và thứ tự tọa độ. `AbortSignal` hủy yêu cầu cũ khi đổi dữ liệu và giới hạn thời gian chờ.
