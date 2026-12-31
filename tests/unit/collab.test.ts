import { test, expect } from "vitest";
import { createHash } from "node:crypto";
import { randomToken, tokenHash } from "@/server/auth/crypto";
import { SEED_DATA } from "../fixtures/trip";
import { expenseSchema, invitationSchema, pendingInvite, transferSchema } from "@/lib/validation/collab";
import { exportCsv } from "@/lib/export-csv";
import { publicItinerary } from "@/lib/public-itinerary";
import { splitCost, canSettle } from "@/lib/split-cost";

test("Kiểm tra người trả, số nguyên đồng và loại trùng người chia", () => {
  const value = { date: "2027-01-09", amount: 1, description: "Bữa sáng", category: "FOOD",
    payerMemberId: "a", participantMemberIds: ["a", "a", "b"] };
  expect(expenseSchema.parse(value).participantMemberIds).toEqual(["a", "b"]);
  for (const patch of [{ amount: 0 }, { amount: -1 }, { amount: 1.5 }, { payerMemberId: "" },
    { participantMemberIds: [] }, { participantMemberIds: [""] }]) {
    expect(expenseSchema.safeParse({ ...value, ...patch }).success).toBe(false);
  }
  expect(transferSchema.safeParse({ requestId: crypto.randomUUID(), fromMemberId: "a", toMemberId: "a", amount: 1 }).success).toBe(false);
});

test("Lời mời chỉ cấp quyền xem hoặc sửa, hết hiệu lực đúng hạn", () => {
  const email = " A@Example.org ";
  expect(invitationSchema.parse({ email, role: "VIEWER" }).email).toBe("a@example.org");
  expect(invitationSchema.safeParse({ email, role: "OWNER" }).success).toBe(false);
  const token = randomToken();
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  expect(tokenHash(token)).toBe(createHash("sha256").update(token).digest("hex"));
  const invite = { status: "PENDING", expiresAt: new Date(1000) };
  expect(pendingInvite(invite, new Date(999))).toBe(true);
  expect(pendingInvite(invite, new Date(1000))).toBe(false);
  expect(pendingInvite({ ...invite, status: "REVOKED" }, new Date(900))).toBe(false);
});

test("Mọi tiền tố công thức CSV đều được vô hiệu hóa trước khi bao ô", () => {
  for (const prefix of ["=", "+", "-", "@", "\t", "\r"]) {
    const description = prefix + "a,b";
    expect(exportCsv([{ ...SEED_DATA.expenses[0], description }], [])).toContain('"\'' + description + '"');
  }
});

test("Lịch trình chỉ giữ trường công khai kể cả khi truy vấn thừa dữ liệu", () => {
  const hidden = { email: "ẩn", members: [], invitations: [], notes: [], note: "ẩn", checklist: [],
    expenses: [], settlements: [], totalBudget: 1, shareToken: "ẩn" };
  const date = new Date("2027-01-01");
  const activity = { title: "Đi bộ", startTime: "08:00", durationMinutes: 20 };
  const day = { dayNumber: 1, title: "Đến nơi", date, activities: [{ ...activity, ...hidden }], ...hidden };
  const trip = { title: "Huế", destination: "Huế", coverImageUrl: "" };
  expect(publicItinerary({ ...trip, ...hidden, startDate: date, endDate: date, days: [day] })).toEqual({
    ...trip, startDate: "2027-01-01", endDate: "2027-01-01",
    days: [{ dayNumber: 1, title: "Đến nơi", date: "2027-01-01", activities: [activity] }],
  });
});

test("Chia lẻ bảo toàn tổng và chặn tất toán sai hoặc trùng", () => {
  const state = structuredClone(SEED_DATA);
  state.members = state.members.filter(m => m.invite_status === "accepted").slice(0, 3);
  state.expenses = [{ ...state.expenses[0], payer_id: state.members[0].id,
    participant_ids: state.members.map(m => m.id), amount: 100001 }];
  state.settlements = [];
  const { transactions, balances } = splitCost(state.members, state.expenses, [], state.trip.id);
  expect(balances.reduce((sum, b) => sum + b.owed, 0)).toBe(100001);
  expect(transactions.map(t => t.amount)).toEqual([33334, 33333]);
  const t = transactions[0];
  expect(canSettle(state, t)).toBe(true);
  expect(canSettle(state, { ...t, amount: t.amount - 1 })).toBe(false);
  state.settlements.push({ ...t, id: "s", trip_id: state.trip.id, settled_at: new Date().toISOString() });
  expect(canSettle(state, t)).toBe(false);
});
