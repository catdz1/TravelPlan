"use client";

import { useSearchParams } from "next/navigation";
import { useSaved } from "@/hooks/useAccount";
import { useState } from "react";
import { MapPin, Search } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { useTripState } from "@/hooks/useTripState";
import { usePlaces, type PlaceFilters } from "@/hooks/usePlaces";
import { PlaceCard } from "@/features/explore/PlaceCard";
import { Cart } from "@/features/explore/Cart";
import type { PlaceCategory } from "@/types/travel";

const categories: PlaceCategory[] = ["Văn hóa", "Ẩm thực", "Thiên nhiên", "Mua sắm", "Giải trí"];
type Sort = NonNullable<PlaceFilters["sort"]> | "duration";

export default function Page() {
  const { data, viewer } = useTripState();
  const params = useSearchParams();
  const [keyword, setKeyword] = useState(params.get("q") ?? "");
  const [city, setCity] = useState(params.get("city") ?? "");
  const [category, setCategory] = useState<PlaceCategory>();
  const [sort, setSort] = useState<Sort>("popular");
  const filters = city || keyword || category || sort !== "popular";
  const all = usePlaces();
  const filtered = usePlaces({ city, keyword, category, sort: sort === "duration" ? undefined : sort }, !!filters);
  const { data: results, error, isPending } = filters ? filtered : all;
  const cities = [...new Set(all.data?.map(p => p.city))];

  const [savedOnly, setSavedOnly] = useState(false);
  const saved = useSaved();
  const sorted = sort === "duration" ? results?.toSorted((a,b) => a.suggested_duration_minutes - b.suggested_duration_minutes) : results;
  const places = savedOnly ? sorted?.filter(p => saved.data?.some(s => s.id === p.id)) : sorted;
  return <div className="mx-auto max-w-[1440px] space-y-5 p-6">
    <div className="flex items-end justify-between gap-4">
      <div><h1 className="mb-1 text-[28px] font-bold">Khám phá Điểm đến</h1>
        <p className="text-muted">Tìm địa điểm nổi bật, trải nghiệm bản địa và thêm nhanh vào lịch trình chuyến đi.</p>
      </div>
      <div className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs text-muted">
        <MapPin size={16} className="text-primary" />Điểm đến hiện tại <strong className="text-text">{data?.trip.destination ?? (city || "Tất cả")}</strong>
      </div>
    </div>
    <form className="flex items-center gap-3 rounded-xl border border-border bg-card p-2 focus-within:border-primary"
      onSubmit={e => { e.preventDefault(); document.getElementById("results")?.focus(); }}>
      <Search size={19} className="ml-3 text-muted" />
      <input type="search" aria-label="Tìm địa điểm" className="flex-1 py-2 outline-none!" placeholder="Tìm địa điểm, thành phố hoặc địa chỉ..."
        value={keyword} onChange={e => setKeyword(e.target.value)} />
      <Select aria-label="Thành phố" value={city} onChange={e => setCity(e.target.value)}>
        <option value="">Mọi thành phố</option>{cities.map(name => <option key={name}>{name}</option>)}
      </Select>
      <Select aria-label="Sắp xếp" value={sort} onChange={e => setSort(e.target.value as Sort)}>
        <option value="popular">Phổ biến nhất</option><option value="rating">Đánh giá cao nhất</option>
        <option value="price">Giá vé thấp nhất</option><option value="duration">Thời gian ngắn nhất</option>
      </Select>
      <Button type="submit">Tìm kiếm</Button>
    </form>
    <div className="flex gap-3 pb-2">
      {[undefined, ...categories].map(c => <button key={c ?? "all"} onClick={() => setCategory(c)} aria-pressed={category === c}
        className="rounded-full border border-border bg-card px-4 py-2 font-medium hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-card">
        {c ?? "Tất cả"}
      </button>)}
      <button aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)} className="rounded-full border border-border bg-card px-4 py-2 font-semibold text-primary aria-pressed:bg-primary aria-pressed:text-card">Đã lưu</button>
    </div>
    <div className={!data || viewer ? "" : "grid items-start gap-6 lg:grid-cols-[2fr_1fr]"}>
      <section>
        <h2 id="results" tabIndex={-1} className="mb-4 scroll-mt-24 text-lg font-semibold outline-none!">Địa điểm nổi bật ({places?.length ?? 0})</h2>
        {error && <p role="alert">{error.message}</p>}{savedOnly && saved.error && <p role="alert">{saved.error.message}</p>}{(isPending || (savedOnly && saved.isPending)) && <p>Đang tìm địa điểm…</p>}
        <div className={data && !viewer ? "grid grid-cols-2 gap-5" : "grid grid-cols-3 gap-5"}>
          {places?.map(p => <PlaceCard key={p.id} place={p} data={data} />)}
        </div>
        {(!savedOnly || !!saved.data) && places?.length === 0 && <div className="space-y-4 py-16 text-center text-muted">
          <p>Không tìm thấy địa điểm phù hợp.</p>
          <Button onClick={() => { setCity(""); setSavedOnly(false); setCategory(undefined); setKeyword(""); setSort("popular"); }}>Xóa bộ lọc</Button>
        </div>}
      </section>
      {!viewer && data && <Cart data={data} />}
    </div>
  </div>;
}
