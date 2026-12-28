"use client";

import Link from "next/link";
import { RequireUser, Failure } from "@/components/layout/RequireUser";
import { Loading } from "@/components/layout/Screen";
import { useSaved } from "@/hooks/useAccount";
import { PlaceImage } from "@/features/places/PlaceImage";
import { Favorite } from "@/features/explore/Actions";

function Saved() {
  const { data, error } = useSaved();
  if (error) return <Failure message={error.message}/>;
  if (!data) return <Loading/>;
  return <div className="site"><h1 className="text-[28px] font-bold">Địa điểm đã lưu</h1>
    {!data.length && <Link href="/explore" className="primary-link">Khám phá địa điểm</Link>}
    <div className="grid grid-cols-3 gap-5">{data.map(p => <section key={p.id} className="overflow-hidden rounded-2xl border border-border bg-card">
      <Link href={"/places/" + (p.slug ?? p.id)}><PlaceImage place={p} className="h-48"/>
        <h2 className="px-5 pt-4 text-lg font-semibold">{p.name}</h2></Link>
      <div className="flex justify-between p-5"><span>{p.city}</span><Favorite id={p.id}/></div>
    </section>)}</div>
  </div>;
}

export default function Page() { return <RequireUser><Saved/></RequireUser>; }
