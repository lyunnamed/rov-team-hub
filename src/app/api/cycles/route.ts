import { NextRequest, NextResponse, after } from "next/server";
import { sql } from "@/lib/pg";
import { getSessionUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { notifyTeams } from "@/lib/notify";
import type { Cycle, CycleMemberRef } from "@/lib/types";
import { pushToUsers, roleUserIds } from "@/lib/push";

// after() 背景通知要等 Power Automate 冷啟動，需要更長的函數壽命
export const maxDuration = 60;

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登入" }, { status: 401 });

  // 已核准的專案到了開始日期 → 自動轉為進行中（香港時區）
  await sql`
    UPDATE cycles SET status = 'active'
    WHERE status = 'approved' AND start_date <= ((now() AT TIME ZONE 'Asia/Hong_Kong')::date)::text`;

  const rows = await sql`
    SELECT c.*, a.display_name AS proposer_name, b.display_name AS decided_by_name,
           d.display_name AS claimed_by_name
    FROM cycles c
    LEFT JOIN users a ON a.id = c.proposer_id
    LEFT JOIN users b ON b.id = c.decided_by
    LEFT JOIN users d ON d.id = c.claimed_by
    ORDER BY CASE c.status
       WHEN 'active' THEN 0 WHEN 'pending_teacher' THEN 1 WHEN 'pending_leader' THEN 2
       WHEN 'approved' THEN 3 WHEN 'late' THEN 4 WHEN 'completed' THEN 5 ELSE 6 END, c.end_date, c.id`;

  const memberRows = await sql`
    SELECT cm.cycle_id, u.id, u.display_name
    FROM cycle_members cm JOIN users u ON u.id = cm.user_id
    ORDER BY u.id`;
  const membersBy = new Map<number, CycleMemberRef[]>();
  for (const m of memberRows as unknown as { cycle_id: number; id: number; display_name: string }[]) {
    const arr = membersBy.get(Number(m.cycle_id)) ?? [];
    arr.push({ id: Number(m.id), display_name: m.display_name });
    membersBy.set(Number(m.cycle_id), arr);
  }

  const taskRows = await sql`
    SELECT cycle_id, COUNT(*)::int AS total,
      COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0)::int AS done
    FROM tasks WHERE cycle_id IS NOT NULL GROUP BY cycle_id`;
  const taskBy = new Map(
    (taskRows as unknown as { cycle_id: number; total: number; done: number }[]).map((t) => [
      Number(t.cycle_id),
      t,
    ])
  );

  const cycles: Cycle[] = (rows as unknown as Omit<Cycle, "members" | "task_total" | "task_done">[]).map(
    (c) => ({
      ...c,
      id: Number(c.id),
      members: membersBy.get(Number(c.id)) ?? [],
      task_total: taskBy.get(Number(c.id))?.total ?? 0,
      task_done: taskBy.get(Number(c.id))?.done ?? 0,
    })
  );
  return NextResponse.json({ cycles });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登入" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as {
    title?: string;
    description?: string;
    start_date?: string;
    end_date?: string;
    member_ids?: number[];
    claimable?: boolean;
    count_for_leader?: boolean;
  } | null;
  const title = String(body?.title ?? "").trim();
  const start = String(body?.start_date ?? "");
  const end = String(body?.end_date ?? "");
  if (!title) return NextResponse.json({ error: "請填寫專案名稱" }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return NextResponse.json({ error: "請填寫開始與結束日期" }, { status: 400 });
  }
  if (end < start) {
    return NextResponse.json({ error: "結束日期不能早於開始日期" }, { status: 400 });
  }

  const status = isStaff(user.role) ? "approved" : "pending_leader";

  // 「可認領」專案僅幹部可開；可選擇是否計入隊長自己的統計
  const claimable = isStaff(user.role) && body?.claimable === true;
  const countForLeader = body?.count_for_leader !== false;

  const [created] = await sql`
    INSERT INTO cycles (title, description, start_date, end_date, status, proposer_id, claimable, count_for_leader)
    VALUES (${title}, ${String(body?.description ?? "")}, ${start}, ${end}, ${status}, ${user.id},
            ${claimable}, ${claimable ? countForLeader : true})
    RETURNING id`;
  const cycleId = Number(created.id);

  const ids = new Set<number>([user.id]);
  for (const id of body?.member_ids ?? []) {
    const n = Number(id);
    if (n && (await sql`SELECT 1 FROM users WHERE id = ${n}`).length) ids.add(n);
  }
  for (const id of ids) {
    await sql`INSERT INTO cycle_members (cycle_id, user_id) VALUES (${cycleId}, ${id}) ON CONFLICT DO NOTHING`;
  }

  const origin = req.nextUrl.origin;
  // after()：回應先返回，通知在背景發送（Power Automate 冷啟動慢也不拖慢提案）
  if (status === "pending_leader") {
    for (const channel of ["leader_cycle", "teacher_cycle"] as const) {
      after(() => notifyTeams(channel,
        `📋 新專案提案「${title}」待審批`,
        `提案人：${user.display_name}｜期間：${start} ~ ${end}`,
        `${origin}/cycles`));
    }
    after(async () => {
      const [leaders, teachers] = await Promise.all([roleUserIds("leader"), roleUserIds("teacher")]);
      await pushToUsers([...leaders, ...teachers], "📋 有新的專案提案待審批",
        `「${title}」由 ${user.display_name} 提出`, "/cycles", user.id);
    });
  }

  return NextResponse.json({ ok: true, id: cycleId });
}
