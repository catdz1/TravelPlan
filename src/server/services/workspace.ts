import { tabs, workspacePath, type WorkspaceTab } from "@/lib/page-access";
import { getDb } from "../db";

export const recentFirst = [{ updatedAt: "desc" }, { id: "asc" }] satisfies Record<string, "desc" | "asc">[];

export async function workspaceDestination(user: { id: string; emailVerifiedAt: Date | null }, tab: WorkspaceTab = "itinerary") {
  const trip = user.emailVerifiedAt && await getDb().trip.findFirst({
    where: { isTemplate: false, members: { some: { userId: user.id } } },
    orderBy: recentFirst, select: { id: true },
  });
  return workspacePath(trip?.id, tab);
}

export function destinationTab(path: string) {
  if (path === "/explore") return "explore";
  if (path === "/workspace" || path === "/dashboard") return "itinerary";
  const key = /^\/workspace\/([^/]+)$/.exec(path)?.[1];
  return key && Object.hasOwn(tabs, key) ? key as WorkspaceTab : null;
}
