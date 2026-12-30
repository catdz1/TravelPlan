# ARCHITECTURE.md — TravelPlan

## 1. Phân luồng

`src/proxy.ts` xác minh phiên qua `src/server/auth/guards.ts`. Khách vào trang riêng được chuyển sang đăng nhập với đích nội bộ đã kiểm tra. Nếu không có đích nội bộ hợp lệ, máy chủ ưu tiên `User.lastTripId` sau khi kiểm tra lại quyền thành viên, rồi mới chọn chuyến được cập nhật gần nhất còn truy cập được. Khi đổi chuyến, giao diện gọi `PUT /api/trips/[tripId]/visit` để ghi nhớ theo tài khoản. Tạo chuyến và chấp nhận lời mời cũng cập nhật trường này trong cùng giao dịch. Khi chưa có chuyến, năm tab ở `/workspace/*` dùng danh mục địa điểm thật và các khung trống. `/dashboard` chỉ chuyển hướng để tương thích đường dẫn cũ. Các API tự kiểm tra phiên, vai trò và phạm vi chuyến đi. Trang công khai chỉ lấy các trường lịch trình được phép từ API chia sẻ.

## 2. Dữ liệu

React và TanStack Query gọi `src/services/api.ts`. Route Handlers chuyển yêu cầu cho `src/server/services/`, dùng Prisma và PostgreSQL. Zustand chỉ giữ trạng thái giao diện. Danh mục khởi tạo nằm trong `prisma/catalog-data.ts`. Dữ liệu trong `tests/fixtures/` chỉ dùng cho kiểm thử. Khi tạo chuyến, máy chủ tạo các ngày trống và một chủ chuyến.

## 3. Data Schema (`src/types/travel.ts`)

Không lưu các trường dẫn xuất (`estimated_cost`, `daily_cost`, `total_duration_minutes`, `amount_due`). Mọi số tổng được tính bởi `src/lib/selectors.ts` và `src/lib/split-cost.ts`.

| Interface | Các trường chính | Ghi chú |
| :--- | :--- | :--- |
| `Trip` | `id`, `slug`, `title`, `cover_image_url`, `start_date`, `end_date`, `destination`, `departure_city`, `total_budget`, `transport_mode`, `estimated_distance_km`, `share_access` (`'private' \| 'public'`), `share_url` | `status` hiển thị tính động theo ngày hiện tại (`upcoming` / `ongoing` / `completed`) |
| `Day` | `id`, `trip_id`, `day_number`, `date` (ISO `YYYY-MM-DD`), `title` | Tổng thời lượng & chi phí ngày tính từ `activities` |
| `Activity` | `id`, `day_id`, `place_id` (`string \| null`), `order_index`, `start_time` (`HH:mm`), `duration_minutes`, `title`, `cost`, `note`, `category` (`'accommodation' \| 'food' \| 'transport' \| 'sightseeing' \| 'shopping'`) | Hỗ trợ activity không gắn POI (ví dụ: ra sân bay, thuê xe) |
| `Place` | `id`, `name`, `city`, `full_address`, `category` (`'Văn hóa' \| 'Ẩm thực' \| 'Thiên nhiên' \| 'Mua sắm' \| 'Giải trí'`), `expense_category`, `rating`, `review_count`, `open_hours`, `suggested_duration`, `suggested_duration_minutes`, `ticket_price`, `description`, `short_description`, `highlights`, `images`, `lat`, `lng`, `distance_from_center`, `nearby_place_ids` | `nearby_place_ids` liên kết trực tiếp giữa các thẻ SCR-03, không bao giờ 404 |
| `Review` | `id`, `place_id`, `user_name`, `user_avatar`, `date`, `rating`, `comment` | Hiển thị tại SCR-03 |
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
- **SCR-01 / SCR-03 Bản đồ (`geo.ts`):**
  - Mặc định tính nhanh khoảng cách đường chim bay bằng **Haversine** (`× 1,25` để ước lượng đường bộ).
  - Thử gọi **OSRM** để vẽ polyline & thời gian lái xe thật; nếu bị rate-limit/offline thì fallback đường nối nét đứt + Haversine kèm nhãn *"Ước lượng"*.
