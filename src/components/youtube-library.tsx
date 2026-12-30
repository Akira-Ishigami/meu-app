"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { formatRelative, nowLocal } from "@/lib/dates";
import { playSong, usePlayer } from "@/lib/player";
import { clipSong, type Shelf, type YouTubeItem, type YouTubePage } from "@/lib/youtube";
import { clock } from "@/lib/music";
import { byDay, clipOf, lastUnfinished, resumeAt, syncSeen, useSeen } from "@/lib/youtube-history";
import { ClipRow } from "./clip-row";
import { Cover } from "./music";

const TABS = { playlists: "Playlists", curtidos: "Curtidos", inscricoes: "Inscrições", historico: "Histórico" } as const;
type Tab = keyof typeof TABS;
type Open = { shelf: "lista" | "canal"; item: YouTubeItem };

class Ended extends Error {}
async function read(shelf: Shelf, id = "", page = ""): Promise<YouTubePage> {
  const response = await fetch(`/api/youtube/dados?${new URLSearchParams({ ver: shelf, [shelf === "busca" ? "q" : "id"]: id, pagina: page })}`).catch(() => { throw new Error("Sem internet para falar com o YouTube."); });
  const data = await response.json().catch(() => null);
  if (data?.ended) throw new Ended(data.error);
  if (!response.ok || !data) throw new Error(data?.error ?? "O YouTube não respondeu. Tente de novo.");
  return data;
}
// Voltar à tela mostra na hora o que já veio, e atualiza por trás.
const kept = new Map<string, YouTubePage>();

/** Uma estante, com as páginas seguintes por pedido. */
function useShelf(shelf: Shelf, id = "") {
  const key = `${shelf} ${id}`;
  const router = useRouter();
  const [data, setData] = useState(() => kept.get(key));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let gone = false;
    read(shelf, id).then((page) => { kept.set(key, page); if (!gone) setData(page); })
      .catch((e) => { if (gone) return; setError(e.message); if (e instanceof Ended) { kept.clear(); router.refresh(); } });
    return () => { gone = true; };
  }, [shelf, id, key, router]);
  async function more() {
    setLoading(true);
    setError("");
    try {
      const page = await read(shelf, id, data!.next);
      setData((old) => ({ ...old!, items: [...old!.items, ...page.items], next: page.next }));
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }
  const foot = (
    <>
      {error && <p role="alert" className="py-4 text-danger">{error}</p>}
      {!data ? !error && <p className="py-6 text-soft">Carregando...</p> : !data.items.length && !data.lists?.length && !data.channels?.length && !data.next && !error && <p className="py-6 text-soft">Nada por aqui.</p>}
      {data?.next && <button type="button" disabled={loading} onClick={more} className="btn mt-5 border border-line">{loading ? "Carregando..." : "Mostrar mais"}</button>}
    </>
  );
  return { items: data?.items ?? [], lists: data?.lists ?? [], channels: data?.channels ?? [], foot };
}

const play = (clips: YouTubeItem[], at: number) => playSong(clipSong(clips, at), false);

function Clips({ clips }: { clips: YouTubeItem[] }) {
  const { embed, playing } = usePlayer();
  return (
    <ul className="grid gap-1 lg:grid-cols-2 lg:gap-x-8">
      {clips.map((c, i) => <li key={c.id + i}><ClipRow clip={c} on={embed !== null && playing === c.id} onClick={() => play(clips, i)} /></li>)}
    </ul>
  );
}

