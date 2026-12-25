import type { ReactNode } from "react";

export function BoardHeader({
  title,
  stackActions = false,
  actionClassName = "",
  subtitle,
  views,
  filters,
  action,
}: {
  title: string;
  stackActions?: boolean;
  actionClassName?: string;
  subtitle?: ReactNode;
  views?: ReactNode;
  filters?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 max-sm:mb-3">
      <div className="flex flex-wrap items-end gap-3 max-sm:items-center max-sm:gap-x-2 max-sm:gap-y-1.5">
        <h1 className="board-title text-foreground">{title}</h1>
        {subtitle ? <p className="pb-1 text-sm text-muted-foreground max-sm:order-last max-sm:w-full max-sm:pb-0 max-sm:text-[13px]">{subtitle}</p> : null}
        {action ? (
          <div
            data-stacked={stackActions}
            className={`board-actions ml-auto flex flex-wrap items-center gap-2 ${stackActions ? "max-sm:order-last max-sm:mt-1 max-sm:w-full" : ""} ${actionClassName}`}
          >
            {action}
          </div>
        ) : null}
      </div>
      {views}
      {filters ? <div className="flex flex-wrap items-center gap-2">{filters}</div> : null}
    </div>
  );
}
