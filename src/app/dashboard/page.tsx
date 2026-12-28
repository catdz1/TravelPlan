"use client";

import Link from "next/link";
import { useAuth } from "@/components/providers/AuthProvider";
import { RequireUser, Failure } from "@/components/layout/RequireUser";
import { Screen, Loading } from "@/components/layout/Screen";
import { Badge } from "@/components/ui/Badge";
import { SafeImage } from "@/components/ui/SafeImage";
import { useTrips } from "@/hooks/useAccount";
import { roles } from "@/services/api";
import { slug } from "@/lib/validation/trip";
import { formatDate } from "@/lib/format";

const groups = { upcoming: "Sắp tới", ongoing: "Đang diễn ra", completed: "Đã kết thúc" };

function Dashboard() {
  const { user } = useAuth();
  const { data, error } = useTrips();
  if (error) return <Failure message={error.message}/>;
  if (!data) return <Loading />;
  const { trips, pendingInvitationsCount } = data;
  return <div className="site">
    {pendingInvitationsCount > 0 && <p className="rounded-xl bg-amber-soft p-4 text-amber">Bạn có {pendingInvitationsCount} lời mời đang chờ. <Link className="font-semibold underline" href="/invitations">Xem lời mời</Link></p>}
    {!user?.emailVerifiedAt && <p className="rounded-xl bg-primary-soft p-4 text-primary">Xác minh email để sử dụng chuyến đi. Bạn có thể gửi lại liên kết từ menu tài khoản.</p>}
    {!trips.length ? <Screen title={"Xin chào, " + user?.name + "!"} section="Chuyến đi của tôi"
      description="Bạn chưa có chuyến đi nào. Bắt đầu từ lịch trống hoặc chọn hành trình mẫu rồi điều chỉnh theo ý mình."
      stats={[["Chuyến đi", 0], ["Lời mời đang chờ", pendingInvitationsCount]]}>
      <div className="flex flex-wrap items-center gap-4">
        <Link className="primary-link" href="/trips/new">Tạo chuyến đi đầu tiên</Link>
        <Link className="secondary-link" href={"/trips/new?template=" + slug}>Dùng mẫu Đà Nẵng – Hội An</Link>
        <Link href="/explore" className="font-semibold text-primary">Khám phá địa điểm</Link>
      </div>
    </Screen> : <>
      <h1 className="text-[28px] font-bold">Chuyến đi của tôi</h1>
      {Object.entries(groups).map(([key, label]) => {
        const list = trips.filter(t => t.status === key);
        return list.length ? <section key={key}><h2 className="mb-4 text-lg font-semibold">{label} ({list.length})</h2>
          <div className="grid grid-cols-3 gap-5">{list.map(t => <Link href={"/trips/" + t.id + "/overview"} key={t.id}
            className="overflow-hidden rounded-2xl border border-border bg-card hover:border-primary">
            <SafeImage className="h-48" src={t.cover_image_url} alt={t.destination}/>
            <div className="space-y-3 p-5"><Badge>{roles[t.role]}</Badge><h3 className="text-lg font-bold wrap-anywhere">{t.title}</h3>
              <p>{formatDate(t.start_date)} – {formatDate(t.end_date)}</p>
              <p className="text-muted">{t.dayCount} ngày · {t.destinationCount} điểm đến · {t.memberCount} thành viên</p>
            </div>
          </Link>)}</div>
        </section> : null;
      })}
    </>}
  </div>;
}

export default function Page() { return <RequireUser><Dashboard /></RequireUser>; }
