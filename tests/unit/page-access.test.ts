import { expect, test } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pageRedirect } from "@/lib/page-access";

test("Điều hướng theo phiên, chỉ giữ đích nội bộ và loại tham số RSC", () => {
  for (const path of ["/", "/login", "/register"]) {
    expect(pageRedirect(path, "", true)).toBe("/workspace");
    expect(pageRedirect(path, "", false)).toBeNull();
  }
  expect(pageRedirect("/explore", "", true)).toBeNull();
  expect(pageRedirect("/invitations", "?token=abc&_rsc=123", false)).toBe("/login?next=%2Finvitations%3Ftoken%3Dabc");
  for (const path of ["//evil.example", "/%252Fevil.example", "/%5Cevil.example", "/%0a"]) {
    expect(pageRedirect(path, "", false)).toBe("/login?next=%2Fworkspace");
  }
});

test("Chỉ bản nháp khoản chi được dùng bộ nhớ trình duyệt, không dùng kho dữ liệu cũ hay bộ mẫu", () => {
  for (const file of readdirSync("src", { recursive: true, encoding: "utf8" })) {
    if (file.startsWith("generated") || !/\.tsx?$/.test(file)) continue;
    const source = readFileSync(join("src", file), "utf8");
    if (file === join("lib", "pending-expense-store.ts")) {
      expect(source.match(/localStorage[^;\n]*/gi)).toEqual([
        "localStorage.getItem(key)", "localStorage.removeItem(key)", "localStorage.setItem(key, raw)",
      ]);
    } else expect(source, file).not.toMatch(/localStorage/i);
    expect(source, file).not.toMatch(/demo|data\/seed|services\/(storage|tripService|shareService|budgetService|placeService)|templateSlug|\/templates\//i);
  }
});
