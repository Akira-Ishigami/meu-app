"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { playSong, usePlayer } from "@/lib/player";
import { clipSong, type Shelf, type YouTubeItem, type YouTubePage } from "@/lib/youtube";
import { Cover } from "./music";

const TABS = { playlists: "Playlists", curtidos: "Curtidos", inscricoes: "Inscrições" } as const;
type Tab = keyof typeof TABS;
type Open = { shelf: "lista" | "canal"; item: YouTubeItem };

class Ended extends Error {}
async function read(shelf: Shelf, id = "", page = ""): Promise<YouTubePage> {
  const response = await fetch(`/api/youtube/dados?${new URLSearchParams({ ver: shelf, id, pagina: page })}`).catch(() => { throw new Error("Sem internet para falar com o YouTube."); });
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
      setData((old) => ({ items: [...old!.items, ...page.items], next: page.next }));
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }
  const foot = (
    <>
      {error && <p role="alert" className="py-4 text-danger">{error}</p>}
      {!data ? !error && <p className="py-6 text-soft">Carregando...</p> : !data.items.length && !data.next && !error && <p className="py-6 text-soft">Nada por aqui.</p>}
      {data?.next && <button type="button" disabled={loading} onClick={more} className="btn mt-5 border border-line">{loading ? "Carregando..." : "Mostrar mais"}</button>}
    </>
  );
  return { items: data?.items ?? [], foot };
}

const play = (clips: YouTubeItem[], at: number) => playSong(clipSong(clips, at), false);

function Clips({ clips }: { clips: YouTubeItem[] }) {
  const { embed } = usePlayer();
  return (
    <ul className="grid gap-1 lg:grid-cols-2 lg:gap-x-8">
      {clips.map((c, i) => {
        const on = embed?.media_id === c.id;
        return (
          <li key={c.id + i}>
            <button type="button" aria-current={on || undefined} onClick={() => play(clips, i)} className="press flex w-full items-center gap-3 py-2 text-left">
              <Cover src={c.cover} className="aspect-video w-32 shrink-0 rounded-lg" />
              <span className="min-w-0"><span className={`line-clamp-2 leading-snug break-words ${on ? "text-accent" : ""}`}>{c.title}</span><span className="mt-0.5 block truncate text-sm text-soft">{c.note}</span></span>
            </button>
          </li>
        );
      })}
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

function TabView({ tab, onOpen }: { tab: Tab; onOpen: (open: Open) => void }) {
  const { items, foot } = useShelf(tab);
  if (tab === "curtidos") return <><PlayAll clips={items} /><Clips clips={items} />{foot}</>;
  const channels = tab === "inscricoes";
  return (
    <>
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
      {foot}
    </>
  );
}

export function YouTubeLibrary() {
  const [tab, setTab] = useState<Tab>("playlists");
  const [open, setOpen] = useState<Open>();
  useEffect(() => {
    // O gesto de voltar do celular fecha a playlist, sem sair da Música.
    const back = (e: PopStateEvent) => setOpen((e.state as { youtube?: Open } | null)?.youtube);
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  if (open) return <OpenShelf key={open.item.id} {...open} />;
  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
            className={`press min-h-11 rounded-full px-4 ${tab === key ? "bg-ink font-medium text-ground" : "bg-surface text-soft"}`}>{TABS[key]}</button>
        ))}
      </div>
      <TabView key={tab} tab={tab} onOpen={(next) => { history.pushState({ ...history.state, youtube: next }, ""); setOpen(next); scrollTo(0, 0); }} />
    </div>
  );
}
