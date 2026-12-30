import { useRef, useState } from "react";

type Write = (versions: Map<string, number>, retry: boolean) => Promise<unknown>;

// Giữ thứ tự khi người dùng sửa liên tiếp nhiều ô. Khi lỗi, giữ nguyên thao tác đầu hàng để thử lại.
export function usePlannerSave() {
  const queue = useRef<Write[]>([]);
  // Chỉ nối phiên bản đã lưu thành công trong cùng hàng đợi chỉnh sửa nhanh.
  const versions = useRef(new Map<string, number>());
  const running = useRef(false);
  const [status, setStatus] = useState<"saving" | "saved" | "failed">("saved");
  const [message, setMessage] = useState("");

  async function flush() {
    if (running.current) return;
    running.current = true;
    let retrying = status === "failed";
    setStatus("saving");
    try {
      while (queue.current.length) {
        await queue.current[0](versions.current, retrying);
        retrying = false;
        queue.current.shift();
      }
      versions.current.clear();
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
