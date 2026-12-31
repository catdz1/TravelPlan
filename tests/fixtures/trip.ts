import { INITIAL_PLACES, INITIAL_REVIEWS } from "../../prisma/catalog-data";
import type {
  Activity,
  ChecklistItem,
  Day,
  Expense,
  Member,
  Note,
  Place,
  Review,
  SettlementRecord,
  Trip,
} from '../../src/types/travel';

export interface TravelPlanSeed {
  version: 2;
  trip: Trip;
  days: Day[];
  activities: Activity[];
  places: Place[];
  reviews: Review[];
  expenses: Expense[];
  settlements: SettlementRecord[];
  members: Member[];
  notes: Note[];
  checklist: ChecklistItem[];
}

/**
 * Bộ dữ liệu mẫu duy nhất xuyên suốt 6 màn hình: Đà Nẵng – Hội An 4N3Đ.
 *
 * Lưu ý ngày tháng:
 * - Lịch trình mẫu: 2027-01-09 -> 2027-01-12.
 * - Trạng thái tính theo ngày hiện tại ở Việt Nam. Ngày 28/12/2026 còn 12 ngày đến lúc khởi hành.
 *
 * Kiểm khớp số liệu (Single Source of Truth):
 * - Tổng ngân sách (total_budget): 20.000.000 đ
 * - Tổng chi phí hoạt động (12 activities = 3 + 3 + 4 + 2): 12.500.000 đ
 * - Tổng chi tiêu thực tế (9 expenses): 12.500.000 đ (62,5% ngân sách, còn 7.500.000 đ)
 * - Khớp 1-1 theo từng hạng mục:
 *     Tham quan: 4.600.000 đ (36,8%)
 *     Lưu trú:   4.200.000 đ (33,6%)
 *     Ăn uống:   2.300.000 đ (18,4%)
 *     Di chuyển:   900.000 đ ( 7,2%)
 *     Mua sắm:     500.000 đ ( 4,0%)
 * - Chia đều 4 thành viên accepted: 3.125.000 đ / người
 * - Công nợ tối ưu (3 giao dịch về Phạm Hoàng Nam — đã ứng 7.800.000 đ):
 *     Nguyễn Minh Anh (ứng 1.360.000 đ) -> Hoàng Nam: 1.765.000 đ
 *     Lê Thảo Vy      (ứng 1.400.000 đ) -> Hoàng Nam: 1.725.000 đ
 *     Trần Tuấn Kiệt  (ứng 1.940.000 đ) -> Hoàng Nam: 1.185.000 đ
 */

export const INITIAL_TRIP: Trip = {
  id: 'trip-dn-ha-2025',
  slug: 'da-nang-hoi-an-2027',
  title: 'Đà Nẵng – Hội An 4 Ngày 3 Đêm',
  cover_image_url: '/images/trips/danang-cover.jpg',
  start_date: '2027-01-09',
  end_date: '2027-01-12',
  destination: 'Đà Nẵng & Hội An',
  departure_city: 'TP.HCM',
  total_budget: 20_000_000,
  transport_mode: 'Ô tô tự lái & máy bay',
  estimated_distance_km: 145,
  share_access: 'private',
  share_url: 'https://travelplan.vn/trip/da-nang-hoi-an-2027?access=private',
};

export const INITIAL_MEMBERS: Member[] = [
  {
    id: 'mem-minh-anh',
    trip_id: 'trip-dn-ha-2025',
    name: 'Nguyễn Minh Anh',
    email: 'minhanh.nguyen@gmail.com',
    avatar_url: '/images/avatars/minh-anh.jpg',
    role: 'owner',
    invite_status: 'accepted',
    is_current_user: true,
  },
  {
    id: 'mem-hoang-nam',
    trip_id: 'trip-dn-ha-2025',
    name: 'Phạm Hoàng Nam',
    email: 'hoangnam.pham@gmail.com',
    avatar_url: '/images/avatars/hoang-nam.jpg',
    role: 'editor',
    invite_status: 'accepted',
    is_current_user: false,
  },
  {
    id: 'mem-tuan-kiet',
    trip_id: 'trip-dn-ha-2025',
    name: 'Trần Tuấn Kiệt',
    email: 'tuankiet.tran@gmail.com',
    avatar_url: '/images/avatars/tuan-kiet.jpg',
    role: 'editor',
    invite_status: 'accepted',
    is_current_user: false,
  },
  {
    id: 'mem-thao-vy',
    trip_id: 'trip-dn-ha-2025',
    name: 'Lê Thảo Vy',
    email: 'thaovy.le@gmail.com',
    avatar_url: '/images/avatars/thao-vy.jpg',
    role: 'viewer',
    invite_status: 'accepted',
    is_current_user: false,
  },
];

