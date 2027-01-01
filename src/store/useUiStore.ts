import type { RouteMode } from "@/lib/geo";
import { create } from "zustand";

type Toast = { id: string; message: string; tone: "info" | "error" | "itinerary" };
interface UiState {
  routeMode: RouteMode;
  setRouteMode: (mode: RouteMode) => void;
  selectedDayId: string | null;
  activeModals: string[];
  toasts: Toast[];
  selectDay: (id: string | null) => void;
  toggleModal: (name: string) => void;
  toast: (message: string, tone?: Toast["tone"]) => void;
  dismiss: (id: string) => void;
}

const toggle = (list: string[], id: string) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];

export const useUiStore = create<UiState>(set => ({
  routeMode: "driving", setRouteMode: routeMode => set({ routeMode }),
  selectedDayId: null, activeModals: [], toasts: [],
  selectDay: selectedDayId => set({ selectedDayId }),
  toggleModal: name => set(s => ({ activeModals: toggle(s.activeModals, name) })),
  toast: (message, tone = "info") => set(s => ({
    toasts: [...s.toasts, { id: crypto.randomUUID(), message, tone }],
  })),
  dismiss: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
}));
