"use client";

import { Screen, Loading } from "@/components/layout/Screen";
import { useTripState } from "@/hooks/useTripState";
import { sharePreview } from "@/lib/selectors";
import { useEffect, useRef } from "react";
import { Input } from "@/components/ui/Input";

export default function Page() {
  const { data } = useTripState();
  const url = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focus() {
      url.current?.focus();
      url.current?.select();
    }
    window.addEventListener("travelplan:focus-url", focus);
    return () => window.removeEventListener("travelplan:focus-url", focus);
  }, []);
  if (!data) return <Loading />;
  const preview = sharePreview(data);
  return <Screen section="Chia sẻ" title={data.trip.title} description="Đã lưu tự động trên trình duyệt này"
    badge={data.trip.share_access === "private" ? "Riêng tư" : "Công khai"}
    stats={[["Đã tham gia", preview.accepted], ["Lời mời đang chờ", preview.pending], ["Điểm đến", preview.destinations]]}>
    <Input ref={url} readOnly aria-label="Liên kết chuyến đi" className="w-full" value={data.trip.share_url} />
  </Screen>;
}
