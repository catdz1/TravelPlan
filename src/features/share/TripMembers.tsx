import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Users, Send } from "lucide-react";
import { useWorkspace } from "@/components/layout/Workspace";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SafeImage } from "@/components/ui/SafeImage";
import { invitationSchema } from "@/lib/validation/collab";
import { api, roles } from "@/services/api";
import type { Member, TravelState } from "@/types/travel";

type Invite = z.infer<typeof invitationSchema>;
type Action = { path: string; method: "POST" | "PATCH" | "DELETE"; body?: object; leave?: boolean };

function Options() {
  return <><option value="EDITOR">Biên tập</option><option value="VIEWER">Chỉ xem</option></>;
}

export function TripMembers({ data }: { data: TravelState }) {
  const { owner, id } = useWorkspace();
  const { user } = useAuth();
  const router = useRouter();
  const client = useQueryClient();
  const [remove, setRemove] = useState<Member>();
  const path = "trips/" + id + "/";
  const invites = useQuery({
    queryKey: ["invitations", user?.id, id], enabled: owner, staleTime: 0, refetchOnWindowFocus: true, retry: false,
    queryFn: () => api<(Invite & { id: string; status: string })[]>(path + "invitations"),
  });
  const pending = invites.data?.filter(i => i.status === "PENDING");
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Invite>({
    resolver: zodResolver(invitationSchema), defaultValues: { role: "VIEWER", email: "" },
  });
  const action = useMutation({
    mutationFn: (a: Action) => api(path + a.path, a.method, a.body),
    onSuccess: async (_, a) => {
      if (a.method === "POST") reset();
      if (a.leave) {
        client.removeQueries({ queryKey: ["workspace", user?.id, id] });
        router.replace("/workspace/itinerary");
        await client.invalidateQueries({ queryKey: ["trips"] });
      } else {
        await Promise.all(["workspace", "invitations", "trips"].map(key => client.invalidateQueries({ queryKey: [key] })));
      }
    },
  });
  return <Card className="space-y-4 p-6">
    <h2 className="flex items-center gap-2 text-lg font-semibold"><Users size={20} className="text-primary"/>Thành viên tham gia</h2>
    <p>{data.members.length} thành viên đã tham gia{owner && pending && " · " + pending.length + " lời mời đang chờ"}</p>
    {owner && <form noValidate onSubmit={handleSubmit(body => action.mutate({ path: "invitations", method: "POST", body }))}>
      <div className="flex gap-2">
        <Input className="min-w-0 flex-1" aria-label="Email người nhận" placeholder="Nhập email người nhận" type="email" {...register("email")}/>
        <Select aria-label="Quyền lời mời" {...register("role")}><Options/></Select>
        <Button type="submit" disabled={action.isPending}><Send size={16}/>Gửi lời mời</Button>
      </div>
      {errors.email && <p role="alert" className="text-danger">Địa chỉ email không hợp lệ.</p>}
      {process.env.NODE_ENV !== "production" && <p className="mt-2 text-xs text-muted">Kiểm tra liên kết mời trong cửa sổ dòng lệnh của máy chủ.</p>}
    </form>}
    {(action.error || invites.error) && <p role="alert" className="text-danger">{(action.error || invites.error)?.message}</p>}
    {data.members.map(m => <div key={m.id} className="flex items-center gap-3 border-t border-border pt-4">
      <SafeImage src={m.avatar_url} alt={m.name} className="size-10 rounded-full"/>
      <div className="min-w-0 flex-1 wrap-anywhere"><strong>{m.name}{m.is_current_user && " (Bạn)"}</strong>
        {m.email && <p className="text-xs text-muted">{m.email}</p>}</div>
      {owner && m.role !== "owner" ? <>
        <Select aria-label={"Quyền của " + m.name} value={m.role.toUpperCase()} disabled={action.isPending}
          onChange={e => action.mutate({ path: "members/" + m.id, method: "PATCH", body: { role: e.target.value } })}><Options/></Select>
        <button className="text-danger" onClick={() => setRemove(m)}>Xóa</button>
      </> : <span>{m.role === "owner" ? roles.OWNER : m.role === "editor" ? roles.EDITOR : roles.VIEWER}</span>}
      {!owner && m.is_current_user && <button className="text-danger" onClick={() => setRemove(m)}>Rời chuyến đi</button>}
    </div>)}
    {owner && pending?.map(i => <div key={i.id} className="flex items-center gap-4 border-t border-border pt-4">
      <p className="flex-1 wrap-anywhere">{i.email}<span className="block text-xs text-muted">Đang chờ · {roles[i.role]}</span></p>
      <button className="text-danger" disabled={action.isPending} onClick={() => action.mutate({ path: "invitations/" + i.id, method: "DELETE" })}>Thu hồi</button>
    </div>)}
    {remove && <Modal open title={owner ? "Xóa thành viên" : "Rời chuyến đi"} onClose={() => setRemove(undefined)}>
      <p>{owner ? "Xóa " + remove.name + " khỏi chuyến đi?" : "Bạn sẽ mất quyền truy cập chuyến đi này."}</p>
      <Button className="mt-5" disabled={action.isPending} onClick={() => {
        action.mutate({ path: "members/" + remove.id, method: "DELETE", leave: !owner });
        setRemove(undefined);
      }}>Xác nhận</Button>
    </Modal>}
  </Card>;
}
