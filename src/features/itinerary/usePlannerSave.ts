import { useRef, useState } from "react";

type Write = () => Promise<unknown>;

// Giữ thứ tự khi người dùng sửa liên tiếp nhiều ô. Khi lỗi, giữ nguyên thao tác đầu hàng để thử lại.
export function usePlannerSave() {
  const queue = useRef<Write[]>([]);
  const running = useRef(false);
  const [status, setStatus] = useState<"saving" | "saved" | "failed">("saved");
  const [message, setMessage] = useState("");

  async function flush() {
    if (running.current) return;
    running.current = true;
    setStatus("saving");
    try {
      while (queue.current.length) {
        await queue.current[0]();
        queue.current.shift();
      }
      setStatus("saved");
    } catch (error) {
      setMessage(error instanceof Error && !(error instanceof TypeError)
        ? error.message : "Kiểm tra kết nối mạng.");
      setStatus("failed");
    } finally {
      running.current = false;
    }
  }

  function save(write: Write, exclusive = false) {
    if (status === "failed" || (exclusive && queue.current.length)) return false;
    queue.current.push(write);
    void flush();
    return true;
  }
  return { save, status, message, retry: flush };
}
