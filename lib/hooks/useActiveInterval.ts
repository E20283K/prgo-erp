"use client";

import { useEffect, useRef } from "react";
import { useDocumentTab } from "@/components/layout/TabContentWrapper";

/**
 * setInterval, lekin faqat foydalanuvchi uni ko'ra olganda ishlaydi: workspace tabi faol va
 * brauzer oynasi ko'rinib turgan bo'lsa. Ochiq qolgan, lekin yashirin tablar fon so'rovlari va
 * qayta renderlarni to'xtatadi. Qayta ko'ringanda `fn` darhol bir marta chaqiriladi.
 */
export function useActiveInterval(fn: () => void, ms: number, enabled = true) {
  const tab = useDocumentTab();
  const tabActive = tab ? tab.isActive : true;
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const pausedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !tabActive) return;

    let id: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      if (id === undefined) id = setInterval(() => fnRef.current(), ms);
    };
    const stop = () => {
      if (id !== undefined) {
        clearInterval(id);
        id = undefined;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fnRef.current();
        start();
      } else {
        stop();
      }
    };

    if (pausedRef.current) {
      pausedRef.current = false;
      fnRef.current();
    }
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      pausedRef.current = true;
    };
  }, [enabled, tabActive, ms]);
}
