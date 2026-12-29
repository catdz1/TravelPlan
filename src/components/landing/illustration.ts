import { categoryTheme } from "@/lib/category-theme";

export const activities = [
  ["08:00", "Biển Mỹ Khê", "/images/landing/my-khe.svg"],
  ["10:30", "Ngũ Hành Sơn", "/images/landing/ngu-hanh-son.svg"],
  ["16:00", "Phố cổ Hội An", "/images/places/hoi-an-1.jpg"],
] as const;

export const members = [
  ["Nguyễn Minh Anh", "minh-anh", "Chủ sở hữu"],
  ["Phạm Hoàng Nam", "hoang-nam", "Có thể chỉnh sửa"],
  ["Trần Tuấn Kiệt", "tuan-kiet", "Có thể chỉnh sửa"],
  ["Lê Thảo Vy", "thao-vy", "Chỉ xem"],
] as const;

export const budget = 20_000_000;
export const costs = [
  { ...categoryTheme.accommodation, amount: 4_200_000 },
  { ...categoryTheme.food, amount: 2_300_000 },
  { ...categoryTheme.transport, amount: 900_000 },
  { ...categoryTheme.sightseeing, amount: 4_600_000 },
  { ...categoryTheme.shopping, amount: 500_000 },
];
export const spent = costs.reduce((sum, item) => sum + item.amount, 0);
export const shareOf = (amount: number, total: number) =>
  (amount / total).toLocaleString("vi-VN", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
