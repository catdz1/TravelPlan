import type { Trip } from "@/generated/prisma/client";
import { shareSchema, tokenSchema } from "@/lib/validation/collab";
import { publicItinerary } from "@/lib/public-itinerary";
import { getDb } from "../db";
import { randomToken } from "../auth/crypto";
import type { Tx } from "../auth/session";
import { AuthError } from "../auth/guards";
import { missing } from "./catalog";

export function changeAccess(tx: Tx, trip: Trip, input: unknown) {
  const { access = trip.shareAccess, regenerate } = shareSchema.parse(input);
  if (regenerate && access !== "PUBLIC") throw new AuthError(400, "Hãy bật chia sẻ công khai trước.");
  const shareToken = access === "PRIVATE" ? null : regenerate || !trip.shareToken ? randomToken() : trip.shareToken;
  return tx.trip.update({
    where: { id: trip.id, isTemplate: false }, data: { shareToken, shareAccess: access },
    select: { shareAccess: true, shareToken: true },
  });
}

export async function publicShare(token: string) {
  if (!tokenSchema.safeParse(token).success) throw missing();
  const row = await getDb().trip.findUnique({
    where: { shareToken: token, shareAccess: "PUBLIC", isTemplate: false },
    select: {
      title: true, destination: true, coverImageUrl: true, startDate: true, endDate: true,
      days: { orderBy: { dayNumber: "asc" }, select: {
        title: true, dayNumber: true, date: true,
        activities: { orderBy: { orderIndex: "asc" }, select: { title: true, startTime: true, durationMinutes: true } },
      } },
    },
  });
  if (!row) throw missing();
  return publicItinerary(row);
}
