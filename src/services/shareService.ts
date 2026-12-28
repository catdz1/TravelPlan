import { z } from "zod";
import type { InviteStatus, Member, MemberRole, TravelState, Trip } from "@/types/travel";
import { splitCost } from "@/lib/split-cost";
import { byId, updateState } from "./storage";

export const updateShareAccess = async (access: Trip["share_access"]) => updateState(s => {
  const url = new URL(s.trip.share_url);
  url.searchParams.set("access", access);
  s.trip.share_access = access;
  s.trip.share_url = url.href;
  return s.trip;
});

type Role = Exclude<MemberRole, "owner">;
export async function inviteMember(input: { email: string; name?: string; role: Role }) {
  return updateState(s => {
    const email = input.email.trim().toLowerCase();
    if (!z.email().safeParse(email).success) throw new Error("Địa chỉ email không hợp lệ.");
    if (s.members.some(m => m.email.toLowerCase() === email)) throw new Error("Email này đã có trong nhóm.");
    const member: Member = {
      id: crypto.randomUUID(), trip_id: s.trip.id, email, role: input.role,
      name: input.name?.trim() || email.split("@")[0], avatar_url: "", is_current_user: false, invite_status: "pending",
    };
    s.members.push(member);
    return member;
  });
}

function editable(s: TravelState, id: string) {
  const member = byId(s.members, id);
  if (member.role === "owner") throw new Error("Không thể thay đổi chủ chuyến đi.");
  return member;
}

export const updateMemberRole = async ({ id, role }: { id: string; role: Role }) =>
  updateState(s => Object.assign(editable(s, id), { role }));

export const updateInviteStatus = async ({ id, status }: { id: string; status: InviteStatus }) =>
  updateState(s => {
    editable(s, id).invite_status = status;
    splitCost(s.members, s.expenses, s.settlements, s.trip.id);
  });

export const removeMember = async (id: string) => updateState(s => {
  editable(s, id);
  s.members = s.members.filter(m => m.id !== id);
  splitCost(s.members, s.expenses, s.settlements, s.trip.id);
  for (const e of s.expenses) e.participant_ids = e.participant_ids.filter(key => key !== id);
  s.settlements = s.settlements.filter(t => t.from_member_id !== id && t.to_member_id !== id);
});
