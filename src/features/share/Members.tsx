import { useState } from "react";
import { Users, Trash2, Send, UserCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { SafeImage } from "@/components/ui/SafeImage";
import { useShareMutations } from "@/hooks/useShareMutations";
import { useUiStore } from "@/store/useUiStore";
import { sharePreview } from "@/lib/selectors";
import type { TravelState, Member } from "@/types/travel";

const schema = z.object({
  email: z.string().trim().pipe(z.email("Địa chỉ email không hợp lệ.")),
  role: z.enum(["viewer", "editor"]),
});

function Roles() {
  return <><option value="editor">Có thể chỉnh sửa</option><option value="viewer">Chỉ xem</option></>;
}

export function Members({ data }: { data: TravelState }) {
  const { accepted, pending } = sharePreview(data);
  const [remove, setRemove] = useState<Member>();
  const { inviteMember, removeMember, updateInviteStatus, updateMemberRole } = useShareMutations();
  const toast = useUiStore(s => s.toast);
  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: { email: "", role: "viewer" },
  });
  return <Card className="p-6">
    <h2 className="flex items-center gap-2 text-lg font-semibold"><Users size={20} className="text-primary" />Thành viên tham gia</h2>
    <p className="mt-2 text-sm font-medium">{accepted} thành viên đã tham gia · {pending} lời mời đang chờ</p>
    <p className="mt-1 text-xs text-muted">Chỉ thành viên đã tham gia mới được tính vào chia tiền ở trang Ngân sách.</p>
    <form className="my-5" noValidate onSubmit={handleSubmit(input => inviteMember.mutate(input, {
      onSuccess: () => { reset(); toast("Đã tạo lời mời trên trình duyệt này."); },
      onError: error => setError("email", { message: error.message }),
    }))}>
      <div className="flex flex-wrap gap-2">
        <Input type="email" className="min-w-44! flex-1" aria-label="Email bạn bè" placeholder="Nhập email bạn bè để mời..." {...register("email")} />
        <Select aria-label="Quyền của người được mời" {...register("role")}><Roles /></Select>
        <Button type="submit" disabled={inviteMember.isPending}><Send size={16} />Gửi lời mời</Button>
      </div>
      {errors.email && <p role="alert" className="mt-2 text-xs text-danger">{errors.email.message}</p>}
    </form>
    <ul className="divide-y divide-border border-t border-border">
      {data.members.map(m => <li key={m.id} className="py-4 last:pb-0">
        <div className="flex items-center gap-3">
          <SafeImage src={m.avatar_url} alt={m.name} className="size-10 shrink-0 rounded-full" />
          <div className="mr-auto min-w-0 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-2"><strong>{m.name}</strong>
              {m.is_current_user && <Badge>Bạn</Badge>}
              {m.invite_status === "pending" && <Badge tone="warning">Chờ xác nhận</Badge>}
            </div>
            <p className="mt-1 text-xs text-muted">{m.email}</p>
          </div>
          {m.role === "owner" ? <Badge className="bg-surface-low text-muted">Chủ sở hữu</Badge> :
            <Select aria-label={"Quyền của " + m.name} value={m.role} onChange={e =>
              updateMemberRole.mutate({ id: m.id, role: e.target.value === "viewer" ? "viewer" : "editor" })}><Roles /></Select>}
          {m.role !== "owner" && m.invite_status === "accepted" &&
            <button aria-label={"Xóa " + m.name} className="text-muted hover:text-danger" onClick={() => { removeMember.reset(); setRemove(m); }}><Trash2 size={17} /></button>}
        </div>
        {m.invite_status === "pending" && <div className="mt-3 flex flex-wrap justify-end gap-4 text-xs font-semibold text-primary">
          <button onClick={() => toast("Đã mô phỏng gửi lại lời mời cho " + m.email)}>Gửi lại</button>
          <button className="text-danger" onClick={() => { removeMember.reset(); setRemove(m); }}>Hủy lời mời</button>
          <button className="flex items-center gap-1" onClick={() => updateInviteStatus.mutate({ id: m.id, status: "accepted" },
            { onSuccess: () => toast(m.name + " đã tham gia chuyến đi.") })}><UserCheck size={16} />Xác nhận tham gia (demo)</button>
        </div>}
      </li>)}
    </ul>
    {remove && <Modal open title={remove.invite_status === "pending" ? "Hủy lời mời" : "Xóa thành viên"} onClose={() => setRemove(undefined)}>
      <p>Bạn muốn gỡ {remove.email} khỏi danh sách chuyến đi?</p>
      {removeMember.error && <p role="alert" className="mt-3 text-danger">Hãy chuyển các khoản chi liên quan sang thành viên khác trước khi xóa.</p>}
      <div className="mt-5 flex justify-end gap-4">
        <button onClick={() => setRemove(undefined)}>Quay lại</button>
        <Button className="bg-danger!" onClick={() => removeMember.mutate(remove.id, { onSuccess: () => setRemove(undefined) })}>Xác nhận</Button>
      </div>
    </Modal>}
  </Card>;
}
