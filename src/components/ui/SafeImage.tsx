"use client";

import Image from "next/image";
import { useNearViewport } from "@/hooks/useNearViewport";
import { ImageOff } from "lucide-react";
import { useState, type ReactNode } from "react";

export function SafeImage({ src, alt, className = "", fallback, load }: {
  src?: string; alt: string; className?: string; fallback?: ReactNode; load?: "near" | "primary";
}) {
  const [failed, setFailed] = useState<string>();
  const { ref, ready } = useNearViewport<HTMLSpanElement>(load === "near" && !!src);
  return <span ref={ref} className={`relative grid place-items-center overflow-hidden bg-primary-soft text-primary ${className}`}>
    {src && src !== failed && ready ?
      <Image unoptimized fill className="object-cover" src={src} alt={alt} onError={() => setFailed(src)}
        decoding="async" loading={load === "primary" ? "eager" : "lazy"}
        fetchPriority={load === "primary" ? "high" : undefined} /> :
      <span role="img" aria-label={alt || "Chưa có ảnh"}>{ready && (fallback ?? <ImageOff size={18} />)}</span>}
  </span>;
}
