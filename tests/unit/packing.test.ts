import { dirty, packingRows, packingWarning, savedDraft, type PackingDraft } from "@/lib/packing-draft";
import { expect, test } from "vitest";
import { deleteVersion, patchItem, patchNote } from "@/lib/validation/trip";

test("Ghi chú và vật dụng bắt buộc phiên bản nguyên dương khi sửa hoặc xóa", () => {
  for (const expectedVersion of [undefined, 0, -1, 1.5, "1", null]) {
    expect(patchNote.safeParse({ content: "A", expectedVersion }).success).toBe(false);
    expect(patchItem.safeParse({ label: "Áo", expectedVersion }).success).toBe(false);
    expect(patchItem.safeParse({ isChecked: true, expectedVersion }).success).toBe(false);
    expect(deleteVersion.safeParse({ expectedVersion }).success).toBe(false);
  }
  expect(patchNote.parse({ content: " A ", expectedVersion: 2 }).content).toBe("A");
});

test("Checklist nhận tên hoặc trạng thái đích tường minh", () => {
  const expectedVersion = 1;
  for (const isChecked of [true, false])
    expect(patchItem.parse({ isChecked, expectedVersion })).toEqual({ isChecked, expectedVersion });
  for (const isChecked of ["true", null, 0, undefined])
    expect(patchItem.safeParse({ isChecked, expectedVersion }).success).toBe(false);
  expect(patchItem.safeParse({ expectedVersion }).success).toBe(false);
  expect(patchItem.parse({ label: " Áo ", expectedVersion })).toEqual({ label: "Áo", expectedVersion });
});

const base = { id: "a", text: "Áo", version: 1, checked: false };
const latest = { ...base, text: "Áo mưa", version: 2, checked: true };
const draft: PackingDraft = { base, draft: "Áo ấm" };

test("Dòng sạch theo máy chủ, dòng bẩn giữ cả tên, trạng thái và phiên bản gốc", () => {
  const edits = new Map([[base.id, { base, draft: base.text }]]);
  expect(packingRows([latest], edits)).toEqual([{ base: latest, draft: latest.text }]);
  expect(packingRows([], edits)).toEqual([]);
  const local = new Map([[base.id, draft]]);
  expect(packingRows([latest], local)).toEqual([draft]);
  expect(packingWarning(draft, latest)).toContain("chỉnh sửa");
  expect(packingRows([], local)).toEqual([draft]);
  expect(packingWarning(draft)).toContain("xóa");
  expect(packingWarning({ ...draft, busy: "save" }, latest)).toBeUndefined();
});

test("Chỉ xóa cờ bẩn nếu đã lưu chính nội dung đang hiển thị", () => {
  const clean = savedDraft(draft, draft.draft, latest);
  expect(dirty(clean)).toBe(false);
  const continued = savedDraft(draft, "Áo mưa", latest);
  expect(continued).toEqual({ base: latest, draft: "Áo ấm" });
  expect(dirty(continued)).toBe(true);
  expect(savedDraft(draft, undefined, latest).draft).toBe(draft.draft);
});

test.each(["409", "404", "Mất kết nối"])("Giữ bản nháp khi có lỗi %s", error => {
  const failed = { ...draft, error };
  expect(packingRows([base], new Map([[base.id, failed]]))).toEqual([failed]);
  expect(packingWarning(failed, base)).toBe(error);
});
