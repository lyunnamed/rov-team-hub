import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/pg";
import { getSessionUser } from "@/lib/auth";
import { isStaff, isTeacher } from "@/lib/roles";
import { hashPassword } from "@/lib/password";
import { logAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "未登入" }, { status: 401 });
  if (!isStaff(me.role)) {
    return NextResponse.json({ error: "只有隊長或老師可以管理成員" }, { status: 403 });
  }
  const { id } = await ctx.params;
  const userId = Number(id);
  const body = (await req.json().catch(() => null)) as {
    display_name?: string;
    subteam?: string;
    role?: string;
    password?: string;
  } | null;
  if (!body) return NextResponse.json({ error: "格式錯誤" }, { status: 400 });
  // A password reset or role change must not give a leader a teacher session.
  if (!isTeacher(me.role) && (body.role !== undefined || body.password !== undefined)) {
    const [target] = await sql`SELECT role FROM users WHERE id = ${userId}`;
    if (isTeacher(String(body.role)) || target?.role === "teacher") {
      return NextResponse.json({ error: "只有老師可以管理老師的角色或密碼" }, { status: 403 });
    }
  }
  if (body.display_name !== undefined) {
    const name = String(body.display_name).trim();
    if (!name) return NextResponse.json({ error: "名稱不可空白" }, { status: 400 });
    await sql`UPDATE users SET display_name = ${name} WHERE id = ${userId}`;
  }
  if (body.subteam !== undefined) {
    const sub = String(body.subteam);
    if (!["mech", "elec", "sw", "pilot", "general"].includes(sub)) {
      return NextResponse.json({ error: "組別不正確" }, { status: 400 });
    }
    await sql`UPDATE users SET subteam = ${sub} WHERE id = ${userId}`;
    await logAudit(me.id, me.username, "member.subteam", `user:${userId}`, sub);
  }
  if (body.role !== undefined) {
    const role = String(body.role);
    if (!["leader", "teacher", "member"].includes(role)) {
      return NextResponse.json({ error: "角色不正確" }, { status: 400 });
    }
    if (userId === me.id) {
      return NextResponse.json({ error: "不能修改自己的角色" }, { status: 400 });
    }
    const changed = await sql`UPDATE users SET role = ${role}
      WHERE id = ${userId} AND (role <> 'teacher' OR ${isTeacher(me.role)})`;
    if (!changed.count) return NextResponse.json({ error: "無法修改角色" }, { status: 403 });
    await logAudit(me.id, me.username, "member.role", `user:${userId}`, role);
  }
  if (body.password !== undefined) {
    if (body.password.length < 6) {
      return NextResponse.json({ error: "密碼至少 6 個字" }, { status: 400 });
    }
    const changed = await sql`
      UPDATE users SET password_hash = ${hashPassword(String(body.password))},
             password_changed_at = NULL
      WHERE id = ${userId} AND (role <> 'teacher' OR ${isTeacher(me.role)})`;
    if (!changed.count) return NextResponse.json({ error: "無法重設密碼" }, { status: 403 });
    await sql`DELETE FROM sessions WHERE user_id = ${userId}`;
    await logAudit(me.id, me.username, "member.password_reset", `user:${userId}`);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "未登入" }, { status: 401 });
  if (!isStaff(me.role)) {
    return NextResponse.json({ error: "只有隊長或老師可以管理成員" }, { status: 403 });
  }
  const { id } = await ctx.params;
  const userId = Number(id);
  if (userId === me.id) {
    return NextResponse.json({ error: "不能刪除自己" }, { status: 400 });
  }
  const info = await sql`DELETE FROM users WHERE id = ${userId} AND (role <> 'teacher' OR ${isTeacher(me.role)})`;
  if (info.count === 0) {
    return NextResponse.json({ error: "成員不存在" }, { status: 404 });
  }
  await logAudit(me.id, me.username, "member.delete", `user:${userId}`);
  return NextResponse.json({ ok: true });
}
