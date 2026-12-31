import { expect, test } from "vitest";
import { canonicalSettlementKey } from "@/lib/settlement-request";
import { transferSchema } from "@/lib/validation/collab";
import { settlementHash } from "@/server/services/finance";

test("Dấu vân tay thanh toán giữ đúng chiều chuyển và số tiền", () => {
  const body = { fromMemberId: "a", toMemberId: "b", amount: 20000 };
  const spaced = { amount: 20000, toMemberId: " b ", fromMemberId: " a " };
  expect(canonicalSettlementKey(spaced)).toBe(canonicalSettlementKey(body));
  expect(settlementHash(spaced)).toBe(settlementHash(body));
  expect(settlementHash(body)).toMatch(/^[a-f0-9]{64}$/);
  for (const change of [{ amount: 25000 }, { fromMemberId: "c" }, { toMemberId: "c" }, { fromMemberId: "b", toMemberId: "a" }])
    expect(settlementHash({ ...body, ...change })).not.toBe(settlementHash(body));
  expect(() => canonicalSettlementKey({ ...body, amount: 0.5 })).toThrow();
  expect(transferSchema.safeParse(body).success).toBe(false);
  expect(transferSchema.parse({ ...spaced, requestId: crypto.randomUUID() })).toMatchObject(body);
});
