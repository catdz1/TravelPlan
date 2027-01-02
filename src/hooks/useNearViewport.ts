import { useEffect, useRef, useState } from "react";

// Chỉ trì hoãn lần tải đầu. Khi cuộn qua, giữ ảnh hoặc bản đồ đã tải.
export function useNearViewport<T extends HTMLElement>(defer = true) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!defer || seen || !element) return;
    if (!("IntersectionObserver" in window)) {
      queueMicrotask(() => setSeen(true));
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        setSeen(true);
      }
    }, { rootMargin: "200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [defer, seen]);
  return { ref, ready: !defer || seen };
}
