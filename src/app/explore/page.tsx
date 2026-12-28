"use client";

import { Screen, Loading, NavLink } from "@/components/layout/Screen";
import { usePlaces } from "@/hooks/usePlaces";
import { useUiStore } from "@/store/useUiStore";

export default function Page() {
  const keyword = useUiStore(s => s.globalSearchQuery);
  const { data } = usePlaces({ keyword });
  if (!data) return <Loading />;
  return <Screen section="Khám phá" title="Khám phá điểm đến" description="Chọn một địa điểm để xem giá vé và thời gian tham quan."
    stats={[["Địa điểm", data.length], ["Thành phố", new Set(data.map(p => p.city)).size], ["Danh mục", new Set(data.map(p => p.category)).size]]}>
    <div className="grid grid-cols-2 gap-4">
      {data.map(p => <NavLink key={p.id} href={"/places/" + p.id}>{p.name}</NavLink>)}
      {!data.length && "Không tìm thấy địa điểm phù hợp."}
    </div>
  </Screen>;
}
