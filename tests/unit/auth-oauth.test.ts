import { test, expect, vi, afterEach } from "vitest";
import { exchange } from "@/server/services/oauthService";

afterEach(() => vi.unstubAllEnvs());

test.each(["GOOGLE", "FACEBOOK"] as const)("đổi mã %s và xử lý email theo nhà cung cấp", async provider => {
  vi.stubEnv(provider + "_CLIENT_ID", "test");
  vi.stubEnv(provider + "_CLIENT_SECRET", "test");
  const google = provider === "GOOGLE";
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ access_token: "fake" }))
    .mockResolvedValueOnce(Response.json(google
      ? { sub: "1", name: "Hà", email: "HA@example.com", email_verified: true }
      : { id: "1", name: "Hà" }));
  vi.stubGlobal("fetch", fetchMock);
  const profile = await exchange(provider, "code", "verifier");
  expect(profile.email).toBe(google ? "ha@example.com" : undefined);
  expect(profile.verified).toBe(google);
  expect(fetchMock.mock.calls[0][1].body.get("code_verifier")).toBe(google ? "verifier" : null);
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer fake");
});
