import { ApiError } from "@/services/api";

export function ExpenseError({ error }: { error: Error | null }) {
  if (!error) return null;
  return <div role="alert" className="flex items-center gap-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
    <span>{!(error instanceof ApiError) ? "Chưa nhận được phản hồi. Hãy kiểm tra kết nối và thử lại." : error.message}</span>
    {error instanceof ApiError && error.status === 409 &&
      <button type="button" className="shrink-0 font-bold underline" onClick={() => window.location.reload()}>Tải lại</button>}
  </div>;
}
