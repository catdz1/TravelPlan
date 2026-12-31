"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Heart, LayoutGrid, MapPin, RotateCcw, Search, SearchX, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { useSaved } from "@/hooks/useAccount";
import { useTripState } from "@/hooks/useTripState";
import { usePlaces, type PlaceFilters } from "@/hooks/usePlaces";
import { FeaturedPlaces, PlaceCard } from "@/features/explore/PlaceCard";
import { Cart } from "@/features/explore/Cart";
import type { PlaceCategory } from "@/types/travel";

const categories: PlaceCategory[] = ["Văn hóa", "Ẩm thực", "Thiên nhiên", "Mua sắm", "Giải trí"];
type Sort = NonNullable<PlaceFilters["sort"]> | "duration";
const prices = [
  { label: "Mọi mức giá", matches: () => true },
  { label: "Miễn phí", matches: (price: number) => price === 0 },
  { label: "Dưới 100.000 đ", matches: (price: number) => price >= 0 && price < 100_000 },
  { label: "100.000 – 500.000 đ", matches: (price: number) => price >= 100_000 && price <= 500_000 },
  { label: "Trên 500.000 đ", matches: (price: number) => price > 500_000 },
];

export default function Page() {
  const { data, viewer } = useTripState();
  const params = useSearchParams();
  const [keyword, setKeyword] = useState(params.get("q") ?? "");
  const [city, setCity] = useState(params.get("city") ?? "");
  const [category, setCategory] = useState<PlaceCategory>();
  const [price, setPrice] = useState(0);
  const [sort, setSort] = useState<Sort>("popular");
  const [savedOnly, setSavedOnly] = useState(false);
  const saved = useSaved();
  const query = keyword.trim();
  const filters = city || query || category || sort !== "popular";
  const active = filters || savedOnly || price !== 0;
  const all = usePlaces();
  const filtered = usePlaces({ city, keyword: query, category, sort: sort === "duration" || sort === "popular" ? undefined : sort }, !!filters);
  const { data: results, error, isPending } = filters ? filtered : all;
  const cities = [...new Set(all.data?.map(p => p.city))];
  const selected = results?.filter(p => prices[price].matches(p.ticket_price) &&
    (!savedOnly || saved.data?.some(s => s.id === p.id)));
  const places = sort === "duration" ? selected?.toSorted((a, b) => a.suggested_duration_minutes - b.suggested_duration_minutes) : selected;
  const failure = error || (savedOnly && saved.error);
  const loading = isPending || (savedOnly && saved.isPending);
  const cart = data && !viewer;

  function reset() {
    setCity("");
    setSavedOnly(false);
    setCategory(undefined);
    setKeyword("");
    setPrice(0);
    setSort("popular");
  }

  return <div className="workspace-shell space-y-5 py-5 text-navy">
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
        <h1 className="text-xl font-bold tracking-tight sm:text-[26px]">Khám phá điểm đến</h1>
        {data && <span className="flex min-w-0 items-center gap-1 text-sm font-medium text-primary">
          <MapPin size={16} className="shrink-0"/><span className="truncate">{data.trip.destination}</span>
        </span>}
      </div>
      <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}
        className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 font-semibold text-primary hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-card sm:px-4">
        <Heart size={17} fill={savedOnly ? "currentColor" : "none"}/>Đã lưu
        {!!saved.data?.length && <span className="text-xs">({saved.data.length})</span>}
      </button>
    </div>
    <form role="search" className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-3 sm:grid-cols-4 lg:grid-cols-[minmax(0,1fr)_180px_170px_224px_auto] lg:gap-3"
      onSubmit={e => { e.preventDefault(); document.getElementById("results")?.focus(); }}>
      <label className="col-span-full flex h-11 min-w-0 items-center gap-2.5 rounded-lg border border-border px-3 focus-within:border-primary lg:col-span-1">
        <Search size={18} className="shrink-0 text-muted"/>
        <input type="search" aria-label="Tìm địa điểm" maxLength={150} className="min-w-0 flex-1 outline-none!" placeholder="Tìm địa điểm, thành phố hoặc địa chỉ…"
          value={keyword} onChange={e => setKeyword(e.target.value)}/>
      </label>
      <label className="relative grid min-w-0">
        <LayoutGrid size={16} className="pointer-events-none absolute top-3.5 left-3 z-10 hidden text-primary lg:block"/>
        <Select aria-label="Danh mục" className="h-11 truncate lg:pl-9" value={category ?? ""}
          onChange={e => setCategory((e.target.value || undefined) as PlaceCategory | undefined)}>
          <option value="">Mọi danh mục</option>{categories.map(name => <option key={name}>{name}</option>)}
        </Select>
      </label>
      <label className="relative grid min-w-0">
        <MapPin size={16} className="pointer-events-none absolute top-3.5 left-3 z-10 hidden text-primary lg:block"/>
        <Select aria-label="Thành phố" className="h-11 truncate lg:pl-9" value={city} onChange={e => setCity(e.target.value)}>
          <option value="">Mọi thành phố</option>{cities.map(name => <option key={name}>{name}</option>)}
        </Select>
      </label>
      <label className="relative grid min-w-0">
        <Wallet size={16} className="pointer-events-none absolute top-3.5 left-3 z-10 hidden text-primary lg:block"/>
        <Select aria-label="Mức giá" className="h-11 truncate text-xs lg:pl-9 lg:text-sm" value={price} onChange={e => setPrice(Number(e.target.value))}>
          {prices.map(({ label }, index) => <option key={label} value={index}>{label}</option>)}
        </Select>
      </label>
      <Button type="submit" className="h-11 px-6">Tìm kiếm</Button>
    </form>
    {!active && all.data && <FeaturedPlaces places={all.data}/>}
    <div className={cart ? "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]" : ""}>
      <section aria-labelledby="results" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="results" tabIndex={-1} className="scroll-mt-20 text-lg font-bold tracking-tight outline-none!">
            {active ? "Kết quả" : "Tất cả địa điểm"}
            {!loading && !failure && <span className="ml-2 text-sm font-medium text-muted">({places?.length ?? 0})</span>}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {active && <button type="button" onClick={reset} className="flex items-center gap-1.5 py-2 text-sm font-semibold text-primary hover:underline">
              <RotateCcw size={15}/>Xóa bộ lọc
            </button>}
            <Select aria-label="Sắp xếp" value={sort} className="text-[13px] font-medium" onChange={e => setSort(e.target.value as Sort)}>
              <option value="popular">Phổ biến nhất</option><option value="rating">Đánh giá cao nhất</option>
              <option value="price">Giá thấp nhất</option><option value="duration">Thời gian ngắn nhất</option>
            </Select>
          </div>
        </div>
        {failure ? <p role="alert" className="text-danger">{failure.message}</p> : loading ?
          <p role="status">Đang tìm địa điểm…</p> : !places?.length ?
          <div role="status" className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card px-4 py-10 text-center text-muted">
            <SearchX size={20} className="text-primary"/>Không tìm thấy địa điểm phù hợp.
          </div> :
          <div className={`grid gap-4 sm:grid-cols-2 ${cart ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"}`}>
            {places.map(place => <PlaceCard key={place.id} place={place} data={data}/>)}
          </div>}
      </section>
      {cart && <Cart data={data} catalog={all.data}/>}
    </div>
  </div>;
}
