import { MAX_BODY_BYTES } from "@/lib/validation/limits";
import { AuthError } from "../auth/guards";

export async function readBody(request: Request, maxBytes = MAX_BODY_BYTES, empty?: object): Promise<unknown> {
  const tooLarge = () => new AuthError(413, `Nội dung yêu cầu vượt quá ${maxBytes / 1024} KiB.`);
  const length = request.headers.get("content-length");
  if (length && /^\d+$/.test(length) && Number(length) > maxBytes) {
    void request.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  const reader = request.body?.getReader();
  if (!reader) {
    if (empty) return empty;
    throw new SyntaxError("Thiếu nội dung yêu cầu.");
  }
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        throw tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  const raw = text + decoder.decode();
  return raw === "" && empty ? empty : JSON.parse(raw);
}
