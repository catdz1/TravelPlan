import { create } from "zustand";
import { useWorkspace } from "@/components/layout/Workspace";
import { useAuth } from "@/components/providers/AuthProvider";

const empty: string[] = [];
const carts = create<Record<string,string[]>>(() => ({}));

export function useCart() {
  const { base } = useWorkspace();
  const { user } = useAuth();
  const key = (user?.id ?? "guest") + ":" + base;
  const ids = carts(state => state[key] ?? empty);
  const replace = (list: string[]) => carts.setState({ [key]: list });
  return { ids, replace, clear: () => replace([]),
    toggle: (id: string) => replace(ids.includes(id) ? ids.filter(v => v !== id) : [...ids,id]) };
}
