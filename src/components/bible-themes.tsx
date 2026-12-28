import Link from "next/link";
import { THEME_GROUPS, THEMES } from "@/data/temas";

// As mais procuradas ficam à mão; as outras abrem em "Mais palavras".
const FIRST = ["ansiedade", "fe", "amor", "medo", "esperanca", "perdao", "familia"];

function Chip({ slug, name, current }: { slug: string; name: string; current?: string }) {
  const active = slug === current;
  return (
    <Link href={`/biblia?tema=${slug}`} aria-current={active ? "true" : undefined}
      className={`press inline-flex min-h-11 items-center rounded-full border px-4 ${active ? "border-accent bg-accent font-medium text-ground" : "border-line hover:border-soft"}`}>
      {name}
    </Link>
  );
}

/** Palavras-chave para buscar na Bíblia com um toque. */
export function BibleThemes({ current }: { current?: string }) {
  // A palavra escolhida em "Mais palavras" sobe para a frente, para continuar à vista.
  const first = [...new Set([...(current && !FIRST.includes(current) ? [current] : []), ...FIRST])].flatMap((slug) => THEMES.find((t) => t.slug === slug) ?? []);
  return (
    <nav aria-label="Palavras-chave" className="mb-6">
      <div className="flex flex-wrap gap-2">{first.map((t) => <Chip key={t.slug} {...t} current={current} />)}</div>
      <details key={current} className="group mt-1">
        <summary className="inline-flex min-h-11 items-center text-soft hover:text-ink"><span className="group-open:hidden">Mais palavras</span><span className="hidden group-open:inline">Menos palavras</span></summary>
        <div className="grid gap-5 pt-1 pb-2">
          {THEME_GROUPS.map(({ title, themes }) => (
            <section key={title}>
              <h2 className="mb-2 text-sm text-soft">{title}</h2>
              <div className="flex flex-wrap gap-2">{themes.map((t) => <Chip key={t.slug} {...t} current={current} />)}</div>
            </section>
          ))}
        </div>
      </details>
    </nav>
  );
}
