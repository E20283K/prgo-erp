"use client";

import { useEffect, useState } from "react";
import { useDocumentTab } from "@/components/layout/TabContentWrapper";

/**
 * View state of registry tabs (search, filters, sort, view mode), kept per tab id.
 * A registry tab is replaced when another menu item is opened, so its grid unmounts;
 * this memory lets the grid come back as the user left it. Lives until reload or logout.
 */
const memory = new Map<string, unknown>();

export function clearRegistryState() {
  memory.clear();
}

/** `useState` that survives the registry tab being replaced and reopened. Outside a tab it is plain `useState`. */
export function useRegistryState<T>(name: string, initial: T | (() => T)) {
  const tabId = useDocumentTab()?.tabId;
  const key = tabId ? `${tabId}:${name}` : null;

  const state = useState<T>(() => {
    if (key && memory.has(key)) return memory.get(key) as T;
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });

  const value = state[0];
  useEffect(() => {
    if (key) memory.set(key, value);
  }, [key, value]);

  return state;
}
