"use client";

import { useEffect, useMemo, useState } from "react";
import MonthCalendar from "./MonthCalendar";
import type { BoardData } from "@/lib/board";

const DAY = 86400000;

type FsDoc = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?: () => void;
};
type FsHtml = HTMLElement & { webkitRequestFullscreen?: () => void };

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00+08:00") - Date.parse(a + "T00:00:00+08:00")) / DAY);
}

/** 標題錯字修正 */
function fixTitle(s: string): string {
  return s.replace(/medhanical/gi, "mechanical").replace(/mon rack/gi, "monitor rack");
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function fmtDayMon(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00+08:00");
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

function weekdayShort(dateStr: string): string {
  return DAYS_SHORT[new Date(dateStr + "T00:00:00+08:00").getDay()];
}

/* ── 主題切換（小） ── */
function ThemeSeg({ mode, setMode }: { mode: "dark" | "light"; setMode: (m: "dark" | "light") => void }) {
  return (
    <div className="b-seg" role="group" aria-label="Theme">
      <button aria-pressed={mode === "light"} onClick={() => setMode("light")} title="Light mode">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      </button>
      <button aria-pressed={mode === "dark"} onClick={() => setMode("dark")} title="Dark mode">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      </button>
    </div>
  );
}

/* ── 全屏切換（小） ── */
function FullscreenButton() {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const doc = document as FsDoc;
    if (!(document.fullscreenEnabled || doc.webkitFullscreenEnabled)) return;
    const sync = () => setOn(!!(document.fullscreenElement || doc.webkitFullscreenElement));
    ["fullscreenchange", "webkitfullscreenchange"].forEach((ev) => document.addEventListener(ev, sync));
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey && !/input|textarea/i.test(target.tagName)) {
        toggleFs();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      ["fullscreenchange", "webkitfullscreenchange"].forEach((ev) => document.removeEventListener(ev, sync));
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  function toggleFs() {
    const root = document.documentElement as FsHtml;
    const doc = document as FsDoc;
    if (!(document.fullscreenElement || doc.webkitFullscreenElement)) {
      (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root);
    } else {
      (document.exitFullscreen || doc.webkitExitFullscreen)?.call(document);
    }
  }

  return (
    <button
      id="fs"
      onClick={toggleFs}
      aria-label={on ? "Exit full screen" : "Enter full screen"}
      aria-pressed={on}
      title={on ? "Exit full screen (F)" : "Enter full screen (F)"}
      className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--b-line)] bg-[var(--b-surface)] text-sm text-[var(--b-text-3)] transition-colors duration-150 hover:text-[var(--b-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--b-accent)]"
    >
      {on ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      )}
    </button>
  );
}

/** 數字翻頁：字元變動時，舊字模糊下墜、新字滾入（Split-flap 風格） */
function FlipDigit({ char }: { char: string }) {
  const [shown, setShown] = useState(char);
  const [leaving, setLeaving] = useState<string | null>(null);

  useEffect(() => {
    if (char !== shown) {
      setLeaving(shown);
      setShown(char);
      const t = setTimeout(() => setLeaving(null), 300);
      return () => clearTimeout(t);
    }
  }, [char, shown]);

  return (
    <span className="digit-box">
      {leaving !== null && (
        <span key={`l${leaving}`} className="digit-leave">
          {leaving}
        </span>
      )}
      <span key={shown} className="digit-enter">
        {shown}
      </span>
    </span>
  );
}

/** 逐字渲染時間（斜體）；冒號不翻頁 */
function FlipClock({ text }: { text: string }) {
  return (
    <span className="italic">
      {text.split("").map((ch, i) =>
        ch === ":" ? (
          <span key={`c${i}`} className="clock-colon">:</span>
        ) : (
          <FlipDigit key={`${i}-${ch}`} char={ch} />
        )
      )}
    </span>
  );
}

const EV_COLOR: Record<string, string> = {
  meeting: "var(--b-accent)",
  watertest: "var(--b-green)",
  competition: "var(--b-red)",
  other: "var(--b-violet)",
};

