import { feedback } from "@/lib/feedback";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Globe, Link2, LockKeyhole } from "lucide-react";
import { Modal, useModalSubmission } from "@/components/ui/Modal";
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
  const { owner } = useTripState();
  const regenerate = useModalSubmission();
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
  return <Card className="space-y-4 p-4 sm:p-5">
    <h2 className="flex items-center gap-2 text-base font-semibold"><Link2 className="text-primary" size={20} />Liên kết chia sẻ chuyến đi</h2>
    {updateShareAccess.isPending && <p role="status">{updateShareAccess.isPaused ? "Đang chờ kết nối…" : "Đang lưu…"}</p>}
    {updateShareAccess.isSuccess && <p role="status" className="text-mint">Đã lưu quyền chia sẻ.</p>}
    {updateShareAccess.isError && <p role="alert" className="text-danger">{feedback(updateShareAccess.error).message}{" "}
      <button className="underline" onClick={() => updateShareAccess.variables === "regenerate"
        ? setConfirm(true) : updateShareAccess.mutate(updateShareAccess.variables)}>Thử lại</button>
    </p>}
    {!owner ? <p>Trạng thái chia sẻ · {trip.share_access === "public" ? "Công khai" : "Riêng tư"}</p> :
    <div className="grid gap-3 sm:grid-cols-2">
      {modes.map(([mode, Icon, title, hint]) => <label key={mode}
        className="flex cursor-pointer items-start gap-2 rounded-xl border border-border p-3 has-checked:border-primary has-checked:bg-primary-soft">
        <Icon size={19} className="shrink-0 text-primary" />
        <span><strong>{title}</strong><span className="mt-1 block text-xs leading-5 text-muted">{hint}</span></span>
        <input disabled={updateShareAccess.isPending} type="radio" name="access" aria-label={title} className="ml-auto size-4 shrink-0 accent-primary"
          checked={trip.share_access === mode} onChange={() => { setCopied(false); updateShareAccess.mutate(mode); }} />
      </label>)}
    </div>}
    {owner && trip.share_access === "public" && trip.share_url && <>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input ref={url} readOnly aria-label="Liên kết chuyến đi" className="sm:flex-1 bg-surface-low! text-muted" value={trip.share_url} />
        <Button onClick={copy}>{copied ? <><Check size={16} />Đã sao chép</> : <><Copy size={16} />Sao chép liên kết</>}</Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <a className="secondary-link" href={trip.share_url} target="_blank" rel="noreferrer">Mở bản xem công khai</a>
        <button className="font-semibold text-primary" onClick={() => setConfirm(true)}>Tạo lại liên kết</button>
        {confirm && <Modal open busy={regenerate.busy} title="Tạo lại liên kết" onClose={() => setConfirm(false)}>
          <p>Liên kết cũ sẽ mất hiệu lực ngay. Bạn cần gửi lại liên kết mới cho người xem.</p>
          <Button className="mt-5" disabled={regenerate.busy || updateShareAccess.isPending} onClick={() => {
            setCopied(false);
            updateShareAccess.mutate("regenerate", regenerate.start(() => setConfirm(false)));
          }}>Xác nhận tạo lại</Button>
        </Modal>}
      </div>
    </>}
  </Card>;
}
