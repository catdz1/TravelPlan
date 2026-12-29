import { expect, test } from "vitest";
import { SEED_DATA as seed } from "../fixtures/trip";
import { exportCsv } from "@/lib/export-csv";

const report = (description: string) => exportCsv([{ ...seed.expenses[0], description }], seed.members);

test("CSV có BOM UTF-8, tiêu đề tiếng Việt và số tiền nguyên", () => {
  const csv = exportCsv(seed.expenses, seed.members);
  expect(Buffer.from(csv).subarray(0, 3).toString("hex")).toBe("efbbbf");
  expect(csv.split("\r\n")[0]).toBe("\uFEFFNgày,Hạng mục,Nội dung,Người ứng,Số tiền (đ),Trạng thái");
  expect(csv).toContain(",Phạm Hoàng Nam,4200000,Đã thanh toán\r\n");
  expect(csv).toContain(",Lê Thảo Vy,500000,Chờ xác nhận\r\n");
});

test("giữ dấu phẩy, dấu nháy và xuống dòng trong cùng một ô", () => {
  expect(report('Đặt "phòng",\r\ntầng 2')).toContain('09/01/2027,Lưu trú,"Đặt ""phòng"",\r\ntầng 2",Phạm Hoàng Nam,');
});

test.each(["=1+1", "+123", "-5", "@SUM(A1)", " \t=1"])("vô hiệu hóa công thức %s", text => {
  expect(report(text)).toContain(",Lưu trú,'" + text + ",Phạm Hoàng Nam,");
});
