import { rejectedCreate, confirmNewRequest } from "@/hooks/useCreateRetry";
import type { Place } from "@/types/travel";
import { useRef, useState } from "react";

type Creation = { place: Place; dayId: string };
type Write = (versions: Map<string, number>, retry: boolean) => Promise<unknown>;

// Giữ thứ tự khi người dùng sửa liên tiếp nhiều ô. Khi lỗi, giữ nguyên thao tác đầu hàng để thử lại.
export function usePlannerSave() {
  const queue = useRef<{ write: Write; create?: Creation }[]>([]);
  // Chỉ nối phiên bản đã lưu thành công trong cùng hàng đợi chỉnh sửa nhanh.
  const versions = useRef(new Map<string, number>());
  const [creating, setCreating] = useState<Creation>();
  const [dismissed, setDismissed] = useState(false);
  const [rejected, setRejected] = useState(false);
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
        await queue.current[0].write(versions.current, retrying);
        retrying = false;
        queue.current.shift();
      }
      versions.current.clear();
      setCreating(undefined);
      setStatus("saved");
    } catch (error) {
      const create = queue.current[0].create;
      setCreating(create);
      setRejected(!!create && rejectedCreate(error));
      setMessage(create && error instanceof SyntaxError ? "Không đọc được phản hồi." : error instanceof Error && !(error instanceof TypeError)
        ? error.message : "Kiểm tra kết nối mạng.");
      setStatus("failed");
    } finally {
      running.current = false;
    }
  }

  function save(write: Write, create?: Creation) {
    if (status === "failed") {
      if (!create || !creating || running.current || queue.current.length !== 1 ||
        create.dayId === creating.dayId || !confirmNewRequest()) return false;
      queue.current.shift();
    }
    if (create && queue.current.length) return false;
    setDismissed(false);
    queue.current.push({ write, create });
    void flush();
    return true;
  }
  function discardCreate() {
    if (!creating || running.current || (!rejected && !confirmNewRequest())) return;
    queue.current.shift();
    setRejected(false);
    setCreating(undefined);
    if (queue.current.length) void flush();
    else {
      versions.current.clear();
      setDismissed(true);
      setStatus("saved");
    }
  }
  return { save, status, message, retry: flush, creating, rejected, dismissed, discardCreate };
}
