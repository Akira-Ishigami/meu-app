"use client";

import { useEffect } from "react";

const COLORS = ["var(--color-accent)", "var(--color-kind-birthday)", "var(--color-kind-event)", "var(--color-kind-bill)", "var(--color-kind-holiday)"];
const KEY = "meu-dia-festa";

/** Confete em dia de feriado, aniversário ou evento, uma vez por dia. */
export function Celebrate({ day }: { day: string }) {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || localStorage.getItem(KEY) === day) return;
    // A abertura do app cobre a tela no começo.
    const timer = setTimeout(() => {
      localStorage.setItem(KEY, day);
      for (let i = 0; i < 36; i++) {
        const piece = document.createElement("span");
        piece.ariaHidden = "true";
        piece.style.cssText = `position:fixed;top:-1rem;left:${Math.random() * 100}%;width:.5rem;height:.8rem;border-radius:2px;background:${COLORS[i % COLORS.length]};pointer-events:none;z-index:40`;
        document.body.append(piece);
        piece.animate(
          [{ transform: "none", opacity: 1 }, { transform: `translate(${Math.random() * 8 - 4}rem, 105vh) rotate(${Math.random() * 900}deg)`, opacity: 0.6 }],
          { duration: 1600 + Math.random() * 1200, delay: Math.random() * 500, easing: "cubic-bezier(.3,.4,.6,1)", fill: "backwards" },
        ).finished.catch(() => {}).then(() => piece.remove());
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [day]);
  return null;
}
