import { SEED_DATA } from "@/data/seed";
import type { TravelState } from "@/types/travel";

const key = "travelplan:v1:state";
const collections = ["days", "activities", "places", "reviews", "expenses", "settlements", "members", "notes", "checklist"] as const;

export function saveState(state: TravelState) {
  if (typeof window !== "undefined") window.localStorage.setItem(key, JSON.stringify(state));
}

export function resetDemoData() {
  const state = structuredClone(SEED_DATA);
  saveState(state);
  return state;
}

export function loadState(): TravelState {
  if (typeof window === "undefined") return structuredClone(SEED_DATA);
  try {
    const value = window.localStorage.getItem(key);
    if (value) {
      const state = JSON.parse(value);
      if (state?.version === 1 && typeof state.trip?.id === "string" &&
          collections.every(k => Array.isArray(state[k]) && state[k].every((row: {id: string}) => typeof row?.id === "string"))) {
        return state;
      }
    }
  } catch {
    // Dữ liệu không đọc được hoặc trình duyệt chặn lưu trữ.
  }
  try {
    return resetDemoData();
  } catch {
    return structuredClone(SEED_DATA);
  }
}

// Chỉ lưu bản sao riêng sau khi toàn bộ thay đổi thành công.
export function updateState<T>(edit: (draft: TravelState) => T): T {
  const draft = loadState();
  const result = edit(draft);
  saveState(draft);
  return result;
}

export function byId<T extends { id: string }>(items: T[], id: string): T {
  const row = items.find(item => item.id === id);
  if (!row) throw new Error("Không tìm thấy dữ liệu yêu cầu.");
  return row;
}
