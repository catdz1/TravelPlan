import { placePhotos } from "@/lib/place-photos";
import { Landmark, Utensils, Mountain, ShoppingBag, FerrisWheel } from "lucide-react";
import { SafeImage } from "@/components/ui/SafeImage";
import type { Place } from "@/types/travel";

// Chỉ yêu cầu những tệp đã có trong public để tránh lỗi 404.
const files = new Set(["hoi-an-1", "hoi-an-2", "hoi-an-3", "hoi-an-4", "rung-dua-1", "cho-dem-hoi-an-1",
  "my-khe-1", "my-khe-2", "cau-rong-1", "ba-na-1", "ba-na-2",
  "be-man-1", "mi-quang-1", "ngu-hanh-son-1", "cho-han-1"]
  .map(name => "/images/places/" + name + ".jpg"));
for (const photo of placePhotos.values()) files.add(photo.path);

export function localPhoto(place: Place) {
  return place.images.find(src => files.has(src));
}

export function photos(place: Place) {
  return place.images.filter(src => files.has(src) || src.startsWith("https://"));
}

const icons = {
  "Văn hóa": Landmark, "Ẩm thực": Utensils, "Thiên nhiên": Mountain, "Mua sắm": ShoppingBag, "Giải trí": FerrisWheel,
};

const backgrounds = {
  "Văn hóa": "from-amber-soft/70 to-primary-soft text-amber!",
  "Ẩm thực": "from-danger-soft/70 to-amber-soft/60 text-debt!",
  "Thiên nhiên": "from-blue-soft/60 to-mint-soft/50 text-mint!",
  "Mua sắm": "from-amber-soft/70 to-card text-amber!",
  "Giải trí": "from-blue-soft/80 to-primary-soft text-primary!",
};

export function PlaceImage({ place, index = 0, className, load }: {
  place: Place; index?: number; className: string; load?: "near" | "primary";
}) {
  const Icon = icons[place.category];
  return <SafeImage src={photos(place)[index]} alt={place.name} load={load}
    className={`${className} bg-linear-to-br ${backgrounds[place.category]}`}
    fallback={<span className="grid size-10 place-items-center rounded-full bg-card/80 ring-8 ring-card/25"><Icon size={20} /></span>} />;
}
