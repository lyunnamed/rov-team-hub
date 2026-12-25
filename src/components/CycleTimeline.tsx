"use client";

import { daysBetween, fmtMD, addDaysStr } from "@/lib/date";
import { useI18n } from "@/lib/i18n";
import { cycleStatus } from "@/lib/ui";
import type { Cycle } from "@/lib/types";

const TRACKED = ["active", "approved", "late", "pending_teacher", "pending_leader"];

const BAR_CLS: Record<string, string> = {
  active: "bg-primary",
  approved: "bg-emerald-500",
  late: "bg-orange-400",
  pending_teacher: "bg-amber-200",
  pending_leader: "bg-amber-100",
};

/** 專案時間軸：所有成員可見，長條位置＝專案起訖；多個專案並行是正常運作模式 */
export default function CycleTimeline({ cycles, today, bare = false }: { cycles: Cycle[]; today: string; /** Inside a dashboard widget: no card or heading. */ bare?: boolean }) {
  const { t } = useI18n();
  const shown = cycles.filter((c) => TRACKED.includes(c.status));
  if (shown.length === 0) {
    return bare ? <p className="flex h-full items-center justify-center text-sm text-muted-foreground">{t("目前沒有進行中的專案")}</p> : null;
  }

  const minStart = shown.reduce((m, c) => (c.start_date < m ? c.start_date : m), shown[0].start_date);
  const maxEnd = shown.reduce((m, c) => (c.end_date > m ? c.end_date : m), shown[0].end_date);
  const total = Math.max(1, daysBetween(minStart, maxEnd));
  const pos = (d: string) => Math.max(0, Math.min(100, (daysBetween(minStart, d) / total) * 100));
  const todayPos = today >= minStart && today <= maxEnd ? pos(today) : null;

  // 日期格度：跨度內自動選 7 / 14 / 30 天刻度
  const step = total <= 35 ? 7 : total <= 100 ? 14 : Math.max(30, Math.ceil(total / 7));
  const ticks: string[] = [];
  for (let d = minStart; daysBetween(minStart, d) <= total; d = addDaysStr(d, step)) {
    ticks.push(d);
  }

  return (
    <div className={bare ? "" : "rounded-xl border border-hairline bg-surface-1 p-5"}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        {!bare && <h2 className="font-bold">{t("專案時間軸")}</h2>}
        <span className="text-xs text-ink-tertiary">
          {fmtMD(minStart)} ~ {fmtMD(maxEnd)}
          <span className="ml-2 text-[var(--c-red)]">│ {t("今天")} {fmtMD(today)}</span>
        </span>
      </div>
      {!bare && (
        <p className="mb-3 text-xs text-ink-tertiary">
          {t("每個長條＝一個專案的起訖；多個專案同時並行沒有問題")}
        </p>
      )}
      <div className="flex gap-2">
        {/* 左側名稱欄 */}
        <div className="w-[34%] max-w-32 shrink-0">
          <div className="h-5" />
          <div className="space-y-2">
            {shown.map((c) => (
              <div key={c.id} className="flex h-6 items-center">
                <span className="w-full truncate text-xs text-ink-muted" title={c.title}>
                  {c.title}
                </span>
              </div>
            ))}
          </div>
        </div>
        {/* 右側刻度＋長條區（格線與今日線貫穿全部列） */}
        <div className="@container relative min-w-0 flex-1">
          <div className="relative h-5 overflow-hidden">
            {ticks.map((d) => (
              <span
                key={d}
                className="absolute top-0 hidden -translate-x-1/2 text-[10px] text-ink-tertiary odd:block @xs:block"
                style={{ left: `clamp(16px, ${pos(d)}%, 100% - 16px)` }}
              >
                {fmtMD(d)}
              </span>
            ))}
          </div>
          <div className="relative">
            {ticks.map((d) => (
              <div
                key={"g" + d}
                className="absolute inset-y-0 w-px bg-hairline/60"
                style={{ left: `${pos(d)}%` }}
              />
            ))}
            {todayPos !== null && (
              <div
                className="absolute inset-y-0 z-10 w-px bg-[var(--c-red)]"
                style={{ left: `${todayPos}%` }}
              />
            )}
            <div className="space-y-2">
              {shown.map((c) => {
                const left = pos(c.start_date);
                const width = Math.max(2, pos(c.end_date) - left);
                return (
                  <div key={c.id} className="relative h-6">
                    <div
                      className={`absolute top-0.5 flex h-5 items-center justify-center overflow-hidden rounded px-1 text-[10px] font-medium ${
                        c.status === "active"
                          ? "bg-primary text-white"
                          : `text-slate-950 ${BAR_CLS[c.status] ?? "bg-ink-subtle"}`
                      }`}
                      style={{ left: `${left}%`, width: `${Math.max(3, width)}%` }}
                      title={`${c.title}（${cycleStatus(c.status).label}）`}
                    >
                      {cycleStatus(c.status).label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
