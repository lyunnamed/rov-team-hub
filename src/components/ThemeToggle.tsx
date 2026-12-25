"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** 明暗模式切換：跟隨 localStorage（rov_theme），切換即時生效並持久化 */
export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const theme = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.dataset.theme ?? "dark",
    () => "dark",
  );

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.style.colorScheme = next;
    try {
      localStorage.setItem("rov_theme", next);
    } catch {
      /* 忽略 */
    }
  }

  const label = theme === "light" ? t("切換深色模式") : t("切換淺色模式");

  return (
    <Button
      type="button"
      variant="ghost"
      size={compact ? "icon" : "default"}
      onClick={toggle}
      title={label}
      aria-label={label}
      className="text-[#676879]"
    >
      {theme === "light" ? t("深色") : t("淺色")}
    </Button>
  );
}
