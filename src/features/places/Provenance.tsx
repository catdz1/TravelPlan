import { placePhotos } from "@/lib/place-photos";
import type { Place } from "@/types/travel";
import { Badge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/format";
import { sourceLink, statusLabel } from "@/lib/place-info";

export function Provenance({ place }: { place: Place }) {
  const photo = placePhotos.get(place.slug ?? "");
  const link = sourceLink(place.sourceUrl);
  const label = place.sourceName || "Nguồn dữ liệu";
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted wrap-anywhere">
    <Badge tone={place.dataStatus === "VERIFIED" ? "success" : "info"}>{statusLabel(place.dataStatus)}</Badge>
    {link ? <a className="font-semibold text-primary underline underline-offset-2" href={link}
      target="_blank" rel="noopener noreferrer">{label}</a> : place.sourceName}
    {place.sourceUpdatedAt && <span>Cập nhật {formatDate(place.sourceUpdatedAt.slice(0, 10))}</span>}
    {place.imageAttribution && <span className="basis-full">Ảnh · {photo && place.images.includes(photo.path) ? <>
      <a className="underline" href={photo.source} target="_blank" rel="noopener noreferrer">{place.imageAttribution}</a>
      {photo.licenseUrl && <> · <a className="underline" href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">Giấy phép</a></>}
    </> : place.imageAttribution}</span>}
  </div>;
}
