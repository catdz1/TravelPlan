import { feedback } from "@/lib/feedback";
import { useReloadTrip } from "@/components/layout/Workspace";

export function ExpenseError({ error, inForm }: { error: Error | null; inForm?: boolean }) {
  const reload = useReloadTrip();
  if (!error) return null;
  const { message, kind } = feedback(error);
  return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
    <span>{message}</span>
    {kind === "conflict" ? <button type="button" className="font-bold underline" onClick={reload}>Tải lại</button>
      : inForm && <button type="submit" className="font-bold underline">Thử lại</button>}
  </div>;
}
