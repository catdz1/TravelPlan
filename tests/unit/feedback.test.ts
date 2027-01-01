import { readFileSync } from "node:fs";
import { categoryTheme } from "@/lib/category-theme";
import { expect, test } from "vitest";
import { feedback } from "@/lib/feedback";
import { ApiError } from "@/services/api";

test("Phân biệt lỗi mạng, thời gian chờ và phản hồi HTTP", () => {
  expect(feedback(new TypeError("Failed to fetch")).kind).toBe("offline");
  expect(feedback(new DOMException("", "TimeoutError")).kind).toBe("timeout");
  for (const [status, kind] of [[401,"session"], [403,"forbidden"], [404,"missing"], [409,"conflict"],
    [500,"server"], [503,"server"], [408,"timeout"], [504,"timeout"]] as const) {
    expect(feedback(new ApiError(status, "Lỗi")).kind).toBe(kind);
  }
});

test("Độ tương phản chữ Meridian trên nền tương ứng đạt 4,5:1", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  function luminance(token: string) {
    const hex = css.match(new RegExp("--color-" + token + ": #([a-f0-9]{6});"))![1];
    return hex.match(/../g)!.reduce((sum, channel, i) => {
      const value = parseInt(channel, 16) / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    }, 0);
  }
  expect(categoryTheme.sightseeing.badge).toContain("text-primary");
  for (const [dark, light] of [["primary", "sightseeing-soft"], ["primary", "card"], ["primary", "primary-soft"],
    ["blue", "blue-soft"], ["mint", "mint-soft"], ["amber", "amber-soft"], ["danger", "danger-soft"],
    ["muted", "surface-low"], ["muted", "canvas"], ["muted", "card"], ["amber", "canvas"]]) {
    expect((luminance(light) + 0.05) / (luminance(dark) + 0.05), dark + "/" + light).toBeGreaterThanOrEqual(4.5);
  }
});
