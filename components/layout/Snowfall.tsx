"use client";

import { useEffect, useState } from "react";

// Yangi yil pasxalkasi: yuqori qismda yengil qor yog'ishi.
// Faqat CSS transform/opacity animatsiyasi (GPU kompozitor) — har kadrda JS ishlamaydi,
// server bilan aloqa yo'q, pointer-events: none — sichqoncha/klaviaturaga ta'sir qilmaydi.

const FLAKE_COUNT = 26;
const STORAGE_KEY = "printgoo_snow";

// 1-dekabrdan 14-yanvargacha faol
function isSeason(d: Date) {
  const m = d.getMonth();
  return m === 11 || (m === 0 && d.getDate() <= 14);
}

type Flake = { left: number; size: number; duration: number; delay: number; drift: number; opacity: number };

function makeFlakes(): Flake[] {
  return Array.from({ length: FLAKE_COUNT }, () => {
    const duration = 7 + Math.random() * 8;
    return {
      left: Math.random() * 100,
      size: 2 + Math.random() * 3.5,
      duration,
      delay: -Math.random() * duration,
      drift: (Math.random() - 0.5) * 60,
      opacity: 0.45 + Math.random() * 0.45,
    };
  });
}

export function Snowfall() {
  const [flakes, setFlakes] = useState<Flake[] | null>(null);

  useEffect(() => {
    if (!isSeason(new Date())) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (localStorage.getItem(STORAGE_KEY) === "off") return;
    } catch {}
    setFlakes(makeFlakes());
  }, []);

  if (!flakes) return null;

  return (
    <div aria-hidden className="pg-snow">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="pg-snow-flake"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--pg-drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
