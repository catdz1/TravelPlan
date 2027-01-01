import type { Place } from "@/types/travel";
import { Badge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/format";
import { sourceLink, statusLabel } from "@/lib/place-info";

export function Provenance({ place }: { place: Place }) {
  const link = sourceLink(place.sourceUrl);
  const label = place.sourceName || "Nguồn dữ liệu";
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted wrap-anywhere">
    <Badge tone={place.dataStatus === "VERIFIED" ? "success" : "info"}>{statusLabel(place.dataStatus)}</Badge>
    {link ? <a className="font-semibold text-primary underline underline-offset-2" href={link}
      target="_blank" rel="noopener noreferrer">{label}</a> : place.sourceName}
    {place.sourceUpdatedAt && <span>Cập nhật {formatDate(place.sourceUpdatedAt.slice(0, 10))}</span>}
    {place.imageAttribution && <span>Ảnh · {place.imageAttribution}</span>}
  </div>;
}
