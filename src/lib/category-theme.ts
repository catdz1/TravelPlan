import type { ActivityCategory, ExpenseCategory } from "@/types/travel";

export const categoryTheme = {
  accommodation: { label: "Lưu trú", background: "#cce4fc", color: "#006194", badge: "bg-blue-soft text-accommodation" },
  food: { label: "Ăn uống", background: "#fcdcc0", color: "#894d00", badge: "bg-amber-soft text-food" },
  transport: { label: "Di chuyển", background: "#86f2e4", color: "#006a61", badge: "bg-mint-soft text-transport" },
  sightseeing: { label: "Tham quan", background: "#e0f2fe", color: "#007bb9", badge: "bg-sightseeing-soft text-sightseeing" },
  shopping: { label: "Mua sắm", background: "#fcd8d4", color: "#ba1a1a", badge: "bg-danger-soft text-shopping" },
} as const satisfies Record<ActivityCategory, { label: ExpenseCategory; background: string; color: string; badge: string }>;

export const activityCategories = Object.keys(categoryTheme) as ActivityCategory[];
export const toExpenseCategory = (key: ActivityCategory) => categoryTheme[key].label;
export const toActivityCategory = (label: ExpenseCategory) =>
  activityCategories.find(key => toExpenseCategory(key) === label)!;

// Dùng cùng màu chữ cho biểu đồ và điểm đánh dấu trên bản đồ.
export const categoryColor = (label: ExpenseCategory) => categoryTheme[toActivityCategory(label)].color;
