// Nạp riêng vào tiến trình next start của Playwright. Không kết nối cơ sở dữ liệu thật.
import pg from "pg";

if (process.env.DATABASE_URL !== "postgresql://127.0.0.1:1/playwright") throw Error("Sai cấu hình CSDL kiểm thử");

pg.Pool.prototype.query = async function ({ text, values }) {
  if (text.includes('"users"') && text.includes('"refresh_tokens"')) {
    const active = values.includes("u") && values.includes("active");
    const fields = ["id", "name", "email", "emailVerifiedAt", "avatarUrl", "systemRole"]
      .map(name => ({ name, dataTypeID: name === "emailVerifiedAt" ? 1114 : 25 }));
    return { fields, rows: active ? [["u", "Hà", "me@example.org", "2026-01-01T00:00:00.000Z", "", "USER"]] : [] };
  }
  if (text.includes('"trips"') && text.includes('"shareToken"')) {
    return { fields: [{ name: "id", dataTypeID: 25 }], rows: values.includes("a".repeat(64)) ? [["trip"]] : [] };
  }
  throw Error("Truy vấn ngoài phạm vi kiểm thử");
};
