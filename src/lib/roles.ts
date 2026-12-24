import { tt } from "./i18n-core";

/** 角色權限：leader（隊長）與 teacher（老師）可管理任務及團隊 */
export function isStaff(role: string | undefined | null): boolean {
  return role === "leader" || role === "teacher";
}

export function isTeacher(role: string | undefined | null): boolean {
  return role === "teacher";
}

export function canEditRequest(
  user: { id: number; role: string },
  request: { requested_by: number | null; status: string }
): boolean {
  return isTeacher(user.role) || (request.status === "pending" &&
    (user.role === "leader" || (user.role === "member" && request.requested_by === user.id)));
}

export function roleLabelCn(role: string | undefined | null): string {
  if (role === "leader") return tt("隊長", "Leader");
  if (role === "teacher") return tt("老師", "Teacher");
  return tt("隊員", "Member");
}
