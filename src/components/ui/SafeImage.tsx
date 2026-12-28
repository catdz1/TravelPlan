"use client";

import Image from "next/image";
import { ImageOff } from "lucide-react";
import { useState, type ReactNode } from "react";

export function SafeImage({ src, alt, className = "", fallback }: { src?: string; alt: string; className?: string; fallback?: ReactNode }) {
  const [failed, setFailed] = useState<string>();
  return <span className={`relative grid place-items-center overflow-hidden bg-primary-soft text-primary ${className}`}>
    {src && src !== failed ?
      <Image unoptimized fill className="object-cover" src={src} alt={alt} onError={() => setFailed(src)} /> :
      <span role="img" aria-label={alt || "Chưa có ảnh"}>{fallback ?? <ImageOff size={18} />}</span>}
  </span>;
}
