import { useEffect, useRef, useState } from "react";
import { Check, Copy, Globe, Link2, LockKeyhole } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useTripState } from "@/hooks/useTripState";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useShareMutations } from "@/hooks/useShareMutations";
import { useUiStore } from "@/store/useUiStore";
import type { Trip } from "@/types/travel";
import { copyLink } from "../copyLink";

const modes = [
  ["private", LockKeyhole, "Riêng tư", "Chỉ những người được mời mới có quyền truy cập."],
  ["public", Globe, "Công khai", "Bất kỳ ai có liên kết đều có thể xem lịch trình."],
] as const;

export function ShareLink({ trip }: { trip: Trip }) {
  const { demo, owner } = useTripState();
  const [confirm, setConfirm] = useState(false);
  const { updateShareAccess } = useShareMutations();
  const toast = useUiStore(s => s.toast);
  const url = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  function focusUrl() {
    url.current?.focus();
    url.current?.select();
  }
  useEffect(() => {
    window.addEventListener("travelplan:focus-url", focusUrl);
    return () => {
      window.removeEventListener("travelplan:focus-url", focusUrl);
      window.clearTimeout(timer.current);
    };
  }, []);
  async function copy() {
    if (!await copyLink(trip.share_url)) {
      focusUrl();
      toast("Liên kết đã được chọn. Nhấn Ctrl+C để sao chép.");
      return;
    }
    toast("Đã sao chép liên kết chuyến đi.");
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  }
  return <Card className="space-y-5 p-6">
    <h2 className="flex items-center gap-2 text-lg font-semibold"><Link2 className="text-primary" size={20} />Liên kết chia sẻ chuyến đi</h2>
    {!owner ? <p>Trạng thái chia sẻ · {trip.share_access === "public" ? "Công khai" : "Riêng tư"}</p> :
    <div className="grid grid-cols-2 gap-3">
      {modes.map(([mode, Icon, title, hint]) => <label key={mode}
        className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4 has-checked:border-primary has-checked:bg-primary-soft">
        <Icon size={19} className="shrink-0 text-primary" />
        <span><strong>{title}</strong><span className="mt-1 block text-xs leading-5 text-muted">{hint}</span></span>
        <input disabled={updateShareAccess.isPending} type="radio" name="access" aria-label={title} className="size-4 shrink-0 accent-primary"
          checked={trip.share_access === mode} onChange={() => { setCopied(false); updateShareAccess.mutate(mode); }} />
      </label>)}
    </div>}
    {owner && trip.share_url && <><div className="flex gap-3">
      <Input ref={url} readOnly aria-label="Liên kết chuyến đi" className="flex-1 bg-surface-low! text-muted" value={trip.share_url} />
      <Button onClick={copy}>{copied ? <><Check size={16} />Đã sao chép</> : <><Copy size={16} />Sao chép liên kết</>}</Button>
    </div>
    {!demo && <div className="flex items-center justify-between">
      <a className="secondary-link" href={trip.share_url} target="_blank" rel="noreferrer">Mở bản xem công khai</a>
      <button className="font-semibold text-primary" onClick={() => setConfirm(true)}>Tạo lại liên kết</button>
      {confirm && <Modal open title="Tạo lại liên kết" onClose={() => setConfirm(false)}>
        <p>Liên kết cũ sẽ mất hiệu lực ngay. Bạn cần gửi lại liên kết mới cho người xem.</p>
        <Button className="mt-5" disabled={updateShareAccess.isPending} onClick={() => {
          setCopied(false);
          setConfirm(false);
          updateShareAccess.mutate("regenerate");
        }}>Xác nhận tạo lại</Button>
      </Modal>}
    </div>}</>}
    {demo && <p className="text-xs text-muted">Chế độ thử nghiệm chỉ lưu quyền truy cập trên trình duyệt này.</p>}
  </Card>;
}
