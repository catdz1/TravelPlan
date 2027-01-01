import { feedback } from "@/lib/feedback";
import { MAX_TRIP_MEMBERS, memberLimitMessage } from "@/lib/validation/limits";
import { refreshTrip, tripKeys } from "@/lib/trip-queries";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Users, Send, Copy, Crown, Pencil, Eye } from "lucide-react";
import { useWorkspace } from "@/components/layout/Workspace";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Modal, useModalSubmission } from "@/components/ui/Modal";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { invitationSchema } from "@/lib/validation/collab";
import { api, roles } from "@/services/api";
import { acceptedMembers } from "@/lib/selectors";
import { useUiStore } from "@/store/useUiStore";
import { copyLink } from "../copyLink";
import type { Member, TravelState } from "@/types/travel";

type Invite = z.infer<typeof invitationSchema>;
type Action = { path: string; method: "POST" | "PATCH" | "DELETE"; body?: object; leave?: boolean };

function Options() {
  return <><option value="EDITOR">Biên tập</option><option value="VIEWER">Chỉ xem</option></>;
}

const permissions = [
  [Crown, roles.OWNER, "Quản lý chuyến đi, thành viên và liên kết công khai."],
  [Pencil, roles.EDITOR, "Sửa lịch trình, ghi chú, đồ cần mang và khoản chi."],
  [Eye, roles.VIEWER, "Xem và xuất lịch trình, xem ngân sách và tải báo cáo."],
] as const;

function InvitationLink() {
  const [manualUrl, setManualUrl] = useState("");
  const toast = useUiStore(s => s.toast);
  async function copy() {
    const url = new URL("/invitations", window.location.origin).href;
    if (await copyLink(url)) {
      setManualUrl("");
      toast("Đã sao chép liên kết đến hộp thư lời mời.");
    } else {
      setManualUrl(url);
    }
  }
  return <div className="mt-3 space-y-1.5 text-xs">
    <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
      <Copy size={16}/>Sao chép liên kết mời
    </button>
    <p className="leading-5 text-muted">Liên kết mở hộp thư lời mời. Người nhận cần đăng nhập bằng email đã được mời và xác minh email đó.</p>
    {manualUrl && <label className="block space-y-2">
      <span role="status">Hãy sao chép thủ công liên kết bên dưới.</span>
      <Input className="w-full" aria-label="Liên kết đến hộp thư lời mời" readOnly value={manualUrl} onFocus={e => e.target.select()}/>
    </label>}
  </div>;
}

