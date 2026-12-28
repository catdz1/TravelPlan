import { useWorkspace } from "@/components/layout/Workspace";
import { useEffect, useRef, useState } from "react";
import { CheckCheck, ListChecks, NotebookPen, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Badge } from "@/components/ui/Badge";
import { useTripMutations } from "@/hooks/useTripMutations";
import { checklistProgress } from "@/lib/selectors";
import type { Note, TravelState } from "@/types/travel";

function QuickAdd({ placeholder, add }: { placeholder: string; add: (value: string, done: () => void) => void }) {
  const [value, setValue] = useState("");
  return <form className="mt-4 flex gap-2" onSubmit={e => {
    e.preventDefault();
    if (value.trim()) add(value.trim(), () => setValue(""));
  }}>
    <Input className="flex-1" placeholder={placeholder} aria-label={placeholder} value={value} onChange={e => setValue(e.target.value)} />
    <Button type="submit" disabled={!value.trim()}>Thêm</Button>
  </form>;
}

function NoteRow({ note, index, save, remove }: {
  note: Note; index: number; save: (value: string) => void; remove: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useRef<(() => void) | null>(null);
  useEffect(() => {
    const commit = () => flush.current?.();
    window.addEventListener("pagehide", commit);
    return () => {
      window.removeEventListener("pagehide", commit);
      commit();
    };
  }, []);
  return <div className="flex items-start gap-2 rounded-lg bg-canvas p-3">
    <textarea aria-label={`Ghi chú ${index + 1}`} defaultValue={note.content} rows={2}
      className="field-sizing-content min-h-10 flex-1 resize-y leading-5"
      onBlur={() => flush.current?.()}
      onChange={e => {
        const text = e.target.value;
        clearTimeout(timer.current);
        flush.current = () => {
          clearTimeout(timer.current);
          flush.current = null;
          save(text);
        };
        timer.current = setTimeout(flush.current, 450);
      }} />
    <button aria-label={`Xóa ghi chú ${index + 1}`} className="text-muted hover:text-danger" onClick={remove}><Trash2 size={16} /></button>
  </div>;
}

export function PackingAndNotes({ notes, checklist }: Pick<TravelState, "notes" | "checklist">) {
  const { demo, viewer } = useWorkspace();
  const { updateChecklistItem, addNote, updateNote, removeNote, toggleChecklistItem, addChecklistItem, removeChecklistItem } = useTripMutations();
  const { checked, total } = checklistProgress(checklist);
  return <>
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-2">
        <NotebookPen size={19} className="text-primary" />
        <h2 className="mr-auto text-lg font-semibold">{demo ? "Ghi chú cá nhân" : "Ghi chú chuyến đi"}</h2>
        {!viewer && <span title={demo ? "Đã lưu tự động trên trình duyệt này" : "Lưu vào chuyến đi"}>
          <Badge tone="success"><CheckCheck size={16} />{updateNote.isPending ? "Đang lưu" : "Tự động lưu"}</Badge>
        </span>}
      </div>
      <div className="space-y-2">
        {notes.map((note, index) => viewer ? <p key={note.id} className="whitespace-pre-wrap">{note.content}</p> : <NoteRow key={note.id} note={note} index={index}
          save={content => updateNote.mutate({ id: note.id, content })} remove={() => removeNote.mutate(note.id)} />)}
      </div>
      {!viewer && <QuickAdd placeholder="Thêm ghi chú nhanh..." add={(v, done) => addNote.mutate(v, { onSuccess: done })} />}
    </Card>
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-2">
        <ListChecks size={20} className="text-primary" />
        <h2 className="mr-auto text-lg font-semibold">Danh sách đồ cần mang</h2>
        <Badge>{checked} / {total}</Badge>
      </div>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-surface-low">
        <div className="h-full bg-primary transition-all" style={{ width: (total ? checked * 100 / total : 0) + "%" }} />
      </div>
      {checklist.map(item => <div key={item.id} className="flex items-center gap-2 py-2">
        <div className="flex flex-1 items-center gap-3">
          <Checkbox aria-label={item.label} disabled={viewer} checked={item.is_checked} onChange={() => toggleChecklistItem.mutate(item.id)} />
          {viewer ? <span>{item.label}</span> : <Input aria-label={"Tên vật dụng " + item.label}
            className={"flex-1 border-none! p-1! " + (item.is_checked ? "text-muted line-through" : "")}
            defaultValue={item.label} onBlur={e => {
              const label = e.target.value.trim();
              if (!label) e.target.value = item.label;
              else if (label !== item.label) updateChecklistItem.mutate({ id: item.id, label });
            }} />}
        </div>
        {!viewer && <button aria-label={"Xóa " + item.label} className="text-muted hover:text-danger" onClick={() => removeChecklistItem.mutate(item.id)}><Trash2 size={16} /></button>}
      </div>)}
      {!viewer && <QuickAdd placeholder="Thêm đồ cần mang..." add={(v, done) => addChecklistItem.mutate(v, { onSuccess: done })} />}
    </Card>
  </>;
}