export default function DisplayBoard({
  token,
  initial,
}: {
  token: string;
  initial: BoardData;
}) {
  const [data, setData] = useState(initial);
  const [mode, setMode] = useState<"dark" | "light">("dark");
  const [sortBy, setSortBy] = useState<"due" | "progress">("due");
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("rov_theme");
      if (saved === "light" || saved === "dark") setMode(saved);
    } catch {
      /* keep the dark default */
    }
  }, []);

  // 時鐘每秒
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // 資料每 60 秒（fetch 純 DOM 更新，永不整頁刷新）
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const r = await fetch(`/api/display?token=${token}`, { cache: "no-store" });
        if (r.ok && alive) setData(await r.json());
      } catch {
        /* 保留舊畫面 */
      }
    };
    const id = setInterval(poll, 60000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [token]);

  const today = data.today;
  const longDate = now
    ? now.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Hong_Kong",
      })
    : "";
  const hh = now ? String(now.getHours()).padStart(2, "0") : "--";
  const mm = now ? String(now.getMinutes()).padStart(2, "0") : "--";
  const ss = now ? String(now.getSeconds()).padStart(2, "0") : "--";

  const active = data.cycles.filter((c) => c.status === "active");

  const taskCards = useMemo(() => {
    const cards = [...active];
    if (sortBy === "due") cards.sort((a, b) => a.end_date.localeCompare(b.end_date));
    else cards.sort((a, b) => (b.total ? b.done / b.total : 0) - (a.total ? a.done / a.total : 0));
    return cards;
  }, [active, sortBy]);

  const membersInvolved = new Set<string>();
  for (const c of active) for (const m of c.members) membersInvolved.add(m);

  const dueIn7 = data.tasksDue.filter((t) => t.due_date >= today && daysBetween(today, t.due_date) <= 7);
  const dueToday = dueIn7.filter((t) => t.due_date === today);

  const nextWater = data.events
    .filter((e) => e.type === "watertest" && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  const compDate = data.competitionDate;
  let seasonPct = 0;
  let seasonStartYear = "";
  if (compDate) {
    const cy = Number(compDate.slice(0, 4));
    const start = (compDate.slice(5, 7) >= "09" ? cy : cy - 1) + "-09-01";
    seasonStartYear = start.slice(0, 4);
    const total = Math.max(1, daysBetween(start, compDate));
    seasonPct = Math.min(100, Math.max(0, Math.round((daysBetween(start, today) / total) * 100)));
  }
  const compDays = compDate ? daysBetween(today, compDate) : null;

  return (
    <div data-mode={mode} className="board-root min-h-screen transition-colors duration-300 min-[1100px]:flex min-[1100px]:h-screen min-[1100px]:flex-col min-[1100px]:overflow-hidden" style={{ padding: "24px 28px" }}>
      {/* Header：時間靠最左，隊名居次 */}
      <header className="flex shrink-0 items-end justify-between gap-x-6 gap-y-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="b-eyebrow">ROV Mission Control</span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--b-green)]" />
              <span className="text-[13px] italic text-[var(--b-green)]">LIVE</span>
            </span>
          </div>
          <h1 className="mt-1 text-[60px] leading-tight text-[var(--b-text)]">
            {data.teamName}
            <span className="italic text-[var(--b-text-3)]"> Overview</span>
          </h1>
        </div>
        <div className="text-right leading-none">
          <div className="text-[64px] text-[var(--b-text)]">
            <FlipClock text={`${hh}:${mm}`} />
            <span className="text-[28px] italic text-[var(--b-text-3)]">
              :<FlipDigit char={ss[0]} />
              {ss[1] ? <FlipDigit char={ss[1]} /> : null}
            </span>
          </div>
          <div className="mt-1 text-[15px] text-[var(--b-text-2)]">{longDate}</div>
        </div>
      </header>

      {/* 主體：左＝兩張濃縮卡＋滿版月曆；右＝Active tasks 頂到上方 */}
      <div className="mt-6 grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:overflow-hidden">
        {/* 左欄 */}
        <div className="flex min-h-0 flex-col gap-4 lg:overflow-hidden">
          <div className="grid shrink-0 grid-cols-2 gap-4">
            <div className="b-card p-4">
              <span className="b-eyebrow">Days to competition</span>
              <div className="mt-1 text-[42px] leading-none tabular-nums text-[var(--b-text)]">
                {compDays ?? "—"}
                <span className="text-[16px] italic text-[var(--b-text-3)]"> days</span>
              </div>
              <div className="mt-2 h-[3px] rounded-full bg-[var(--b-surface-2)]">
                <div className="h-full rounded-full bg-[var(--b-accent)]" style={{ width: `${seasonPct}%` }} />
              </div>
              <p className="mt-2 text-[12.5px] text-[var(--b-text-3)]">
                Season start · 1 Sep {seasonStartYear}
                <span className="ml-1 italic text-[var(--b-text-2)]">{seasonPct}% elapsed</span>
              </p>
            </div>

            <div className="b-card p-4">
              <span className="b-eyebrow">Next water test</span>
              {nextWater ? (
                <>
                  <div className="mt-1 text-[42px] leading-none text-[var(--b-text)]">
                    {Number(nextWater.date.slice(8, 10))} {MONTHS_SHORT[Number(nextWater.date.slice(5, 7)) - 1]}
                  </div>
                  <p className="mt-2 text-[12.5px] text-[var(--b-text-3)]">
                    {weekdayShort(nextWater.date)}
                    <span className="ml-2 italic text-[var(--b-text-2)]">
                      In {daysBetween(today, nextWater.date)} day{daysBetween(today, nextWater.date) === 1 ? "" : "s"}
                    </span>
                  </p>
                </>
              ) : (
                <p className="mt-3 text-[15.5px] text-[var(--b-text-3)]">Not scheduled</p>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 pointer-coarse:flex-none">
            <MonthCalendar events={data.events} tasks={data.tasksDue} today={today} />
          </div>
        </div>

        {/* 右欄：Active tasks 佔滿 */}
        <section className="b-card flex min-h-0 flex-col p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[26px] leading-tight text-[var(--b-text)]">Active tasks</h2>
            <div className="b-seg">
              <button aria-pressed={sortBy === "due"} onClick={() => setSortBy("due")}>
                <span className="px-1 text-[12.5px]">By due date</span>
              </button>
              <button aria-pressed={sortBy === "progress"} onClick={() => setSortBy("progress")}>
                <span className="px-1 text-[12.5px]">By progress</span>
              </button>
            </div>
          </div>

          <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {taskCards.length === 0 && (
              <p className="py-10 text-center text-[15.5px] text-[var(--b-text-3)]">No active tasks</p>
            )}
            <table className="board-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th className="color-cell">Status</th>
                  <th>Due</th>
                  <th>Progress</th>
                </tr>
              </thead>
              <tbody>
                {taskCards.map((c) => {
                  const endDays = daysBetween(today, c.end_date);
                  const color = endDays < 0 ? "#df2f4a" : endDays <= 3 ? "#fdab3d" : "#00c875";
                  const label = endDays < 0 ? "Overdue" : endDays === 0 ? "Due today" : endDays <= 3 ? "Due soon" : "On track";
                  return (
                    <tr key={c.id}>
                      <td>{fixTitle(c.title)}</td>
                      <td className="color-cell">
                        <span className="flex h-9 items-center justify-center text-sm text-white" style={{ background: color }}>{label}</span>
                      </td>
                      <td>{fmtDayMon(c.end_date)}</td>
                      <td>{c.done}/{c.total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 底部：主題切換＋全屏（縮小、不影響佈局） */}
      <footer className="flex shrink-0 items-center justify-end gap-2 pt-3">
        <ThemeSeg mode={mode} setMode={setMode} />
        <FullscreenButton />
      </footer>
    </div>
  );
}
