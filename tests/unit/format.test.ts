import { expect, test } from "vitest";
import { formatCurrency, formatDate, formatDistance, formatDuration, formatPercent, formatTime } from "@/lib/format";

test("tiền đồng có dấu chấm hàng nghìn, giữ dấu âm khi vượt ngân sách", () => {
  expect(formatCurrency(12500000)).toBe("12.500.000 đ");
  expect(formatCurrency(-1250)).toBe("-1.250 đ");
  expect(formatCurrency(0)).toBe("0 đ");
});

test("phần trăm và km dùng dấu phẩy, làm tròn đến một chữ số", () => {
  expect(formatPercent(62.5)).toBe("62,5%");
  expect(formatPercent(100)).toBe("100%");
  expect(formatDistance(5.24)).toBe("5,2 km");
  expect(formatDistance(5.26)).toBe("5,3 km");
});

test("ngày ISO giữ nguyên ngày lịch ở múi giờ phía Tây UTC", () => {
  const original = process.env.TZ;
  try {
    process.env.TZ = "America/Los_Angeles";
    expect(formatDate("2027-01-01")).toBe("01/01/2027");
    expect(formatDate("2024-02-29", true)).toBe("29/02");
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test("giờ 24h có hai chữ số và bỏ giây", () => {
  expect(formatTime("8:5")).toBe("08:05");
  expect(formatTime("23:59:45")).toBe("23:59");
  expect(formatTime("0:0")).toBe("00:00");
});

test.each([[0, "0 phút"], [45, "45 phút"], [60, "1 giờ"], [90, "1 giờ 30 phút"]] as const)(
  "định dạng %i phút", (minutes, expected) => expect(formatDuration(minutes)).toBe(expected),
);
