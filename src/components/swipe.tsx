"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Act } from "@/lib/offline/act";
import { run } from "@/lib/offline/outbox";
import type { ActionResult } from "@/lib/types";

type Side = { label: string; run: () => Promise<ActionResult | void> | void };

const START = 10;
const TRIGGER = 84;

export const vibrate = (ms: number) => navigator.vibrate?.(ms);

/**
 * Deslizar para o lado executa uma ação. É um atalho: tudo que ele faz também tem botão na tela.
 * A posição vai direto no estilo, sem renderizar a cada movimento do dedo.
 */
export function Swipe({ right, left, leave, className = "", children }: {
  right?: Side;
  left?: Side;
  /** O item sai da tela em vez de voltar ao lugar. */
  leave?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);
  const hints = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const moved = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const place = (dx: number, animate: boolean) => {
    if (!content.current || !hints.current) return;
    content.current.style.transition = animate ? "transform 220ms cubic-bezier(.2,.9,.3,1)" : "none";
    content.current.style.transform = dx ? `translateX(${dx}px)` : "";
    hints.current.dataset.side = dx > 0 ? "right" : dx < 0 ? "left" : "";
    hints.current.dataset.ready = String(Math.abs(dx) >= TRIGGER);
  };

  const down = (event: PointerEvent) => {
    moved.current = false;
    const target = event.target as Element;
    // O formulário aberto dentro da linha também entrega eventos aqui.
    if (busy || event.button !== 0 || target.closest("dialog, select")) return;
    // No toque, a folha do caderno vira mesmo com o dedo sobre o texto, desde que ele não esteja sendo editado.
    const field = target.closest("input, textarea");
    if (field && (event.pointerType === "mouse" || field === document.activeElement)) return;
    drag.current = { x: event.clientX, y: event.clientY, dx: 0, active: false };
  };

  const move = (event: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    if (!d.active) {
      if (Math.abs(event.clientY - d.y) > START) return void (drag.current = null);
      if (Math.abs(dx) < START) return;
      d.active = moved.current = true;
      content.current?.setPointerCapture(event.pointerId);
    }
    const before = Math.abs(d.dx) >= TRIGGER;
    // Sem ação daquele lado, oferece resistência.
    d.dx = (dx > 0 ? right : left) ? dx : dx / 6;
    if (!before && Math.abs(d.dx) >= TRIGGER) vibrate(8);
    place(d.dx, false);
  };

  const up = async (event: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const side = d.dx > 0 ? right : left;
    if (event.type === "pointercancel" || !side || Math.abs(d.dx) < TRIGGER) return place(0, true);
    vibrate(18);
    setError(undefined);
    if (leave) {
      place(Math.sign(d.dx) * window.innerWidth, true);
      await new Promise((resolve) => setTimeout(resolve, 180));
    } else place(0, true);
    setBusy(true);
    const result = await Promise.resolve(side.run()).catch(() => ({ error: "Não foi possível salvar. Tente de novo." }));
    setBusy(false);
    if (result?.error) setError(result.error);
    place(0, true);
  };

  return (
    <div className={`relative ${className}`}>
      <div ref={hints} aria-hidden className="swipe-hints">
        <span>{right?.label}</span>
        <span>{left?.label}</span>
      </div>
      <div ref={content} className={`swipe-content ${busy && !leave ? "opacity-50" : ""}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if (!moved.current) return;
          moved.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}>
        {children}
      </div>
      {error && <p role="alert" className="pb-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Linha de lista: deslizar para a direita conclui; para a esquerda, quando existe, adia. */
export function SwipeRow({ right, left, children }: {
  right?: { label: string; action: Act; done: boolean };
  left?: { label: string; action: Act };
  children: ReactNode;
}) {
  return (
    <Swipe right={right && { label: right.label, run: () => run(right.action, right.done) }} left={left && { label: left.label, run: () => run(left.action) }}>
      {children}
    </Swipe>
  );
}

/** Deslizar muda de mês, semana, capítulo ou folha. Com `top`, a nova tela começa do início. */
export function SwipeNav({ previous, next, top = false, children }: { previous: string | null; next: string | null; top?: boolean; children: ReactNode }) {
  const router = useRouter();
  const side = (href: string | null) => (href ? { label: "", run: () => router.push(href, { scroll: top }) } : undefined);
  return <Swipe right={side(previous)} left={side(next)}>{children}</Swipe>;
}
