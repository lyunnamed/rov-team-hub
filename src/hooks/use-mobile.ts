"use client"

import { useSyncExternalStore } from "react"
import { mediaStore } from "@/lib/useMobileLayout"

const mobile = mediaStore("(max-width: 767px)")

export function useIsMobile() {
  return useSyncExternalStore(mobile.subscribe, mobile.read, () => false)
}
