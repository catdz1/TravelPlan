import { expect, test } from "vitest";
import { categoryColor, categoryTheme, toActivityCategory, toExpenseCategory } from "@/lib/category-theme";

test.each([
  ["accommodation", "Lưu trú", "#cce4fc", "#006194"],
  ["food", "Ăn uống", "#fcdcc0", "#894d00"],
  ["transport", "Di chuyển", "#86f2e4", "#006a61"],
  ["sightseeing", "Tham quan", "#e0f2fe", "#007bb9"],
  ["shopping", "Mua sắm", "#fcd8d4", "#ba1a1a"],
] as const)("ánh xạ hai chiều và màu Meridian của %s", (key, label, background, color) => {
  expect(toExpenseCategory(key)).toBe(label);
  expect(toActivityCategory(label)).toBe(key);
  expect(categoryTheme[key]).toMatchObject({ background, color });
  expect(categoryColor(label)).toBe(color);
});
