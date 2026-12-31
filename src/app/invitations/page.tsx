"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { refreshTrip, tripKeys } from "@/lib/trip-queries";
import { useAuth } from "@/components/providers/AuthProvider";
import { RequireUser } from "@/components/layout/RequireUser";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { api, roles } from "@/services/api";

type Invite = { id: string; trip: { title: string }; inviter: { name: string }; role: "EDITOR" | "VIEWER"; expiresAt: string };

function Inbox() {
  const { user } = useAuth();
  const token = useSearchParams().get("token");
  const client = useQueryClient();
  const router = useRouter();
  const list = useQuery({
    queryKey: tripKeys.invitations(user?.id), enabled: !!user?.emailVerifiedAt, staleTime: 0, refetchOnWindowFocus: true, retry: false,
    queryFn: () => api<Invite[]>("invitations"),
  });
  const reply = useMutation({
    mutationFn: (action: string) => api<{ tripId: string }>("invitations/" + action, "POST", action === "accept" ? { token } : {}),
    onSuccess: async ({ tripId }, action) => {
      await refreshTrip(client, user?.id, tripId, "members");
      if (!action.endsWith("/decline")) router.replace("/trips/" + tripId + "/itinerary");
    },
  });
  if (!user?.emailVerifiedAt) return <p role="alert" className="site">Vui lòng xác minh email trước khi xử lý lời mời.</p>;
  return <div className="site max-w-4xl!">
    <h1 className="text-[28px] font-bold">Lời mời tham gia chuyến đi</h1>
    {token !== null && <Card className="space-y-4 p-6">
      <p>Xác nhận tham gia bằng liên kết gửi đến {user.email}?</p>
      <Button disabled={reply.isPending} onClick={() => reply.mutate("accept")}>Chấp nhận từ liên kết</Button>
    </Card>}
    {(reply.error || list.error) && <p role="alert" className="text-danger">{(reply.error || list.error)?.message}</p>}
    {list.isPending && <p>Đang tải lời mời…</p>}
    {list.data?.length === 0 && <p>Không có lời mời đang chờ.</p>}
    {list.data?.map(i => <Card key={i.id} className="flex items-center gap-5 p-6">
      <div className="flex-1"><h2 className="text-lg font-semibold">{i.trip.title}</h2>
        <p className="mt-2 text-muted">{i.inviter.name} mời bạn · {roles[i.role]} · Hạn {new Date(i.expiresAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}</p></div>
      <Button disabled={reply.isPending} onClick={() => reply.mutate(i.id + "/accept")}>Chấp nhận</Button>
      <button disabled={reply.isPending} onClick={() => reply.mutate(i.id + "/decline")}>Từ chối</button>
    </Card>)}
  </div>;
}

export default function Page() {
  return <Suspense><RequireUser><Inbox /></RequireUser></Suspense>;
}
