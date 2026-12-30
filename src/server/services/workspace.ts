import { tabs, workspacePath, type WorkspaceTab } from "@/lib/page-access";
import { getDb } from "../db";
import type { Tx } from "../auth/session";

export const recentFirst = [{ updatedAt: "desc" }, { id: "asc" }] satisfies Record<string, "desc" | "asc">[];

export async function rememberTrip(tx: Tx, userId: string, tripId: string) {
  // Không cập nhật thời gian của chuyến đi chung khi một thành viên mở chuyến.
  await tx.user.updateMany({
    where: {
      id: userId, memberships: { some: { tripId, trip: { isTemplate: false } } },
      OR: [{ lastTripId: null }, { lastTripId: { not: tripId } }],
    },
    data: { lastTripId: tripId },
  });
}

export async function workspaceDestination(
  user: { id: string; emailVerifiedAt: Date | null; lastTripId?: string | null }, tab: WorkspaceTab = "itinerary",
) {
  if (!user.emailVerifiedAt) return workspacePath(undefined, tab);
  const db = getDb();
  const where = { isTemplate: false, members: { some: { userId: user.id } } };
  const select = { id: true } as const;
  const preferred = user.lastTripId && await db.trip.findFirst({
    where: { ...where, id: user.lastTripId }, select,
  });
  const trip = preferred || await db.trip.findFirst({ where, orderBy: recentFirst, select });
  return workspacePath(trip?.id, tab);
}

export function destinationTab(path: string) {
  if (path === "/explore") return "explore";
  if (path === "/workspace" || path === "/dashboard") return "itinerary";
  const key = /^\/workspace\/([^/]+)$/.exec(path)?.[1];
  return key && Object.hasOwn(tabs, key) ? key as WorkspaceTab : null;
}
