"use client";

import { useEffect } from "react";

/** Uma onda sai do ponto tocado em qualquer botão, link ou marcação do app. */
export function TapEffects() {
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const target = (event.target as Element).closest?.("button, a, summary, [role=checkbox], label:has(input[type=checkbox])");
      if (!target || target.matches(":disabled, .rest-screen") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const wave = document.createElement("span");
      wave.className = "tap-wave";
      wave.ariaHidden = "true";
      wave.style.left = `${event.clientX}px`;
      wave.style.top = `${event.clientY}px`;
      // Um formulário aberto fica acima de tudo, então a onda precisa nascer dentro dele.
      (target.closest("dialog") ?? document.body).append(wave);
      wave.animate(
        [{ transform: "translate(-50%, -50%) scale(.2)", opacity: 0.45 }, { transform: "translate(-50%, -50%) scale(1)", opacity: 0 }],
        { duration: 480, easing: "cubic-bezier(.2,.8,.3,1)" },
      ).finished.catch(() => {}).then(() => wave.remove());
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