export function TripMembers({ data }: { data: TravelState }) {
  const { owner, id } = useWorkspace();
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const [remove, setRemove] = useState<Member>();
  const path = "trips/" + id + "/";
  const invites = useQuery({
    queryKey: [...tripKeys.invitations(user?.id), id], enabled: owner, staleTime: 0, refetchOnWindowFocus: true, retry: false,
    queryFn: () => api<(Invite & { id: string; status: string })[]>(path + "invitations"),
  });
  const pending = invites.data?.filter(i => i.status === "PENDING");
  const members = acceptedMembers(data.members);
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Invite>({
    resolver: zodResolver(invitationSchema), defaultValues: { role: "VIEWER", email: "" },
  });
  const removal = useModalSubmission();
  const action = useMutation({
    mutationKey: [...tripKeys.writes(user?.id, id), "members"], gcTime: 0,
    mutationFn: (a: Action) => api(path + a.path, a.method, a.body),
    onSuccess: async (_, a) => {
      if (a.method === "POST") reset();
      if (a.leave) {
        client.removeQueries({ queryKey: tripKeys.trip(user?.id, data.trip.id) });
        router.replace("/workspace/itinerary");
        await client.invalidateQueries({ queryKey: tripKeys.trips(user?.id) });
      } else {
        await refreshTrip(client, user?.id, data.trip.id, "members");
      }
    },
  });
  return <Card className="space-y-3.5 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold"><Users size={20} className="text-primary"/>Thành viên tham gia</h2>
      <p className="text-xs text-muted">{members.length} thành viên đã tham gia{owner && pending && " · " + pending.length + " lời mời đang chờ"}</p>
    </div>
    <dl className="grid gap-3 rounded-xl bg-canvas p-3 sm:grid-cols-3">
      {permissions.map(([Icon, role, description]) => <div key={role}>
        <dt className="flex items-center gap-1.5 text-[13px] font-bold text-primary"><Icon size={16}/>{role}</dt>
        <dd className="mt-1 text-xs leading-5 text-ink">{description}</dd>
      </div>)}
    </dl>
    {owner && <form noValidate onSubmit={handleSubmit(body => action.mutate({ path: "invitations", method: "POST", body }))}>
      {members.length >= MAX_TRIP_MEMBERS && <p role="alert">{memberLimitMessage}</p>}
      <div className="flex flex-wrap gap-2">
        <Input readOnly={action.isPending} className="w-full sm:flex-1" aria-label="Email người nhận" aria-invalid={!!errors.email} aria-describedby={errors.email ? "invite-error" : undefined} placeholder="Nhập email người nhận" type="email" {...register("email")}/>
        <Select disabled={action.isPending} aria-label="Quyền lời mời" {...register("role")}><Options/></Select>
        <Button type="submit" className="max-sm:flex-1" disabled={action.isPending || members.length >= MAX_TRIP_MEMBERS}><Send size={16}/>Gửi lời mời</Button>
      </div>
      {errors.email && <p id="invite-error" role="alert" className="text-danger">Địa chỉ email không hợp lệ.</p>}
      <InvitationLink/>
    </form>}
    {action.isPending && <p role="status">{action.isPaused ? "Đang chờ kết nối…" : "Đang lưu…"}</p>}
    {action.isSuccess && <p role="status" className="text-mint">{action.variables.method === "POST" ? "Đã gửi lời mời." : "Đã cập nhật thành viên."}</p>}
    {action.isError && <p role="alert" className="text-danger">{feedback(action.error).message}{" "}
      {action.variables.method !== "DELETE" && <button className="underline" onClick={() => action.mutate(action.variables)}>Thử lại</button>}
    </p>}
    {invites.error && <p role="alert" className="text-danger">{feedback(invites.error).message}{" "}
      <button className="underline" onClick={() => void invites.refetch()}>Thử lại</button>
    </p>}
    {members.map(m => <div key={m.id} className="flex flex-wrap items-center gap-2.5 border-t border-border pt-3">
      <UserAvatar src={m.avatar_url} name={m.name} className="size-9"/>
      <div className="min-w-0 basis-[calc(100%-48px)] wrap-anywhere sm:flex-1"><strong>{m.name}{m.is_current_user && " (Bạn)"}</strong>
        {m.email && <p className="text-xs text-muted">{m.email}</p>}</div>
      <div className="flex flex-wrap items-center gap-3 max-sm:ml-[46px]">
        {owner && m.role !== "owner" ? <>
          <Select aria-label={"Quyền của " + m.name} value={m.role.toUpperCase()} disabled={action.isPending}
            onChange={e => action.mutate({ path: "members/" + m.id, method: "PATCH", body: { role: e.target.value } })}><Options/></Select>
          <button className="text-danger" onClick={() => setRemove(m)}>Xóa</button>
        </> : <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">{m.role === "owner" ? roles.OWNER : m.role === "editor" ? roles.EDITOR : roles.VIEWER}</span>}
        {!owner && m.is_current_user && <button className="text-danger" onClick={() => setRemove(m)}>Rời chuyến đi</button>}
      </div>
    </div>)}
    {owner && pending?.map(i => <div key={i.id} className="flex items-center gap-4 border-t border-border pt-4">
      <p className="flex-1 wrap-anywhere">{i.email}<span className="block text-xs text-muted">Đang chờ · {roles[i.role]}</span></p>
      <button className="text-danger" disabled={action.isPending} onClick={() => action.mutate({ path: "invitations/" + i.id, method: "DELETE" })}>Thu hồi</button>
    </div>)}
    {remove && <Modal open busy={removal.busy} title={owner ? "Xóa thành viên" : "Rời chuyến đi"} onClose={() => setRemove(undefined)}>
      <p>{owner ? "Xóa " + remove.name + " khỏi chuyến đi?" : "Bạn sẽ mất quyền truy cập chuyến đi này."}</p>
      <Button className="mt-5" disabled={removal.busy || action.isPending} onClick={() => {
        action.mutate({ path: "members/" + remove.id, method: "DELETE", leave: !owner },
          removal.start(() => setRemove(undefined)));
      }}>Xác nhận</Button>
    </Modal>}
  </Card>;
}
