"use client";

import { feedback } from "@/lib/feedback";
import { regions } from "@/lib/place-info";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Heart, LayoutGrid, MapPin, RotateCcw, Search, SearchX, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { useSaved } from "@/hooks/useAccount";
import { useTripState } from "@/hooks/useTripState";
import { usePlaces, usePlacesMeta, type PlaceFilters } from "@/hooks/usePlaces";
import { FeaturedPlaces, PlaceCard } from "@/features/explore/PlaceCard";
import { Cart } from "@/features/explore/Cart";
import type { Place, PlaceCategory } from "@/types/travel";

type Sort = NonNullable<PlaceFilters["sort"]>;
const prices = ["Mọi mức giá", "Miễn phí", "Dưới 100.000 đ", "100.000 – 500.000 đ", "Trên 500.000 đ", "Chưa cập nhật giá"];

export default function Page() {
  const { data, viewer } = useTripState();
  const params = useSearchParams();
  const [keyword, setKeyword] = useState(params.get("q") ?? "");
  const [city, setCity] = useState(params.get("city") ?? "");
  const [category, setCategory] = useState<PlaceCategory>();
  const [price, setPrice] = useState(0);
  const [sort, setSort] = useState<Sort>("popular");
  const [anchor, setAnchor] = useState<Pick<Place, "name" | "lat" | "lng">>();
  const [savedOnly, setSavedOnly] = useState(false);
  const saved = useSaved();
  const query = keyword.trim();
  const filters = city || query || category || sort !== "popular";
  const active = filters || savedOnly || price !== 0;
  const meta = usePlacesMeta();
  const { cities = [], categories = [] } = meta.data ?? {};
  const { data: places, total, refetch, error, isPending, hasNextPage, isFetchingNextPage, fetchNextPage } = usePlaces({
    lat: sort === "distance" ? anchor?.lat : undefined, lng: sort === "distance" ? anchor?.lng : undefined,
    city, keyword: query, category, sort, price, savedIds: savedOnly ? saved.data?.map(p => p.id) : undefined,
  }, !savedOnly || !!saved.data);
  const failure = (!places && error) || (savedOnly && saved.error);
  const loading = isPending || (savedOnly && saved.isPending);
  const cart = data && !viewer;

  function reset() {
    setAnchor(undefined);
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
    <form role="search" className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-3 sm:grid-cols-4 lg:grid-cols-[minmax(0,1fr)_180px_224px_224px_auto] lg:gap-3"
      onSubmit={e => { e.preventDefault(); document.getElementById("results")?.focus(); }}>
      <label className="col-span-full flex h-11 min-w-0 items-center gap-2.5 rounded-lg border border-border px-3 focus-within:border-primary lg:col-span-1">
        <Search size={18} className="shrink-0 text-muted"/>
        <input type="search" aria-label="Tìm địa điểm" maxLength={150} className="min-w-0 flex-1" placeholder="Tìm địa điểm, thành phố hoặc địa chỉ…"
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
          <option value="">Mọi khu vực</option>{regions(cities).map(name => <option key={name}>{name}</option>)}
        </Select>
      </label>
      <label className="relative grid min-w-0">
        <Wallet size={16} className="pointer-events-none absolute top-3.5 left-3 z-10 hidden text-primary lg:block"/>
        <Select aria-label="Mức giá" className="h-11 truncate text-xs lg:pl-9 lg:text-sm" value={price} onChange={e => setPrice(Number(e.target.value))}>
          {prices.map((label, index) => <option key={label} value={index}>{label}</option>)}
        </Select>
      </label>
      <Button type="submit" className="h-11 px-6">Tìm kiếm</Button>
    </form>
    {meta.error && <p role="alert">{feedback(meta.error).message} <button onClick={() => void meta.refetch()}>Thử lại</button></p>}
    {!active && (loading ? <div aria-hidden="true" className="h-[204px] rounded-2xl bg-surface-low md:h-[200px] lg:h-[clamp(200px,calc(22vh+40px),250px)]" />
      : places && <FeaturedPlaces places={places}/>)}
    <div className={cart ? "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]" : ""}>
      <section aria-labelledby="results" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 aria-live="polite" aria-atomic="true" id="results" tabIndex={-1} className="scroll-mt-20 text-lg font-bold tracking-tight">
            {active ? "Kết quả" : "Tất cả địa điểm"}
            {!loading && !failure && <span className="ml-2 text-sm font-medium text-muted">({total ?? places?.length ?? 0})</span>}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {active && <button type="button" onClick={reset} className="flex items-center gap-1.5 py-2 text-sm font-semibold text-primary hover:underline">
              <RotateCcw size={15}/>Xóa bộ lọc
            </button>}
            <Select aria-label="Sắp xếp" value={sort} className="text-[13px] font-medium" onChange={e => setSort(e.target.value as Sort)}>
              {anchor && <option value="distance">Gần mốc nhất</option>}
              <option value="popular">Phổ biến nhất</option><option value="rating">Đánh giá cao nhất</option>
              <option value="price">Giá thấp nhất</option><option value="duration">Thời gian ngắn nhất</option>
            </Select>
          </div>
        </div>
        {sort === "distance" && anchor && <p className="text-sm text-muted wrap-anywhere">Khoảng cách ước lượng đường chim bay từ <strong>{anchor.name}</strong></p>}
        {failure ? <p role="alert" className="text-danger">{feedback(failure).message} <button className="font-semibold text-primary" onClick={() => void (savedOnly && saved.error ? saved.refetch() : refetch())}>Thử lại</button></p> : loading ?
          <p role="status">Đang tìm địa điểm…</p> : !places?.length ?
          <div role="status" className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card px-4 py-10 text-center text-muted">
            <SearchX size={20} className="text-primary"/>{active ? "Không tìm thấy địa điểm phù hợp." : "Chưa có địa điểm nào."}
          </div> :
          <div className={`grid gap-4 sm:grid-cols-2 ${cart ? "xl:grid-cols-3" : "lg:grid-cols-3 xl:grid-cols-4"}`}>
            {places.map(place => <PlaceCard key={place.id} place={place} data={data}
              anchor={sort === "distance" ? anchor : undefined} onAnchor={() => {
                setAnchor({ name: place.name, lat: place.lat, lng: place.lng });
                setSort("distance");
                document.getElementById("results")?.focus();
              }}/>)}
          </div>}
        {places && error && <p role="alert">{feedback(error).message} {!hasNextPage && <button className="underline" onClick={() => void refetch()}>Thử lại</button>}</p>}
        {hasNextPage && <Button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? "Đang tải…" : error ? "Thử lại" : "Xem thêm địa điểm"}
        </Button>}
      </section>
      {cart && <Cart data={data} catalog={places}/>}
    </div>
  </div>;
}
