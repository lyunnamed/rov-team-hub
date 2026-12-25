"use client";

import { useSyncExternalStore } from "react";

// Match the compact row styles in globals.css, including landscape phones and touch tablets.
const compact = "(max-width: 767px), (pointer: coarse) and (max-width: 1440px), (pointer: coarse) and (max-height: 500px)";
const finePointer = "(hover: hover) and (pointer: fine)";

export function mediaStore(query: string) {
  return {
    subscribe(callback: () => void) {
      const media = window.matchMedia(query);
      media.addEventListener("change", callback);
      return () => media.removeEventListener("change", callback);
    },
    read: () => window.matchMedia(query).matches,
  };
}

const small = mediaStore(compact);
const mouse = mediaStore(finePointer);
const server = () => false;

export function useMobileLayout() {
  return useSyncExternalStore(small.subscribe, small.read, server);
}

export function useMouseDrag() {
  return useSyncExternalStore(mouse.subscribe, mouse.read, server);
}
