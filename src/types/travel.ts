export type ActivityCategory = "accommodation" | "food" | "transport" | "sightseeing" | "shopping";
export type ExpenseCategory = "Lưu trú" | "Ăn uống" | "Di chuyển" | "Tham quan" | "Mua sắm";
export type PlaceCategory = "Văn hóa" | "Ẩm thực" | "Thiên nhiên" | "Mua sắm" | "Giải trí";
export type ExpenseStatus = "paid" | "pending";
export type MemberRole = "owner" | "editor" | "viewer";
export type InviteStatus = "accepted" | "pending";
export type TripStatus = "upcoming" | "ongoing" | "completed";

export interface Trip {
  id: string;
  slug: string;
  title: string;
  cover_image_url: string;
  start_date: string;
  end_date: string;
  destination: string;
  departure_city: string;
  total_budget: number;
  transport_mode: string;
  estimated_distance_km: number;
  share_access: "private" | "public";
  share_url: string;
}

interface TripItem {
  id: string;
  trip_id: string;
}

export interface Day extends TripItem {
  version: number;
  day_number: number;
  date: string;
  title: string;
}

export interface Activity {
  version: number;
  id: string;
  day_id: string;
  place_id: string | null;
  order_index: number;
  start_time: string;
  duration_minutes: number;
  title: string;
  cost: number;
  note: string;
  category: ActivityCategory;
}

export interface PlaceHighlight {
  title: string;
  desc: string;
  icon: string;
}

import type { PlaceDataStatus } from "@/generated/prisma/enums";

export interface PlaceDetails {
  full_address: string;
  open_hours: string | null;
  description: string;
  short_description: string;
  highlights: PlaceHighlight[];
  distance_from_center: string;
  nearby_place_ids: string[];
}

export interface Place extends Partial<PlaceDetails> {
  dataStatus?: PlaceDataStatus;
  sourceName?: string | null;
  sourceUrl?: string | null;
  sourceUpdatedAt?: string | null;
  imageAttribution?: string | null;
  slug?: string;
  id: string;
  name: string;
  city: string;
  category: PlaceCategory;
  expense_category: ExpenseCategory;
  rating: number | null;
  review_count: number | null;
  suggested_duration: string;
  suggested_duration_minutes: number;
  ticket_price: number | null;
  images: string[];
  lat: number;
  lng: number;
}

export interface Review {
  isSample?: boolean;
  id: string;
  place_id: string;
  user_name: string;
  user_avatar: string;
  date: string;
  rating: number;
  comment: string;
}

export interface Expense extends TripItem {
  version: number;
  date: string;
  category: ExpenseCategory;
  description: string;
  payer_id: string;
  amount: number;
  status: ExpenseStatus;
  participant_ids: string[];
}

export interface SettlementRecord extends TripItem {
  from_member_id: string;
  to_member_id: string;
  amount: number;
  settled_at: string;
}

export interface Member extends TripItem {
  name: string;
  email: string;
  avatar_url: string;
  role: MemberRole;
  invite_status: InviteStatus;
  is_current_user: boolean;
}

export interface Note extends TripItem {
  version: number;
  content: string;
  created_at: string;
}

export interface ChecklistItem extends TripItem {
  version: number;
  label: string;
  is_checked: boolean;
}

export interface TravelState {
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

export interface BudgetKpi {
  totalSpent: number;
  remaining: number;
  percentUsed: number;
  averagePerPerson: number;
  level: "safe" | "warning" | "danger";
}

export interface CategoryBreakdown {
  category: ExpenseCategory;
  amount: number;
  percent: number;
}

export type Transfer = Pick<SettlementRecord, "from_member_id" | "to_member_id" | "amount">;

export interface SplitCostResult {
  balances: { memberId: string; paid: number; owed: number; balance: number }[];
  transactions: (Transfer & ({ is_settled: false } | { is_settled: true; settlement_id: string }))[];
}
