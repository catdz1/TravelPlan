import { MAX_CHECKLIST_LENGTH, MAX_NOTE_LENGTH } from "@/lib/validation/limits";
import { useSyncPause, useWorkspace } from "@/components/layout/Workspace";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { ListChecks, NotebookPen, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Badge } from "@/components/ui/Badge";
import { useTripMutations } from "@/hooks/useTripMutations";
import { useCreateRetry } from "@/hooks/useCreateRetry";
import { checklistProgress } from "@/lib/selectors";
import { tripKeys } from "@/lib/trip-queries";
import { api, ApiError } from "@/services/api";
import { dirty, packingRows, packingWarning, savedDraft, type PackingDraft, type PackingValue } from "@/lib/packing-draft";
import type { TravelState } from "@/types/travel";

function useBeforeUnload(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
}

function QuickAdd({ placeholder, add, maxLength }: {
  maxLength: number; placeholder: string; add: (body: { value: string; requestId: string }) => Promise<unknown>;
}) {
  const [value, setValue] = useState("");
  const body = value.trim() ? { value: value.trim() } : undefined;
  const retry = useCreateRetry(add, () => body, (_, __, unchanged) => {
    if (unchanged) setValue("");
  });
  useBeforeUnload(!!value || retry.busy || retry.pending);
  return <form className="mt-3 flex flex-wrap gap-2" onSubmit={e => {
    e.preventDefault();
    if (body) void retry.run(body);
  }}>
    <Input maxLength={maxLength} className="flex-1" placeholder={placeholder} aria-label={placeholder} value={value} onChange={e => setValue(e.target.value)} />
    <Button type="submit" disabled={retry.busy || !body}>Thêm</Button>
    {retry.feedback && <div className="basis-full">{retry.feedback}</div>}
  </form>;
}

type Action = "save" | "delete" | "reload" | boolean;
type Change = (update: (current: PackingDraft) => PackingDraft | undefined) => void;

function EditableRow({ row, server, index, change, write, reload }: {
  row: PackingDraft; server?: PackingValue; index: number; change: Change;
  write: (action: Exclude<Action, "reload">) => Promise<PackingValue | undefined>;
  reload: () => Promise<unknown>;
}) {
  const running = useRef(false);
  const { base, draft, busy } = row;
  const note = base.checked === undefined;
  const warning = packingWarning(row, server);
  const modified = dirty(row);
  const canSave = modified && !!draft.trim() && !busy && !warning;
  const retry = row.retryable && modified && draft.trim() && server?.version === base.version;
  async function run(action: Action) {
    if (running.current || busy || (action !== "reload" && warning && !(action === "save" && retry))) return;
    if (action === "reload" && modified && !window.confirm("Tải lại sẽ bỏ nội dung đang sửa. Tiếp tục?")) return;
    if (action === "delete" && modified && !window.confirm("Xóa cả nội dung đang sửa?")) return;
    running.current = true;
    change(current => ({ ...current, busy: typeof action === "boolean" ? "save" : action }));
    try {
      if (action === "reload") {
        await reload();
        change(() => undefined);
      } else {
        const updated = await write(action);
        change(current => updated ? savedDraft(current, action === "save" ? draft : undefined, updated) : undefined);
      }
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      const error = status === 409 ? "Đã bị thành viên khác chỉnh sửa. Hãy tải lại."
        : status === 404 ? "Đã bị thành viên khác xóa."
        : e instanceof ApiError && status < 500 ? e.message
        : "Mất kết nối hoặc máy chủ chưa phản hồi. Chưa xác nhận được kết quả.";
      change(current => ({ ...current, busy: undefined, error, conflict: status === 409 || current.conflict, retryable: action === "save" && (!status || status === 401 || status >= 500) }));
    } finally {
      running.current = false;
    }
  }

  const flush = useEffectEvent(() => { if (canSave) void run("save"); });
  useEffect(() => {
    if (!note || !canSave) return;
    const timer = setTimeout(() => flush(), 450);
    return () => clearTimeout(timer);
  }, [note, canSave, draft]);
  useEffect(() => {
    if (!note) return;
    const commit = () => flush();
    window.addEventListener("pagehide", commit);
    return () => { window.removeEventListener("pagehide", commit); commit(); };
  }, [note]);

  const field = {
    "aria-invalid": !!warning, "aria-describedby": warning ? "warning-" + base.id : undefined,
    value: draft, readOnly: busy === "reload" || busy === "delete",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      change(current => ({ ...current, draft: value }));
    },
    onBlur: (e: React.FocusEvent) => {
      if (canSave && !e.currentTarget.closest("[data-packing-row]")?.contains(e.relatedTarget)) void run("save");
    },
  };
  return <div data-packing-row className={note ? "rounded-lg bg-canvas p-3" : "py-1"}>
    <div className={"flex gap-2 " + (note ? "items-start" : "items-center")}>
      {note ? <textarea {...field} aria-label={"Ghi chú " + (index + 1)} rows={2} maxLength={MAX_NOTE_LENGTH}
        className="field-sizing-content min-h-10 min-w-0 flex-1 resize-y leading-5" /> : <>
        <Checkbox aria-label={base.text} disabled={!!busy || !!warning} checked={base.checked}
          onChange={e => void run(e.currentTarget.checked)} />
        <Input {...field} aria-label={"Tên vật dụng " + base.text} maxLength={MAX_CHECKLIST_LENGTH}
          className={"flex-1 border-none! p-1! " + (base.checked ? "text-muted line-through" : "")} />
      </>}
      <button aria-label={note ? "Xóa ghi chú " + (index + 1) : "Xóa " + base.text}
        disabled={!!busy || !!warning} className="text-muted hover:text-danger" onClick={() => run("delete")}><Trash2 size={16} /></button>
    </div>
    {warning ? <div id={"warning-" + base.id} role="alert" className="mt-1 flex flex-wrap gap-2 text-xs text-danger">
      <span>{warning}</span>
      {retry && <button className="font-semibold underline" onClick={() => run("save")}>Thử lưu lại</button>}
      <button className="font-semibold underline" onClick={() => run("reload")}>Tải lại</button>
    </div> : busy ? <p role="status" className="text-xs text-muted">{busy === "reload" ? "Đang tải lại…" : "Đang lưu…"}</p>
      : modified && <><span role="status" className="mr-2 text-xs text-amber">Bản nháp chưa lưu</span><button className="text-xs font-semibold text-primary" disabled={!canSave} onClick={() => run("save")}>
        {canSave ? "Lưu" : "Nội dung không được để trống"}
      </button></>}
  </div>;
}

