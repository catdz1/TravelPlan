import { connection } from "next/server";
import { ZodError } from "zod";
import { checkOrigin, json } from "../auth/http";
import { AuthError, requireAuth, requireTripRole } from "../auth/guards";
import { idSchema } from "@/lib/validation/trip";
import * as catalog from "./catalog";
import * as trips from "./trips";
import { activities, packing } from "./itinerary";

type Route = "places" | "place" | "templates" | "template" | "favorites" | "favorite" | "trips" | "trip"
  | "activities" | "batch" | "reorder" | "notes" | "checklist";
type Params = Record<string, string>;

async function execute(route: Route, request: Request, params: Params) {
  const { method } = request;
  if (method !== "GET") checkOrigin(request);
  for (const value of Object.values(params)) idSchema.parse(value);
  if (route === "places") return catalog.places(new URL(request.url));
  if (route === "place") return catalog.placeDetail(params.slugOrId);
  if (route === "templates") return catalog.templates();
  if (route === "template") return catalog.template(params.slug);
  if (route === "favorites") return catalog.favorites((await requireAuth()).id);
  if (route === "favorite") return catalog.toggleFavorite((await requireAuth()).id, params.placeId);
  if (route === "trips") {
    const user = await requireAuth();
    if (method === "GET") return trips.listTrips(user);
    if (!user.emailVerifiedAt) throw new AuthError(403, "Vui lòng xác minh email trước khi tạo chuyến đi.");
    return trips.newTrip(user.id, await request.json());
  }
  const { member } = await requireTripRole(params.tripId, method === "GET" ? ["OWNER", "EDITOR", "VIEWER"] :
    route === "trip" ? ["OWNER"] : ["OWNER", "EDITOR"]);
  if (method === "GET") return trips.tripDetail(member);
  const body = method === "DELETE" ? undefined : await request.json();
  return trips.writeTrip<object>(member, async (tx, trip) => {
    if (route === "trip") return method === "DELETE" ? trips.deleteTrip(tx, trip) : trips.editTrip(tx, trip, body);
    if (route === "notes" || route === "checklist") {
      return packing(tx, member, route, method, body, params.noteId ?? params.itemId);
    }
    return activities(tx, trip, params.activityId ? method : route, body, params.activityId);
  });
}

export function endpoint(route: Route) {
  return async (request: Request, ctx: { params: Promise<Params> }) => {
    await connection();
    try {
      return json(await execute(route, request, (await ctx.params) ?? {}));
    } catch (err) {
      if (err instanceof AuthError) return json({ message: err.message }, err.status);
      if (err instanceof ZodError || err instanceof SyntaxError) {
        const message = err instanceof ZodError && err.issues.find(i => i.code === "custom")?.message;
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
