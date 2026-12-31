import { expect, test, vi } from "vitest";
import { timeWarnings } from "@/lib/activity-time";
import { activities } from "@/server/services/itinerary";
import type { Tx } from "@/server/auth/session";
import type { Trip } from "@/generated/prisma/client";

const at = (start_time: string, duration_minutes = 60) => ({ start_time, duration_minutes });

test("giờ tiếp giáp, đúng nửa đêm và dữ liệu thiếu không cảnh báo", () => {
  expect(timeWarnings([at("09:00"), at("10:00"), at("23:00"), {}, { start_time: "08:00" },
    { duration_minutes: 60 }, at("24:00"), at("10:00", NaN)])).toEqual([[], [], [], [], [], [], [], []]);
});

test("so thứ tự với hàng trước, phát hiện giao nhau cả khi cách hàng", () => {
  expect(timeWarnings([at("09:00"), at("12:00"), at("09:30"), at("23:30")])).toEqual([
    ["Trùng lịch"], [], ["Giờ đảo thứ tự", "Trùng lịch"], ["Vượt ngày"],
  ]);
  expect(timeWarnings([at("12:00"), at("09:00")])).toEqual([[], ["Giờ đảo thứ tự"]]);
});

const input = { dayId: "day", title: "Ăn trưa", category: "FOOD", startTime: "12:00", durationMinutes: 30,
  requestId: "177c0b83-2e9a-4288-a85e-231bc442457a" };

function fixture() {
  const rows = ["a", "b"].map((id, i) => ({ ...input, id, orderIndex: i + 1 }));
  const create = vi.fn(({ data }) => { rows.push(data); return data; });
  const updateMany = vi.fn(({ where, data }) => {
    for (const row of rows) if (row.orderIndex >= where.orderIndex.gte) row.orderIndex += data.orderIndex.increment;
  });
  let version = 1;
  let receipt: object | undefined;
  const tx = {
    tripDay: {
      updateManyAndReturn: vi.fn(() => [{ version: ++version }]),
      findUnique: vi.fn(({ where }) => where.tripId === "trip" && where.id === "day" ? { activities: rows, version } : null),
    },
    activityRequest: {
      findUnique: () => receipt,
      create: ({ data }: { data: object }) => { receipt = data; },
    },
    activity: {
      create, updateMany,
      count: ({ where }: { where: { id: string } }) => rows.filter(row => row.id === where.id).length,
      findUniqueOrThrow: ({ where }: { where: { id: string } }) =>
        ({ ...rows.find(row => row.id === where.id), day: { version } }),
    },
  };
  const insert = (beforeActivityId?: string, dayId = "day", tripId = "trip") =>
    activities(tx as unknown as Tx, { id: tripId } as Trip, "activities", { ...input, dayId, beforeActivityId }, undefined, "user");
  return { insert, rows, create, updateMany };
}

test.each([["a", 1], ["b", 2], [undefined, 3]] as const)("chèn trước %s và gửi lại một lần", async (target, position) => {
  const { insert, rows, create } = fixture();
  const result = await insert(target);
  expect(result).toMatchObject({ order_index: position });
  expect(result).toMatchObject({ dayVersion: 2 });
  expect(await insert(target)).toEqual(result);
  expect(create).toHaveBeenCalledTimes(1);
  expect(rows.map(row => row.orderIndex).sort()).toEqual([1, 2, 3]);
});

test.each([["deleted", "day", "trip"], ["a", "other", "trip"], ["a", "day", "other"]])(
  "từ chối đích không hợp lệ %s/%s/%s trước khi ghi", async (target, day, trip) => {
    const { insert, create, updateMany } = fixture();
    await expect(insert(target, day, trip)).rejects.toMatchObject({ status: 409 });
    expect(create).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  },
);
