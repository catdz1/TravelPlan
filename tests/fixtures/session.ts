import type { Page } from "@playwright/test";
import { signToken } from "../../src/server/auth/jwt";

export async function session(page: Page, family = "active") {
  const { token } = await signToken("access", family === "multi" ? "many" : "u", family);
  await page.context().addCookies([{
    name: "tp_access_token", value: token, domain: "127.0.0.1", path: "/", httpOnly: true,
  }]);
}