// Giữ nháp ở cấp danh sách để không mất ô đang sửa khi refetch không còn trả về ID đó.
function EditableList({ values, note = false }: { values: PackingValue[]; note?: boolean }) {
  const { id } = useWorkspace();
  const { user } = useAuth();
  const client = useQueryClient();
  const [edits, setEdits] = useState(new Map<string, PackingDraft>());
  useSyncPause([...edits.values()].some(row => row.conflict));
  useBeforeUnload([...edits.values()].some(row => dirty(row) || row.busy === "save" || row.retryable));
  const { updateNote, updateChecklistItem, removeNote, removeChecklistItem } = useTripMutations();
  async function reload() {
    if (!id) throw new Error();
    const queryKey = tripKeys.trip(user?.id, id);
    await client.cancelQueries({ queryKey, exact: true });
    await client.fetchQuery({ queryKey, staleTime: 0, networkMode: "always", retry: false,
      queryFn: () => api("trips/" + encodeURIComponent(id), "GET", undefined, AbortSignal.timeout(30000), "summary") });
  }
  const server = new Map(values.map(v => [v.id, v]));
  return packingRows(values, edits).map((row, index) => {
    const key = row.base.id;
    const snapshot = { id: key, expectedVersion: row.base.version };
    const change: Change = update => setEdits(previous => {
      const next = new Map(previous);
      const current = previous.get(key);
      const updated = update(current && current.base.version >= row.base.version ? current : row);
      if (updated) next.set(key, updated);
      else next.delete(key);
      return next;
    });
    return <EditableRow key={key} row={row} server={server.get(key)} index={index} change={change} reload={reload}
      write={async action => {
        try {
          if (action === "delete") {
            await (note ? removeNote : removeChecklistItem).mutateAsync(snapshot);
            return;
          }
          if (note) {
            const saved = await updateNote.mutateAsync({ ...snapshot, content: row.draft });
            return { id: key, text: saved.content, version: saved.version };
          }
          const saved = await updateChecklistItem.mutateAsync({ ...snapshot,
            ...(typeof action === "boolean" ? { isChecked: action } : { label: row.draft }) });
          return { id: key, text: saved.label, checked: saved.isChecked, version: saved.version };
        } catch (error) {
          // Từng dòng giữ xung đột kể cả sau khi reset mutation.
          if (action === "delete") (note ? removeNote : removeChecklistItem).reset();
          else (note ? updateNote : updateChecklistItem).reset();
          throw error;
        }
      }} />;
  });
}

export function PackingAndNotes({ notes, checklist }: Pick<TravelState, "notes" | "checklist">) {
  const { viewer } = useWorkspace();
  const { addNote, addChecklistItem } = useTripMutations();
  const { checked, total } = checklistProgress(checklist);
  return <>
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <NotebookPen size={19} className="text-primary" />
        <h2 className="mr-auto text-base font-semibold">Ghi chú chuyến đi</h2>
        {!viewer && <Badge>Tự động lưu</Badge>}
      </div>
      <div className="space-y-2">
        {!notes.length && <p className="text-sm text-muted">Chưa có ghi chú.</p>}
        {viewer ? notes.map(n => <p key={n.id} className="wrap-anywhere whitespace-pre-wrap">{n.content}</p>) :
          <EditableList note values={notes.map(n => ({ id: n.id, text: n.content, version: n.version }))} />}
      </div>
      {!viewer && <QuickAdd maxLength={MAX_NOTE_LENGTH} placeholder="Thêm ghi chú nhanh..."
        add={({ value, requestId }) => addNote.mutateAsync({ content: value, requestId })} />}
    </Card>
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ListChecks size={20} className="text-primary" />
        <h2 className="mr-auto text-base font-semibold">Danh sách đồ cần mang</h2>
        <Badge>{checked} / {total}</Badge>
      </div>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-surface-low">
        <div className="h-full bg-primary transition-all" style={{ width: (total ? checked * 100 / total : 0) + "%" }} />
      </div>
      {!checklist.length && <p className="text-sm text-muted">Chưa có vật dụng.</p>}
      {viewer ? checklist.map(item => <div key={item.id} className="flex items-center gap-3 py-1 wrap-anywhere">
        <Checkbox aria-label={item.label} disabled checked={item.is_checked} /><span>{item.label}</span>
      </div>) : <>
        <EditableList values={checklist.map(i => ({ id: i.id, text: i.label, checked: i.is_checked, version: i.version }))} />
        <QuickAdd maxLength={MAX_CHECKLIST_LENGTH} placeholder="Thêm đồ cần mang..."
          add={({ value, requestId }) => addChecklistItem.mutateAsync({ label: value, requestId })} />
      </>}
    </Card>
  </>;
}
