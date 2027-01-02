import { readBody } from "./body";
import { CreateConflict } from "./create-request";
import { expense, expenseRequests, settlement, FinanceConflict } from "./finance";
import { inbox, manageInvites, manageMember } from "./invitations";
import { publicShare, changeAccess } from "./sharing";
import { connection } from "next/server";
import { ZodError } from "zod";
import { checkOrigin, json } from "../auth/http";
import { AuthError, requireAuth, requireTripRole } from "../auth/guards";
import { idSchema } from "@/lib/validation/trip";
import * as catalog from "./catalog";
import * as trips from "./trips";
import { rememberTrip } from "./workspace";
import { activities, packing } from "./itinerary";
import { expectedUserHeader } from "@/lib/session-identity";

type Route = "placeMeta" | "suggestions" | "places" | "place" | "favorites" | "favorite" | "trips" | "trip"
  | "visit" | "activities" | "batch" | "reorder" | "notes" | "checklist"
  | "expenseRequests" | "expenses" | "settlements" | "members" | "invites" | "inbox" | "accept" | "decline" | "share" | "publicShare";
type Params = Record<string, string>;

async function execute(route: Route, request: Request, params: Params) {
  const { method } = request;
  const summary = request.headers.get("X-Place-View") === "summary";
  if (method !== "GET") checkOrigin(request);
  if (route === "publicShare") return publicShare(params.shareToken);
  const expected = request.headers.get(expectedUserHeader);
  if (route === "places" || route === "place" || route === "placeMeta") {
    const user = await requireAuth(expected);
    if (route === "placeMeta") return catalog.placeMeta();
    return route === "places" ? catalog.places(new URL(request.url), user.id, false, summary) : catalog.placeDetail(idSchema.parse(params.slugOrId));
  }
  for (const value of Object.values(params)) idSchema.parse(value);
  if (route === "inbox" || route === "accept" || route === "decline") {
    const user = await requireAuth(expected);
    return inbox(user, route, route === "accept" && !params.invitationId ? await readBody(request) : undefined, params.invitationId);
  }
  if (route === "favorites") return catalog.favorites((await requireAuth(expected)).id);
  if (route === "favorite") return catalog.toggleFavorite((await requireAuth(expected)).id, params.placeId);
  if (route === "trips") {
    const user = await requireAuth(expected);
    if (method === "GET") return trips.listTrips(user);
    if (!user.emailVerifiedAt) throw new AuthError(403, "Vui lòng xác minh email trước khi tạo chuyến đi.");
    return trips.newTrip(user.id, await readBody(request));
  }
  const ownerOnly = route === "invites" || route === "share" || (route === "members" && method === "PATCH")
    || (route === "trip" && method !== "GET");
  const { member, user } = await requireTripRole(params.tripId, ownerOnly ? ["OWNER"] :
    method === "GET" || route === "members" || route === "visit" ? ["OWNER", "EDITOR", "VIEWER"] : ["OWNER", "EDITOR"], expected);
  if (route === "expenseRequests") return expenseRequests(member, new URL(request.url).searchParams);
  if (route === "suggestions") return catalog.places(new URL(request.url), user.id, true, summary);
  if (route === "invites") return manageInvites(member, method, method === "POST" ? await readBody(request) : undefined, params.invitationId);
  if (method === "GET") return trips.tripDetail(member, summary);
  const noBody = route === "visit" || (method === "DELETE" && !["activities", "expenses", "notes", "checklist"].includes(route));
  const body = noBody ? undefined : await readBody(request);
  return trips.writeTrip<object>(member, async (tx, trip) => {
    const removing = method === "DELETE" && (route === "trip" || route === "members");
    if (!removing && (route === "visit" || user.lastTripId !== trip.id)) await rememberTrip(tx, user.id, trip.id);
    if (route === "visit") return { ok: true };
    if (route === "members") return manageMember(tx, member, method, body, params.memberId);
    if (route === "expenses") return expense(tx, member, method, body, params.expenseId);
    if (route === "settlements") return settlement(tx, member, body, params.settlementId);
    if (route === "share") return changeAccess(tx, trip, body);
    if (route === "trip") return method === "DELETE" ? trips.deleteTrip(tx, trip) : trips.editTrip(tx, trip, body);
    if (route === "notes" || route === "checklist") {
      return packing(tx, member, route, method, body, params.noteId ?? params.itemId);
    }
    return activities(tx, trip, params.activityId ? method : route, body, params.activityId, user.id);
  });
}

export function endpoint(route: Route) {
  return async (request: Request, ctx: { params: Promise<Params> }) => {
    await connection();
    try {
      return json(await execute(route, request, (await ctx.params) ?? {}));
    } catch (err) {
      if (err instanceof CreateConflict) return json({ message: err.message, code: err.code }, 409);
      if (err instanceof FinanceConflict) return json({ message: err.message, code: err.code, ...err.details }, 409);
      if (err instanceof AuthError) return json({ message: err.message, code: err.code }, err.status);
      if (err instanceof ZodError || err instanceof SyntaxError) {
        const issues = err instanceof ZodError ? err.issues : [];
        const large = issues.find(i => i.code === "too_big");
        const message = issues.find(i => i.code === "custom")?.message ??
          (large?.origin === "array" ? `Danh sách chỉ được chứa tối đa ${large.maximum} mục.` :
            large?.origin === "string" ? `Nội dung tối đa ${large.maximum} ký tự.` : undefined);
        return json({ message: message || "Dữ liệu không hợp lệ. Kiểm tra lại thông tin." }, 400);
      }
      if (err && typeof err === "object" && "code" in err) {
        if (err.code === "P2025") return json({ message: catalog.missing().message }, 404);
        if (err.code === "P2003" || err.code === "P2002") return json({ message: "Dữ liệu đang được sử dụng hoặc đã thay đổi." }, 409);
      }
      return json({ message: "Không thể truy cập dữ liệu. Vui lòng thử lại sau." }, 500);
    }
  };
}
