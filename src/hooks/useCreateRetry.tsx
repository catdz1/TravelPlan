"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "@/services/api";

export function rejectedCreate(error: unknown): error is ApiError {
  return error instanceof ApiError && ([400, 403, 404, 422].includes(error.status) ||
    (error.status === 409 && ["IDEMPOTENCY_CONFLICT", "TRIP_DELETED", "ACTIVITY_DELETED", "PACKING_DELETED"].includes(error.code ?? "")));
}

export function confirmNewRequest() {
  return window.confirm("Yêu cầu cũ có thể đã được lưu. Bỏ theo dõi yêu cầu cũ và gửi yêu cầu mới có thể tạo bản trùng. Tiếp tục?");
}

// Chỉ giữ bản chụp trong vòng đời của form. Không thay nội dung khi gửi lại mã cũ.
export function useCreateRetry<T extends object, R>(
  send: (input: T & { requestId: string }) => Promise<R>,
  current: () => T | undefined,
  success: (result: R, sent: T, unchanged: boolean) => void,
) {
  type Snapshot = { body: T; requestId: string };
  const [pending, setPending] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const latest = useRef({ current, success });
  useLayoutEffect(() => { latest.current = { current, success }; });

  async function run(body: T) {
    if (running.current) return;
    const same = pending && JSON.stringify(body) === JSON.stringify(pending.body);
    if (pending && !same && !confirmNewRequest()) return;
    const snapshot = pending && same ? pending : { body: structuredClone(body), requestId: crypto.randomUUID() };
    running.current = true;
    setBusy(true);
    setError("");
    setPending(undefined);
    try {
      const result = await send({ ...snapshot.body, requestId: snapshot.requestId });
      const unchanged = JSON.stringify(latest.current.current()) === JSON.stringify(snapshot.body);
      latest.current.success(result, snapshot.body, unchanged);
    } catch (e) {
      if (rejectedCreate(e)) setError(e.message);
      else setPending(snapshot);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const feedback = busy ? <p role="status" className="text-xs text-primary">Đang gửi yêu cầu…</p> : pending ? <div role="alert" className="space-y-2 text-sm text-amber">
    <p>Chưa rõ yêu cầu trước đã được lưu chưa. Nếu đã chỉnh sửa, hãy chọn thử lại bản cũ hoặc xác nhận gửi bản mới.</p>
    <button type="button" className="font-semibold underline" onClick={() => run(pending.body)}>Thử lại đúng yêu cầu cũ</button>
    {JSON.stringify(current()) !== JSON.stringify(pending.body) &&
      <button type="submit" className="block font-semibold underline">Bỏ theo dõi yêu cầu cũ và gửi yêu cầu mới</button>}
  </div> : error && <p role="alert" className="text-danger">{error}</p>;
  return { run, busy, feedback, pending: !!pending };
}
