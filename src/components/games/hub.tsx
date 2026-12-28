"use client";

import Link from "next/link";
import { GENIUS, JOGO_2048, LUZES, SENHA, useSaved } from "./saved";

const DOTS = "grid size-20 shrink-0 gap-1.5 rounded-2xl bg-ground p-3";

export function GamesHub() {
  const [genius] = useSaved("genius", GENIUS);
  const [senha] = useSaved("senha", SENHA);
  const [luzes] = useSaved("luzes", LUZES);
  const [jogo] = useSaved("2048", JOGO_2048);
  const games = [
    { href: "/jogos/genius", title: "Genius", hint: "Repita a sequência de cores", mark: genius.best ? `Recorde: ${genius.best}` : "Memória",
      art: <span className={`${DOTS} grid-cols-2`}>{["#4ade80", "#ff6b6b", "#ffe066", "#6ea8ff"].map((c) => <i key={c} className="rounded-md" style={{ background: c }} />)}</span> },
    { href: "/jogos/senha", title: "Senha", hint: "Descubra as 4 cores escondidas", mark: senha.wins ? `${senha.wins} ${senha.wins === 1 ? "vitória" : "vitórias"}` : "Lógica",
      art: <span className={`${DOTS} grid-cols-2 place-items-center`}>{["#e5484d", "#6ea8ff", "#f5d547"].map((c) => <i key={c} className="size-5.5 rounded-full" style={{ background: c }} />)}<i className="size-5.5 rounded-full border-2 border-dashed border-soft" /></span> },
    { href: "/jogos/luzes", title: "Luzes", hint: "Apague tudo com poucos toques", mark: luzes.lights ? `Nível ${luzes.level}` : "Lógica",
      art: <span className={`${DOTS} grid-cols-3`}>{[0, 1, 0, 1, 1, 1, 0, 1, 0].map((on, i) => <i key={i} className={`rounded-sm ${on ? "bg-accent" : "bg-raised"}`} />)}</span> },
    { href: "/jogos/2048", title: "2048", hint: "Junte os números iguais", mark: jogo.best ? `Recorde: ${jogo.best.toLocaleString("pt-BR")}` : "Números",
      art: <span className={`${DOTS} grid-cols-2`}>{[[2, "#3a3d3a"], [8, "#7a5a26"], [32, "#b5651d"], [64, "#c4512a"]].map(([n, c]) => <i key={n} className="grid place-items-center rounded-md font-display text-xs font-semibold not-italic" style={{ background: String(c) }}>{n}</i>)}</span> },
  ];
  return (
    <ul className="rise grid gap-3">
      {games.map((g) => (
        <li key={g.href}>
          <Link href={g.href} className="press flex items-center gap-4 rounded-2xl bg-surface p-3">
            <span aria-hidden>{g.art}</span>
            <span className="min-w-0"><span className="block font-display text-xl font-semibold">{g.title}</span><span className="block text-soft">{g.hint}</span><span className="block text-sm text-accent">{g.mark}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
