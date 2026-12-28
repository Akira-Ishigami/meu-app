"use client";

import { useEffect, useRef, type ReactNode } from "react";

const BAR = 56;
const GAP = 10;

const all = (root: HTMLElement, name: string) => [...root.querySelectorAll<HTMLElement>(`[${name}]`)];

/**
 * Topo que encolhe ao rolar e fica preso como uma faixa fina.
 * Dentro dele: data-pin="20" vai para a faixa, em fila, com 20px de letra;
 * data-keep fica à direita da faixa, no mesmo tamanho; data-fade some.
 */
export function ShrinkHeader({ className = "", children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = ref.current!;
    let update = () => {};

    const measure = () => {
      // O aviso de tamanho pode chegar depois que a tela já foi trocada.
      if (!header.isConnected) return;
      const travel = Math.max(header.offsetHeight - BAR, 0);
      header.style.setProperty("--travel", `${travel}px`);
      // Mede o ponto em que a faixa prende: o lugar natural do topo, sem o deslocamento do sticky.
      const start = header.parentElement!.getBoundingClientRect().top + scrollY + travel;
      const inset = parseFloat(getComputedStyle(header, "::before").height) || 0;
      const distance = Math.max(start - inset, 1);
      const left = parseFloat(getComputedStyle(header).paddingLeft);
      const right = header.offsetWidth - left;

      const keep = all(header, "data-keep");
      const room = Math.min(right, ...keep.map((e) => e.offsetLeft - GAP)) - left;
      const pins = all(header, "data-pin").map((e) => ({ e, scale: Number(e.dataset.pin) / parseFloat(getComputedStyle(e).fontSize) }));
      const needed = pins.reduce((n, { e, scale }) => n + e.offsetWidth * scale, GAP * (pins.length - 1));
      const fit = Math.min(1, room / needed);
      let next = left;
      const moves = pins.map(({ e, scale }) => {
        const s = Math.min(scale * fit, 1);
        const move = { e, s, x: next - e.offsetLeft, y: travel + (BAR - e.offsetHeight * s) / 2 - e.offsetTop };
        next += e.offsetWidth * s + GAP;
        return move;
      });
      const kept = keep.map((e) => ({ e, s: 1, x: 0, y: travel + (BAR - e.offsetHeight) / 2 - e.offsetTop }));
      const fades = all(header, "data-fade");

      update = () => {
        const p = Math.min(Math.max(scrollY / distance, 0), 1);
        // Encolhe mais rápido do que sobe, para uma parte não passar por cima da outra.
        const q = 1 - (1 - p) ** 2;
        for (const { e, s, x, y } of [...moves, ...kept]) e.style.transform = p ? `translate(${x * q}px, ${y * p}px) scale(${1 + (s - 1) * q})` : "";
        for (const e of fades) e.style.opacity = String(Math.max(1 - p * 2.5, 0));
        header.dataset.stuck = String(p === 1);
      };
      update();
    };

    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => update());
    };
    const observer = new ResizeObserver(measure);
    [header, ...all(header, "data-pin"), ...all(header, "data-keep")].forEach((e) => observer.observe(e));
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeEventListener("scroll", onScroll);
    };
  }, []);

  return <header ref={ref} className={`shrink-header ${className}`}>{children}</header>;
}