const PlayAll = ({ clips }: { clips: YouTubeItem[] }) => clips.length > 0 && (
  <div className="mb-4 flex gap-2">
    <button type="button" onClick={() => play(clips, 0)} className="btn btn-accent press min-h-12 px-6">Tocar tudo</button>
    <button type="button" onClick={() => play([...clips].map((c) => [Math.random(), c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c), 0)} className="btn press min-h-12 border border-line px-5">Aleatório</button>
  </div>
);

function OpenShelf({ shelf, item }: Open) {
  const { items, foot } = useShelf(shelf, item.id);
  return (
    <div>
      <button type="button" onClick={() => history.back()} className="btn btn-quiet -ml-3 min-h-11 px-3">Voltar</button>
      <h2 className="mt-2 font-display text-3xl font-semibold text-balance break-words">{item.title}</h2>
      <p className="mt-1 mb-4 text-soft">{shelf === "canal" ? "Vídeos mais recentes" : item.note}</p>
      <PlayAll clips={items} />
      <Clips clips={items} />
      {foot}
    </div>
  );
}

function Cards({ items, channels, onOpen }: { items: YouTubeItem[]; channels: boolean; onOpen: (open: Open) => void }) {
  return (
    <ul className={channels ? "grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6" : "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4"}>
      {items.map((item) => (
        <li key={item.id}>
          <button type="button" onClick={() => onOpen({ shelf: channels ? "canal" : "lista", item })} className={`press block w-full ${channels ? "text-center" : "text-left"}`}>
            <Cover src={item.cover} className={channels ? "mx-auto aspect-square w-full max-w-28 rounded-full" : "aspect-video w-full rounded-xl"} />
            <span className="mt-2 line-clamp-2 leading-snug break-words">{item.title}</span>
            {!channels && <span className="block truncate text-sm text-soft">{item.note}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Results({ query, onOpen }: { query: string; onOpen: (open: Open) => void }) {
  const { items, lists, channels, foot } = useShelf("busca", query);
  return (
    <>
      {channels.length > 0 && <div className="mb-6"><Cards items={channels.slice(0, 3)} channels onOpen={onOpen} /></div>}
      <Clips clips={items} />
      {foot}
      {lists.length > 0 && <><h2 className="mt-8 mb-3 font-display text-xl font-semibold">Playlists</h2><Cards items={lists} channels={false} onOpen={onOpen} /></>}
    </>
  );
}

/** O último vídeo que ficou pela metade, neste ou em outro aparelho, com a fila que vinha depois. */
export function YouTubeContinue() {
  const { embed } = usePlayer();
  const last = lastUnfinished(useSeen());
  useEffect(() => {
    const sync = () => { if (document.visibilityState === "visible") void syncSeen(); };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  if (!last || embed?.source === "youtube") return null;
  const clip = clipOf(last);
  return (
    <section className="mb-6 rounded-2xl bg-surface px-4 pt-3 pb-2">
      <h2 className="font-medium">Continuar de onde parou</h2>
      <ClipRow clip={{ ...clip, note: `Parou em ${clock(resumeAt(last, true) * 1000)}` }} onClick={() => playSong({ ...clipSong([clip, ...(last.queue ?? [])], 0), resume: true }, false)} />
    </section>
  );
}

/** O que tocou pelo app, separado por dia. */
function History() {
  const days = byDay(useSeen());
  const today = nowLocal().date;
  return (
    <>
      {days.map(({ day, clips }) => (
        <section key={day} className="mb-6">
          <h2 className="mb-1 font-display text-xl font-semibold first-letter:uppercase">{formatRelative(day, today)}</h2>
          <Clips clips={clips.map(clipOf)} />
        </section>
      ))}
      <p className="text-sm text-soft">{days.length ? "" : "Os vídeos que você tocar aqui vão aparecer nesta lista. "}Só entra o que toca pelo Meu Dia, em qualquer aparelho seu: o YouTube não libera o histórico da conta para outros apps.</p>
    </>
  );
}

function TabView({ tab, onOpen }: { tab: Exclude<Tab, "historico">; onOpen: (open: Open) => void }) {
  const { items, foot } = useShelf(tab);
  if (tab === "curtidos") return <><PlayAll clips={items} /><Clips clips={items} />{foot}</>;
  const channels = tab === "inscricoes";
  return (
    <>
      <Cards items={items} channels={channels} onOpen={onOpen} />
      {foot}
    </>
  );
}
/** O que está na tela. Vai para o histórico: o gesto de voltar fecha a playlist e volta à busca, sem sair da Música. */
type View = { query?: string; open?: Open };
const RECENT = "meu-dia-youtube-buscas";
const recentSearches = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) ?? "[]"); } catch { return []; } };

export function YouTubeLibrary() {
  const [tab, setTab] = useState<Tab>("playlists");
  const [{ query, open }, setView] = useState<View>({});
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    const back = (e: PopStateEvent) => setView((e.state as { youtube?: View } | null)?.youtube ?? {});
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  function go(view: View) {
    history.pushState({ ...history.state, youtube: view }, "");
    setView(view);
    scrollTo(0, 0);
  }
  function find(text: string) {
    const clean = text.replace(/\s+/g, " ").trim().slice(0, 100);
    if (!clean) return;
    localStorage.setItem(RECENT, JSON.stringify([clean, ...recentSearches().filter((r) => r !== clean)].slice(0, 6)));
    setRecent([]);
    (document.activeElement as HTMLElement | null)?.blur();
    if (clean !== query) go({ query: clean });
  }
  const onSearch = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); find(String(new FormData(event.currentTarget).get("q"))); };
  const onOpen = (next: Open) => go({ query, open: next });

  if (open) return <OpenShelf key={open.item.id} {...open} />;
  return (
    <div>
      <form onSubmit={onSearch} role="search" className="flex gap-2">
        <input key={query} name="q" type="search" enterKeyHint="search" maxLength={100} defaultValue={query} placeholder="Buscar música, artista ou vídeo" aria-label="Buscar no YouTube" autoComplete="off" onFocus={() => setRecent(recentSearches())} />
        <button className="btn border border-line">Buscar</button>
      </form>
      {recent.length > 0 && (
        <ul aria-label="Buscas recentes" className="mt-3 flex flex-wrap gap-2">
          {recent.map((r) => <li key={r} className="max-w-full"><button type="button" onClick={() => find(r)} className="press min-h-10 max-w-full truncate rounded-full border border-line px-4 text-sm text-soft">{r}</button></li>)}
        </ul>
      )}
      <div className="my-5 flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <button key={key} type="button" aria-pressed={!query && tab === key} onClick={() => { setTab(key); if (query) go({}); }}
            className={`press min-h-11 rounded-full px-[clamp(0.6rem,3.4vw,1rem)] text-[clamp(0.8125rem,3.7vw,1rem)] ${!query && tab === key ? "bg-ink font-medium text-ground" : "bg-surface text-soft"}`}>{TABS[key]}</button>
        ))}
      </div>
      {query ? <Results key={query} query={query} onOpen={onOpen} /> : tab === "historico" ? <History /> : <TabView key={tab} tab={tab} onOpen={onOpen} />}
    </div>
  );
}
