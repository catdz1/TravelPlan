import { useSyncExternalStore } from "react";

function subscribe(update: () => void) {
  window.addEventListener("offline", update);
  window.addEventListener("online", update);
  return () => {
    window.removeEventListener("offline", update);
    window.removeEventListener("online", update);
  };
}

export function useOffline() {
  return useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
}
