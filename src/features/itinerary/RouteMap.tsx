"use client";

import { useEffect, useRef, useState } from "react";
import { LngLatBounds, Map, Marker, Popup, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Minus, Plus, Scan } from "lucide-react";
import { categoryTheme } from "@/lib/category-theme";
import { formatCurrency, formatDuration, formatTime } from "@/lib/format";
import type { RouteMapProps, Stop } from "./RoutePanel";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

function showCard(id: string) {
  document.getElementById("activity-" + id)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function fit(map: Map, coords: [number, number][]) {
  if (!coords.length) {
    map.jumpTo({ center: [108.22, 16.02], zoom: 9 });
    return;
  }
  const bounds = new LngLatBounds();
  for (const pair of coords) bounds.extend(pair);
  // Chừa chỗ cho nguồn bản đồ có thể xuống hai dòng trên màn hình hẹp.
  map.fitBounds(bounds, {
    padding: { top: 50, right: 64, bottom: 84, left: 50 }, maxZoom: 15, duration: 0,
  });
}

function content(stop: Stop) {
  const el = document.createElement("div");
  el.className = "space-y-1 p-1 font-sans text-text";
  const title = document.createElement("strong");
  title.textContent = formatTime(stop.start_time) + " · " + stop.title;
  const details = document.createElement("p");
  details.textContent = formatDuration(stop.duration_minutes) + " · " + formatCurrency(stop.cost);
  el.append(title, details);
  return el;
}

export default function RouteMap({ stops, lines, selected, select }: RouteMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map>();
  const [offline, setOffline] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const coords = JSON.stringify(lines.map(({ coordinates, isEstimated }) => ({ coordinates, isEstimated })));
  const pins = JSON.stringify(stops.map(s => [s.lng, s.lat]));
  const current = stops.find(s => s.id === selected);

  useEffect(() => {
    if (!container.current || unsupported) return;
    let instance: Map | undefined;
    let active = true;
    const fallback = () => { if (active) setOffline(true); };
    const timer = window.setTimeout(fallback, 12000);
    try {
      if (!navigator.onLine && !offline) {
        queueMicrotask(fallback);
        return () => { active = false; clearTimeout(timer); };
      }
      instance = new Map({
        container: container.current, center: [108.22, 16.02], zoom: 10, scrollZoom: false,
        locale: { "Map.Title": "Bản đồ lộ trình", "AttributionControl.ToggleAttribution": "Nguồn bản đồ" },
        style: offline ? { version: 8, sources: {}, layers: [] } : "https://tiles.openfreemap.org/styles/liberty",
        transformStyle: (_, style) => ({
          ...style, layers: style.layers.filter(l => !["highway-shield-non-us", "highway-shield-us-interstate", "road_shield_us"].includes(l.id)),
        }),
      });
      const view = instance;
      view.on("error", fallback);
      view.setMissingStyleImageResolver(id => {
        if (!active || view.hasImage(id)) return;
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = getComputedStyle(view.getContainer()).color;
        ctx.arc(8, 8, 4, 0, Math.PI * 2);
        ctx.fill();
        view.addImage(id, ctx.getImageData(0, 0, 16, 16), { pixelRatio: 2 });
      });
      view.once("style.load", () => {
        if (!active) return;
        clearTimeout(timer);
        view.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        for (const estimated of [false, true]) view.addLayer({
          filter: ["==", ["get", "estimated"], estimated],
          id: estimated ? "estimate" : "route", source: "route", type: "line",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": getComputedStyle(view.getContainer()).color, "line-width": 4, ...(estimated ? { "line-dasharray": [2, 2] } : {}) },
        });
        setMap(view);
      });
      view.on("click", () => select(null));
    } catch {
      queueMicrotask(() => { if (active) setUnsupported(true); });
    }
    return () => {
      active = false;
      clearTimeout(timer);
      instance?.remove();
      setMap(undefined);
    };
  }, [offline, unsupported, select]);

  useEffect(() => {
    if (!map || !map.getStyle()) return;
    const paths: Pick<RouteMapProps["lines"][number], "coordinates" | "isEstimated">[] = JSON.parse(coords);
    map.getSource<GeoJSONSource>("route")?.setData({
      type: "FeatureCollection",
      features: paths.map(({ coordinates, isEstimated }) => ({
        type: "Feature" as const, properties: { estimated: isEstimated }, geometry: { type: "LineString" as const, coordinates },
      })),
    });
    // OSRM có thể đặt đầu tuyến trên đường gần nhất, lệch khỏi tọa độ ghim.
    fit(map, paths.flatMap(p => p.coordinates).concat(JSON.parse(pins)));
  }, [map, coords, pins]);

  useEffect(() => {
    if (!map) return;
    const markers = stops.map(stop => {
      const button = document.createElement("button");
      const same = stops.filter(s => s.lng === stop.lng && s.lat === stop.lat);
      const offset = same.indexOf(stop) - (same.length - 1) / 2;
      button.className = "grid size-8 place-items-center rounded-full border-2 border-card font-sans text-sm font-bold text-card shadow-md aria-pressed:ring-4 aria-pressed:ring-primary/40";
      button.style.backgroundColor = categoryTheme[stop.category].color;
      button.textContent = String(stop.order_index);
      button.setAttribute("aria-label", "Điểm " + stop.order_index + " · " + stop.title);
      button.setAttribute("aria-pressed", String(selected === stop.id));
      button.onclick = e => {
        e.stopPropagation();
        select(stop.id);
        showCard(stop.id);
      };
      return new Marker({ element: button, offset: [offset * 34, 0] })
        .setLngLat([stop.lng, stop.lat]).addTo(map);
    });
    return () => markers.forEach(marker => marker.remove());
  }, [map, stops, selected, select]);

  useEffect(() => {
    if (!map || !current) return;
    const center: [number, number] = [current.lng, current.lat];
    map.easeTo({ center, duration: 250 });
    const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 20 })
      .setLngLat(center).setDOMContent(content(current)).addTo(map);
    return () => { popup.remove(); };
  }, [map, current, coords]);

  if (unsupported) return <div className="space-y-3 overflow-y-auto p-4">
    <p>Trình duyệt không thể hiển thị bản đồ. Các điểm theo thứ tự di chuyển</p>
    {stops.map(s => <button key={s.id} className="block text-left text-primary" onClick={() => { select(s.id); showCard(s.id); }}>
      {s.order_index}. {s.title}
    </button>)}
  </div>;

  return <div className="relative min-h-0 flex-1 bg-primary-soft">
    <div ref={container} className="absolute! inset-0 text-primary" />
    {offline && <button onClick={() => setOffline(false)} className="absolute top-2 left-2 rounded-lg bg-card p-2 text-xs text-primary">Thiếu bản đồ nền · Thử lại</button>}
    <div className="absolute right-3 bottom-16 flex flex-col divide-y divide-border rounded-lg border border-border bg-card shadow-sm [&_button]:p-2">
      <button aria-label="Phóng to" onClick={() => map?.zoomIn()}><Plus size={18} /></button>
      <button aria-label="Thu nhỏ" onClick={() => map?.zoomOut()}><Minus size={18} /></button>
      <button aria-label="Căn vừa lộ trình" onClick={() => { select(null); if (map) fit(map, lines.flatMap(l => l.coordinates).concat(JSON.parse(pins))); }}><Scan size={18} /></button>
    </div>
  </div>;
}