// Tọa độ GPS xấp xỉ cho bản đồ demo; kiểm tra lại pin chính xác khi gắn OSRM/MapLibre production.
// Địa chỉ hành chính Hội An giữ theo mockup SCR-03; có thể cập nhật theo danh mục mới khi cần.
export const INITIAL_DAYS: Day[] = [
  { version: 1, id: 'day-1', trip_id: 'trip-dn-ha-2025', day_number: 1, date: '2027-01-09', title: 'Đến Đà Nẵng & Biển Mỹ Khê' },
  { version: 1, id: 'day-2', trip_id: 'trip-dn-ha-2025', day_number: 2, date: '2027-01-10', title: 'Bà Nà Hills & Cầu Vàng' },
  { version: 1, id: 'day-3', trip_id: 'trip-dn-ha-2025', day_number: 3, date: '2027-01-11', title: 'Ngũ Hành Sơn & Phố cổ Hội An' },
  { version: 1, id: 'day-4', trip_id: 'trip-dn-ha-2025', day_number: 4, date: '2027-01-12', title: 'Chợ Hàn & Bay về' },
];

// Tổng: 12 activities (3 + 3 + 4 + 2) · Tổng thời lượng: 1.605 phút · Tổng chi phí: 12.500.000 đ
export const INITIAL_ACTIVITIES: Activity[] = [
  // Ngày 1 (3 hoạt động · 360 phút · 5.600.000 đ)
  {
    id: 'act-1',
    day_id: 'day-1',
    place_id: null,
    version: 1,
    order_index: 1,
    start_time: '09:30',
    duration_minutes: 90,
    title: 'Hạ cánh Sân bay Đà Nẵng & nhận phòng khách sạn',
    cost: 4_200_000,
    note: '2 phòng khách sạn gần biển Mỹ Khê × 3 đêm',
    category: 'accommodation',
  },
  {
    id: 'act-2',
    day_id: 'day-1',
    place_id: 'place-my-khe',
    version: 1,
    order_index: 2,
    start_time: '15:30',
    duration_minutes: 150,
    title: 'Tắm biển Mỹ Khê & dạo bờ biển',
    cost: 0,
    note: 'Mang kem chống nắng và kính râm',
    category: 'sightseeing',
  },
  {
    id: 'act-3',
    day_id: 'day-1',
    place_id: 'place-hai-san-be-man',
    version: 1,
    order_index: 3,
    start_time: '19:00',
    duration_minutes: 120,
    title: 'Ăn tối hải sản Bé Mặn & cà phê ven biển',
    cost: 1_400_000,
    note: 'Ghé dạo thêm Cầu Rồng nếu còn sức',
    category: 'food',
  },
  // Ngày 2 (3 hoạt động · 510 phút · 4.660.000 đ)
  {
    id: 'act-4',
    day_id: 'day-2',
    place_id: null,
    version: 1,
    order_index: 1,
    start_time: '08:00',
    duration_minutes: 60,
    title: 'Nhận xe thuê tự lái & di chuyển lên Bà Nà Hills',
    cost: 700_000,
    note: 'Trọn gói tiền xe 4 ngày & xăng dự kiến',
    category: 'transport',
  },
  {
    id: 'act-5',
    day_id: 'day-2',
    place_id: 'place-ba-na-hills',
    version: 1,
    order_index: 2,
    start_time: '09:30',
    duration_minutes: 360,
    title: 'Tham quan Bà Nà Hills & Cầu Vàng (4 vé)',
    cost: 3_600_000,
    note: '900.000 đ/vé · Mang áo khoác mỏng',
    category: 'sightseeing',
  },
  {
    id: 'act-6',
    day_id: 'day-2',
    place_id: 'place-mi-quang-ba-mua',
    version: 1,
    order_index: 3,
    start_time: '18:30',
    duration_minutes: 90,
    title: 'Ăn tối Mì Quảng Bà Mua & nghỉ ngơi',
    cost: 360_000,
    note: 'Khoảng 90.000 đ/người',
    category: 'food',
  },
  // Ngày 3 (4 hoạt động · 570 phút · 1.540.000 đ)
  {
    id: 'act-7',
    day_id: 'day-3',
    place_id: 'place-ngu-hanh-son',
    version: 1,
    order_index: 1,
    start_time: '09:00',
    duration_minutes: 150,
    title: 'Tham quan Ngũ Hành Sơn & Làng đá Non Nước (4 vé)',
    cost: 160_000,
    note: '40.000 đ/vé · Nên đi giày thể thao',
    category: 'sightseeing',
  },
  {
    id: 'act-8',
    day_id: 'day-3',
    place_id: 'place-rung-dua-bay-mau',
    version: 1,
    order_index: 2,
    start_time: '13:30',
    duration_minutes: 120,
    title: 'Trải nghiệm thuyền thúng Rừng dừa Bảy Mẫu (4 người)',
    cost: 360_000,
    note: 'Mang nón rộng vành và nước uống',
    category: 'sightseeing',
  },
  {
    id: 'act-9',
    day_id: 'day-3',
    place_id: 'place-pho-co-hoi-an',
    version: 1,
    order_index: 3,
    start_time: '16:00',
    duration_minutes: 180,
    title: 'Dạo Phố cổ Hội An, Chùa Cầu & thả hoa đăng (4 vé)',
    cost: 480_000,
    note: '120.000 đ/vé · Đợi phố lên đèn lồng lúc 17:30',
    category: 'sightseeing',
  },
  {
    id: 'act-10',
    day_id: 'day-3',
    place_id: 'place-cho-dem-nguyen-hoang',
    version: 1,
    order_index: 4,
    start_time: '19:30',
    duration_minutes: 120,
    title: 'Cao lầu, Cơm gà & Chợ đêm Nguyễn Hoàng',
    cost: 540_000,
    note: 'Đi bộ qua cầu An Hội từ Phố cổ',
    category: 'food',
  },
  // Ngày 4 (2 hoạt động · 165 phút · 700.000 đ)
  {
    id: 'act-11',
    day_id: 'day-4',
    place_id: 'place-cho-han',
    version: 1,
    order_index: 1,
    start_time: '09:00',
    duration_minutes: 120,
    title: 'Mua đặc sản làm quà tại Chợ Hàn',
    cost: 500_000,
    note: 'Nhờ người bán hút chân không mang lên máy bay',
    category: 'shopping',
  },
  {
    id: 'act-12',
    day_id: 'day-4',
    place_id: null,
    version: 1,
    order_index: 2,
    start_time: '14:15',
    duration_minutes: 45,
    title: 'Ra Sân bay Đà Nẵng, kết thúc chuyến đi',
    cost: 200_000,
    note: 'Trả xe và có mặt trước giờ bay 90 phút',
    category: 'transport',
  },
];

