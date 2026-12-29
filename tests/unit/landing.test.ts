import { expect, test } from "vitest";
import { activities, budget, costs, members, shareOf, spent } from "@/components/landing/illustration";
import { formatCurrency } from "@/lib/format";

test("Các chỉ số trong hình minh họa khớp với năm hạng mục", () => {
  expect(formatCurrency(spent)).toBe("12.500.000 đ");
  expect(formatCurrency(budget - spent)).toBe("7.500.000 đ");
  expect(shareOf(spent, budget)).toBe("62,5%");
  expect(costs.map(item => [item.label, shareOf(item.amount, spent)])).toEqual([
    ["Lưu trú", "33,6%"], ["Ăn uống", "18,4%"], ["Di chuyển", "7,2%"], ["Tham quan", "36,8%"], ["Mua sắm", "4,0%"],
  ]);
});

test("Lịch trình minh họa giữ thứ tự và chỉ sử dụng ảnh trong dự án", () => {
  expect(activities.map(([time, name]) => time + " " + name)).toEqual([
    "08:00 Biển Mỹ Khê", "10:30 Ngũ Hành Sơn", "16:00 Phố cổ Hội An",
  ]);
  expect(activities.every(([, , src]) => src.startsWith("/images/"))).toBe(true);
  expect(members.map(([, , role]) => role)).toEqual(["Chủ sở hữu", "Có thể chỉnh sửa", "Có thể chỉnh sửa", "Chỉ xem"]);
});
