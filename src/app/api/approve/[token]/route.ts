import { getSessionUser } from "@/lib/auth";
import { isTeacher } from "@/lib/roles";
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/pg";
import { getPartByToken } from "@/lib/db";
import { logAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ token: string }> };

/** 老師審批頁讀取零件資訊（須以老師帳號登入） */
export async function GET(_req: NextRequest, ctx: Ctx) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登入" }, { status: 401 });
  if (!isTeacher(user.role)) return NextResponse.json({ error: "只有老師可以審批" }, { status: 403 });
  const { token } = await ctx.params;
  const part = await getPartByToken(token);
  if (!part) return NextResponse.json({ error: "找不到這個審批連結" }, { status: 404 });
  return NextResponse.json({
    part: {
      name: part.name,
      spec: part.spec,
      link: part.link,
      qty: part.qty,
      unit: part.unit,
      est_price: part.est_price,
      purpose: part.purpose,
      subteam: part.subteam,
      status: part.status,
      decided_note: part.decided_note,
    },
  });
}

/** 老師按核准 / 駁回 */
export async function POST(req: NextRequest, ctx: Ctx) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登入" }, { status: 401 });
  if (!isTeacher(user.role)) return NextResponse.json({ error: "只有老師可以審批" }, { status: 403 });
  const { token } = await ctx.params;
  const part = await getPartByToken(token);
  if (!part) return NextResponse.json({ error: "找不到這個審批連結" }, { status: 404 });
  if (part.status !== "pending") {
    return NextResponse.json({ error: "這筆申請已經審核過了" }, { status: 400 });
  }
  if (part.approve_expires_at && new Date(part.approve_expires_at) < new Date()) {
    return NextResponse.json({ error: "這個審批連結已過期（72 小時），請請隊長重新複製新的連結" }, { status: 400 });
  }
  const body = (await req.json().catch(() => null)) as {
    decision?: string;
    note?: string;
  } | null;
  const decision = body?.decision;
  if (decision !== "approved" && decision !== "rejected") {
    return NextResponse.json({ error: "參數不正確" }, { status: 400 });
  }
  const changed = await sql`
    UPDATE parts SET status = ${decision}, decided_at = ${new Date().toISOString()},
                     decided_note = ${String(body?.note ?? "").trim()}
    WHERE id = ${part.id} AND status = 'pending' AND approve_token = ${token}
      AND (approve_expires_at IS NULL OR approve_expires_at > now())`;
  if (!changed.count) return NextResponse.json({ error: "申請已處理或連結已過期" }, { status: 409 });

  await logAudit(user.id, user.username, "part.approve", `part:${part.id}`, `${decision}${body?.note ? "；備註：" + body.note : ""}`);
  return NextResponse.json({ ok: true });
}