// 9 khoản chi thực tế — cộng đúng 12.500.000 đ và khớp 100% từng hạng mục với INITIAL_ACTIVITIES
export const INITIAL_EXPENSES: Expense[] = [
  {
    id: 'exp-1',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-09',
    category: 'Lưu trú',
    description: 'Đặt 2 phòng khách sạn gần biển Mỹ Khê (3 đêm)',
    version: 1,
    payer_id: 'mem-hoang-nam',
    amount: 4_200_000,
    status: 'paid',
    participant_ids: [],
  },
  {
    id: 'exp-2',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-09',
    category: 'Di chuyển',
    description: 'Thuê xe ô tô tự lái 4 ngày & xăng xe',
    version: 1,
    payer_id: 'mem-thao-vy',
    amount: 700_000,
    status: 'paid',
    participant_ids: [],
  },
  {
    id: 'exp-3',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-09',
    category: 'Ăn uống',
    description: 'Ăn tối hải sản Bé Mặn & cà phê ven biển',
    version: 1,
    payer_id: 'mem-tuan-kiet',
    amount: 1_400_000,
    status: 'paid',
    participant_ids: [],
  },
  {
    id: 'exp-4',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-10',
    category: 'Tham quan',
    description: 'Vé cáp treo Bà Nà Hills & Cầu Vàng (4 vé)',
    version: 1,
    payer_id: 'mem-hoang-nam',
    amount: 3_600_000,
    status: 'paid',
    participant_ids: [],
  },
  {
    id: 'exp-5',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-10',
    category: 'Ăn uống',
    description: 'Ăn tối Mì Quảng Bà Mua & đồ uống (4 người)',
    version: 1,
    payer_id: 'mem-minh-anh',
    amount: 360_000,
    status: 'paid',
    participant_ids: [],
  },
  {
    id: 'exp-6',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-11',
    category: 'Tham quan',
    description: 'Vé Ngũ Hành Sơn, Rừng dừa Bảy Mẫu & Phố cổ Hội An',
    version: 1,
    payer_id: 'mem-minh-anh',
    amount: 1_000_000,
    status: 'paid',
    participant_ids: [],
  },
  {
    id: 'exp-7',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-11',
    category: 'Ăn uống',
    description: 'Cao lầu, Cơm gà & ẩm thực Chợ đêm Nguyễn Hoàng',
    version: 1,
    payer_id: 'mem-tuan-kiet',
    amount: 540_000,
    status: 'paid',
    participant_ids: [],
  },
  {
    id: 'exp-8',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-12',
    category: 'Mua sắm',
    description: 'Đặc sản làm quà tại Chợ Hàn (4 phần)',
    version: 1,
    payer_id: 'mem-thao-vy',
    amount: 500_000,
    status: 'pending',
    participant_ids: [],
  },
  {
    id: 'exp-9',
    trip_id: 'trip-dn-ha-2025',
    date: '2027-01-12',
    category: 'Di chuyển',
    description: 'Taxi ra Sân bay Đà Nẵng & phí gửi xe',
    version: 1,
    payer_id: 'mem-thao-vy',
    amount: 200_000,
    status: 'paid',
    participant_ids: [],
  },
];

