"use client";

import { useEffect, useRef, useState } from "react";
import { Map, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapPin } from "lucide-react";

// Turbopack gắn mã băm vào tên tệp, nên MapLibre không thể tự suy ra URL.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

export default function PlaceMap({ lat, lng, color }: { lat: number; lng: number; color: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (offline || !ref.current) return;
    let map: Map | undefined;
    let active = true;
    const fail = () => { if (active) setOffline(true); };
    const timer = window.setTimeout(fail, 12000);
    try {
      if (!navigator.onLine) throw new Error("Ngoại tuyến");
      map = new Map({
        container: ref.current, center: [lng, lat], zoom: 14, scrollZoom: false,
        locale: {
          "Map.Title": "Bản đồ địa điểm", "NavigationControl.ZoomIn": "Phóng to",
          "NavigationControl.ZoomOut": "Thu nhỏ", "AttributionControl.ToggleAttribution": "Nguồn bản đồ",
        },
        style: "https://tiles.openfreemap.org/styles/liberty",
        // Các lớp biển số đường của Liberty so sánh ref_length kể cả khi thiếu thuộc tính.
        transformStyle: (_, style) => ({
          ...style,
          layers: style.layers.filter(layer => !["highway-shield-non-us", "highway-shield-us-interstate", "road_shield_us"].includes(layer.id)),
        }),
      });
      map.on("error", fail);
      // Một số tiện ích địa phương chưa có biểu tượng trong bộ ảnh Liberty.
      map.setMissingStyleImageResolver(id => {
        if (!map || !active || map.hasImage(id)) return;
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = color;
        ctx.arc(8, 8, 4, 0, Math.PI * 2);
        ctx.fill();
        map.addImage(id, ctx.getImageData(0, 0, 16, 16), { pixelRatio: 2 });
      });
      map.once("load", () => window.clearTimeout(timer));
      map.addControl(new NavigationControl({ showCompass: false }));
      new Marker({ color }).setLngLat([lng, lat]).addTo(map);
    } catch {
      queueMicrotask(fail);
    }
    return () => {
      active = false;
      window.clearTimeout(timer);
      map?.remove();
    };
  }, [lat, lng, color, offline]);
  if (offline) return <div className="grid h-64 place-content-center justify-items-center gap-3 rounded-xl bg-primary-soft text-primary">
    <MapPin size={20} />
    <p>Không tải được bản đồ. Tọa độ {lat}, {lng}</p>
    <button className="font-semibold underline" onClick={() => setOffline(false)}>Thử lại</button>
  </div>;
  return <div ref={ref} className="h-64 overflow-hidden rounded-xl bg-primary-soft" />;
}
