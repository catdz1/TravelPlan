import { create } from "zustand";

type Toast = { id: string; message: string; tone: "info" | "error" | "itinerary" };
interface UiState {
  exploreCartIds: string[];
  selectedDayId: string | null;
  globalSearchQuery: string;
  activeModals: string[];
  toasts: Toast[];
  togglePlace: (id: string) => void;
  clearCart: () => void;
  selectDay: (id: string | null) => void;
  setSearch: (query: string) => void;
  toggleModal: (name: string) => void;
  toast: (message: string, tone?: Toast["tone"]) => void;
  dismiss: (id: string) => void;
}

const toggle = (list: string[], id: string) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];

export const useUiStore = create<UiState>(set => ({
  exploreCartIds: [], selectedDayId: null, globalSearchQuery: "", activeModals: [], toasts: [],
  togglePlace: id => set(s => ({ exploreCartIds: toggle(s.exploreCartIds, id) })),
  clearCart: () => set({ exploreCartIds: [] }),
  selectDay: selectedDayId => set({ selectedDayId }),
  setSearch: globalSearchQuery => set({ globalSearchQuery }),
  toggleModal: name => set(s => ({ activeModals: toggle(s.activeModals, name) })),
  toast: (message, tone = "info") => set(s => ({
    toasts: [...s.toasts, { id: crypto.randomUUID(), message, tone }],
  })),
  dismiss: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
}));