export const INITIAL_SETTLEMENTS: SettlementRecord[] = [];

export const INITIAL_NOTES: Note[] = [
  {
    id: 'note-1', version: 1,
    trip_id: 'trip-dn-ha-2025',
    content: 'Check-in khách sạn sau 14:00 (đã nhắn lễ tân gửi hành lý sớm khi hạ cánh 09:30).',
    created_at: '2026-12-20T08:00:00Z',
  },
  {
    id: 'note-2', version: 1,
    trip_id: 'trip-dn-ha-2025',
    content: 'Nên mua vé cáp treo Bà Nà Hills online trước 2 ngày để tránh xếp hàng quầy vé.',
    created_at: '2026-12-22T10:30:00Z',
  },
  {
    id: 'note-3', version: 1,
    trip_id: 'trip-dn-ha-2025',
    content: 'Ngày 3 (11/01) nhớ ghé Phố cổ Hội An trước 17:30 để chụp đèn lồng và thả hoa đăng sông Hoài.',
    created_at: '2026-12-25T14:15:00Z',
  },
];

// 3 / 6 mục đã tick — khớp SCR-04
export const INITIAL_CHECKLIST: ChecklistItem[] = [
  { id: 'chk-1', version: 1, trip_id: 'trip-dn-ha-2025', label: 'CCCD & vé máy bay điện tử', is_checked: true },
  { id: 'chk-2', version: 1, trip_id: 'trip-dn-ha-2025', label: 'Bằng lái xe ô tô (Phạm Hoàng Nam giữ)', is_checked: true },
  { id: 'chk-3', version: 1, trip_id: 'trip-dn-ha-2025', label: 'Sạc dự phòng & cáp sạc đa năng', is_checked: true },
  { id: 'chk-4', version: 1, trip_id: 'trip-dn-ha-2025', label: 'Kem chống nắng, kính râm & nón rộng vành', is_checked: false },
  { id: 'chk-5', version: 1, trip_id: 'trip-dn-ha-2025', label: 'Áo khoác mỏng (đi Bà Nà Hills)', is_checked: false },
  { id: 'chk-6', version: 1, trip_id: 'trip-dn-ha-2025', label: 'Đồ bơi & giày thể thao êm chân', is_checked: false },
];

export const SEED_DATA: TravelPlanSeed = {
  version: 2,
  trip: INITIAL_TRIP,
  days: INITIAL_DAYS,
  activities: INITIAL_ACTIVITIES,
  places: INITIAL_PLACES,
  reviews: INITIAL_REVIEWS,
  expenses: INITIAL_EXPENSES,
  settlements: INITIAL_SETTLEMENTS,
  members: INITIAL_MEMBERS,
  notes: INITIAL_NOTES,
  checklist: INITIAL_CHECKLIST,
};
