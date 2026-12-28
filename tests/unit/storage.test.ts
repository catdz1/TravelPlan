import { beforeEach, expect, test, vi } from "vitest";
import { SEED_DATA } from "@/data/seed";
import { loadState, resetDemoData, saveState, updateState } from "@/services/storage";

const key = "travelplan:v2:state";
const cache = new Map<string, string>();

beforeEach(() => {
  cache.clear();
  vi.stubGlobal("window", { localStorage: {
    getItem: (k: string) => cache.get(k) ?? null,
    setItem: (k: string, value: string) => cache.set(k, value),
  } });
});

test("ghi và đọc đúng một khóa v2, không chia sẻ tham chiếu", () => {
  const draft = structuredClone(SEED_DATA);
  draft.trip.title = "Lịch riêng";
  saveState(draft);
  expect([...cache.keys()]).toEqual([key]);
  expect(JSON.parse(cache.get(key)!)).toEqual(draft);
  draft.trip.title = "Chưa lưu";
  expect(loadState().trip.title).toBe("Lịch riêng");
  expect(loadState().version).toBe(2);
});

test("bỏ qua khóa v1 và không xóa dữ liệu cũ", () => {
  const old = JSON.stringify({ ...SEED_DATA, version: 1, notes: [] });
  cache.set("travelplan:v1:state", old);
  expect(loadState()).toEqual(SEED_DATA);
  expect(cache.get("travelplan:v1:state")).toBe(old);
  expect(JSON.parse(cache.get(key)!)).toEqual(SEED_DATA);
});

test.each([
  ["JSON hỏng", "{broken"],
  ["sai phiên bản", JSON.stringify({ ...SEED_DATA, version: 1 })],
  ["thiếu danh sách", JSON.stringify({ ...SEED_DATA, members: null })],
])("khôi phục bản sao sâu khi %s", (_, value) => {
  cache.set(key, value);
  const snapshot = structuredClone(SEED_DATA);
  const state = loadState();
  expect(state).toEqual(snapshot);
  state.places[0].highlights[0].title = "Đã sửa";
  state.expenses[0].participant_ids.push("test");
  expect(SEED_DATA).toEqual(snapshot);
  expect(JSON.parse(cache.get(key)!)).toEqual(snapshot);
});

test("resetDemoData thay thế dữ liệu đã sửa bằng bản sao của mẫu", () => {
  updateState(s => { s.trip.title = "Thay đổi"; s.notes.length = 0; });
  expect(loadState().notes).toHaveLength(0);
  const restored = resetDemoData();
  expect(restored).toEqual(SEED_DATA);
  expect(restored.notes).not.toBe(SEED_DATA.notes);
  expect(loadState()).toEqual(SEED_DATA);
});

test("không ghi dở dang khi cập nhật thất bại", () => {
  saveState(SEED_DATA);
  expect(() => updateState(s => { s.days.pop(); throw new Error("Hủy"); })).toThrow("Hủy");
  expect(loadState()).toEqual(SEED_DATA);
});

test("SSR không đọc window và không trả tham chiếu dữ liệu gốc", () => {
  vi.stubGlobal("window", undefined);
  const result = loadState();
  expect(result).toEqual(SEED_DATA);
  expect(result.trip).not.toBe(SEED_DATA.trip);
  saveState(result);
  expect(cache.size).toBe(0);
});
