import { test, expect, vi } from "vitest";
import { authNext } from "@/lib/page-access";
import { placeSlug } from "@/lib/validation/trip";
import { workspaceDestination } from "@/server/services/workspace";

const findFirst = vi.hoisted(() => vi.fn());
vi.mock("@/server/db", () => ({ getDb: () => ({ trip: { findFirst } }) }));

test("Đích mặc định chỉ xét chuyến thật có quyền, mới cập nhật nhất trước", async () => {
  const user = { id: "u", emailVerifiedAt: new Date() };
  findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "latest" });
  expect(await workspaceDestination(user)).toBe("/workspace/itinerary");
  expect(await workspaceDestination(user, "budget")).toBe("/trips/latest/budget");
  expect(findFirst).toHaveBeenCalledWith({
    where: { isTemplate: false, members: { some: { userId: "u" } } },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }], select: { id: true },
  });
  expect(await workspaceDestination({ ...user, emailVerifiedAt: null })).toBe("/workspace/itinerary");
  expect(findFirst).toHaveBeenCalledTimes(2);
});

test("Sau xác thực không quay lại trang cũ hoặc chuyển ra ngoài", () => {
  for (const value of [null, "/", "/dashboard", "/dashboard?x", "/login", "/register", "//bad.test", "/%252fbad.test", "https://bad.test"]) {
    expect(authNext(value)).toBe("/workspace");
  }
  expect(authNext("/invitations?token=abc")).toBe("/invitations?token=abc");
});

test("chuyến ưu tiên tách theo tài khoản và vẫn phải là thành viên", async () => {
  const user = { id: "u1", emailVerifiedAt: new Date(), lastTripId: "older" };
  findFirst.mockResolvedValueOnce({ id: "older" });
  expect(await workspaceDestination(user, "share")).toBe("/trips/older/share");
  expect(findFirst).toHaveBeenLastCalledWith({
    where: { id: "older", isTemplate: false, members: { some: { userId: "u1" } } }, select: { id: true },
  });
  findFirst.mockResolvedValueOnce({ id: "newer" });
  expect(await workspaceDestination({ ...user, id: "u2", lastTripId: "newer" })).toBe("/trips/newer/itinerary");
  expect(findFirst).toHaveBeenLastCalledWith({
    where: { id: "newer", isTemplate: false, members: { some: { userId: "u2" } } }, select: { id: true },
  });
});

test("mất quyền hoặc chuyến bị xóa thì chọn chuyến hợp lệ gần nhất rồi tới trang trống", async () => {
  const user = { id: "u", emailVerifiedAt: new Date(), lastTripId: "revoked" };
  findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "fallback" });
  expect(await workspaceDestination(user, "budget")).toBe("/trips/fallback/budget");
  expect(findFirst).toHaveBeenLastCalledWith({
    where: { isTemplate: false, members: { some: { userId: "u" } } },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }], select: { id: true },
  });
  findFirst.mockResolvedValueOnce(null);
  expect(await workspaceDestination({ ...user, lastTripId: null })).toBe("/workspace/itinerary");
  findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
  expect(await workspaceDestination(user)).toBe("/workspace/itinerary");
});

test("Chỉ nhận slug địa điểm an toàn", () => {
  expect(placeSlug.parse("pho-co-hoi-an")).toBe("pho-co-hoi-an");
  for (const raw of ["", "a/b", "../bad", "//test", "%2Fbad", "a?b", "a".repeat(161)]) {
    expect(placeSlug.safeParse(raw).success).toBe(false);
  }
});
