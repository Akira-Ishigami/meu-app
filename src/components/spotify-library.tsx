"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { PlayRequest } from "@/lib/music";
import { chooseDevice, listDevices, playSpotify, prepare, spotify, usePlayer, type Device } from "@/lib/player";
import { Cover } from "./music";

type Image = { url: string };
type AlbumData = { uri?: string; name?: string; images: Image[]; artists?: { name: string }[] };
type TrackData = { uri: string; name: string; artists: { name: string }[]; album?: AlbumData };
type PlaylistData = { uri: string; name: string; images: Image[] | null; owner?: { display_name: string | null }; items?: { total: number }; tracks?: { total: number } };
type Row = { key: string; title: string; note: string; cover?: string; request: PlayRequest };
/** Álbum, playlist ou as curtidas: abre em uma tela com as músicas. */
type Collection = { uri: string; title: string; note: string; cover?: string };
type Page<T> = { items: T[]; next?: string | null };
type Home = { liked: Row[]; recent: Row[]; playlists: Collection[]; albums: Collection[]; lately: Collection[]; failed: string[] };

const LIKED: Collection = { uri: "curtidas", title: "Músicas curtidas", note: "Sua coleção" };
const PAGE = 50;
// As capas vêm da maior para a menor. A do meio basta para os cartões; a menor, para as linhas.
const small = (images?: Image[] | null) => images?.at(-1)?.url ?? images?.[0]?.url;
const medium = (images?: Image[] | null) => images?.[1]?.url ?? images?.[0]?.url;
const names = (list?: { name: string }[]) => list?.map((a) => a.name).join(", ") ?? "";
const unique = <T,>(list: T[], key: (item: T) => string) => list.filter((item, i) => list.findIndex((o) => key(o) === key(item)) === i);
const message = (e: unknown) => (e instanceof TypeError ? "Sem internet para falar com o Spotify." : (e as Error).message);

function trackRows(tracks: (TrackData | null | undefined)[], context?: string, start = 0): Row[] {
  const all = tracks.map((t, i) => ({ t, position: start + i })).filter((x): x is { t: TrackData; position: number } => Boolean(x.t?.uri));
  const list = context ? all : unique(all, (x) => x.t.uri);
  const uris = list.map((x) => x.t.uri);
  // Toca a escolhida e segue pela lista.
  return list.map(({ t, position }, i) => ({
    key: t.uri + position, title: t.name, note: names(t.artists), cover: small(t.album?.images),
    request: context ? { context_uri: context, offset: { position } } : { uris, offset: { position: i } },
  }));
}
const playlistCards = (lists: (PlaylistData | null)[]): Collection[] =>
  lists.filter((p): p is PlaylistData => Boolean(p?.uri)).map((p) => {
    const total = p.items?.total ?? p.tracks?.total;
    return { uri: p.uri, title: p.name, note: [total !== undefined && `${total} músicas`, p.owner?.display_name].filter(Boolean).join(", "), cover: medium(p.images) };
  });
const albumCards = (albums: (AlbumData | null | undefined)[]): Collection[] =>
  unique(albums.filter((a): a is AlbumData & { uri: string; name: string } => Boolean(a?.uri && a.name)), (a) => a.uri)
    .map((a) => ({ uri: a.uri, title: a.name, note: names(a.artists), cover: medium(a.images) }));

const tracksOf = (page: Page<{ track: TrackData }> | null) => page?.items.map((i) => i.track) ?? [];
async function loadHome(): Promise<Home> {
  const [lists, liked, recent] = await Promise.allSettled([
    spotify<Page<PlaylistData>>(`/me/playlists?limit=${PAGE}`), spotify<Page<{ track: TrackData }>>(`/me/tracks?limit=${PAGE}`), spotify<Page<{ track: TrackData }>>("/me/player/recently-played?limit=50"),
  ]);
  const failed = [lists, liked, recent].flatMap((r) => (r.status === "rejected" ? [message(r.reason)] : []));
  if (failed.length === 3) throw new Error(failed[0]);
  const value = <T,>(r: PromiseSettledResult<T>) => (r.status === "fulfilled" ? r.value : null);
  const [likedTracks, recentTracks] = [tracksOf(value(liked)), tracksOf(value(recent))];
  return {
    playlists: playlistCards(value(lists)?.items ?? []), liked: trackRows(likedTracks), recent: trackRows(recentTracks),
    albums: albumCards(likedTracks.map((t) => t.album)), lately: albumCards(recentTracks.map((t) => t.album)), failed: unique(failed, (f) => f),
  };
}
// Voltar à tela mostra na hora o que já veio, e atualiza por trás.
let kept: Home | undefined;

type Found = { rows: Row[]; albums: Collection[]; playlists: Collection[] };
async function search(text: string): Promise<Found> {
  const found = await spotify<{ tracks?: Page<TrackData>; albums?: Page<AlbumData>; playlists?: Page<PlaylistData> }>(`/search?${new URLSearchParams({ q: text.slice(0, 250), type: "track,album,playlist", limit: "10" })}`);
  return { rows: trackRows(found?.tracks?.items ?? []), albums: albumCards(found?.albums?.items ?? []), playlists: playlistCards(found?.playlists?.items ?? []) };
}

/** Uma página de músicas da coleção. */
async function loadTracks(c: Collection, offset: number): Promise<{ rows: Row[]; more: boolean }> {
  const [, kind, id] = c.uri.split(":");
  const at = `?limit=${PAGE}&offset=${offset}`;
  if (kind === "album") {
    const page = await spotify<Page<TrackData>>(`/albums/${id}/tracks${at}`);
    return { rows: trackRows(page?.items ?? [], c.uri, offset), more: Boolean(page?.next) };
  }
  if (!id) {
    const page = await spotify<Page<{ track: TrackData }>>(`/me/tracks${at}`);
    return { rows: trackRows(tracksOf(page)), more: Boolean(page?.next) };
  }
  const ask = (path: string) => spotify<Page<{ item?: TrackData; track?: TrackData }>>(`/playlists/${id}/${path}${at}`);
  // O endereço mudou de nome em 2026; contas antigas ainda podem usar o anterior.
  const page = await ask("items").catch((e) => { if (e instanceof TypeError) throw e; return ask("tracks"); });
  return { rows: trackRows(page?.items.map((i) => i.item ?? i.track) ?? [], c.uri, offset), more: Boolean(page?.next) };
}

const play = (r: Row, cover = r.cover) => playSpotify(r.request, { title: r.title, artist: r.note, cover });

function Rows({ rows, cover }: { rows: Row[]; cover?: string }) {
  const { busy, track } = usePlayer();
  return (
    <ul className="divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0">
      {rows.map((r) => {
        const on = track?.title === r.title && (!track.artist || track.artist === r.note);
        return (
          <li key={r.key}>
            <button type="button" disabled={busy} aria-current={on || undefined} onClick={() => play(r, r.cover ?? cover)} className="press flex w-full items-center gap-3 py-2 text-left">
              <Cover src={r.cover ?? cover} className="size-12 shrink-0 rounded-md" />
              <span className="min-w-0"><span className={`block truncate ${on ? "text-accent" : ""}`}>{r.title}</span><span className="block truncate text-sm text-soft">{r.note}</span></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Shelf({ title, cards, onOpen }: { title: string; cards: Collection[]; onOpen: (c: Collection) => void }) {
  if (!cards.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-display text-xl font-semibold">{title}</h2>
      <ul className="shelf">
        {cards.map((c) => (
          <li key={c.uri}>
            <button type="button" onClick={() => onOpen(c)} className="press block w-full text-left">
              <Cover src={c.cover} className="aspect-square w-full rounded-xl" />
              <span className="mt-2 line-clamp-2 leading-snug break-words">{c.title}</span>
              <span className="block truncate text-sm text-soft">{c.note}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CollectionView({ collection: c, onBack }: { collection: Collection; onBack: () => void }) {
  const { busy } = usePlayer();
  const [rows, setRows] = useState<Row[]>();
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const saved = c.uri === LIKED.uri;

  useEffect(() => {
    let gone = false;
    loadTracks(c, 0).then((page) => { if (!gone) { setRows(page.rows); setMore(page.more); } })
      .catch((e) => { if (!gone) { setRows([]); setError(e instanceof TypeError ? message(e) : c.uri.startsWith("spotify:playlist:") ? "O Spotify não deixa ver aqui as músicas desta playlist, mas dá para tocar." : message(e)); } });
    return () => { gone = true; };
  }, [c]);

  // As curtidas não são uma lista que o Spotify toque sozinho: vão as músicas já abertas.
  const all = rows && saved ? rows.map((r) => (r.request as { uris: string[]; offset?: { position: number } })).flatMap((r) => r.uris[r.offset!.position]) : [];
  const start = (shuffle: boolean) => {
    const at = shuffle && rows?.length ? Math.floor(Math.random() * rows.length) : 0;
    const first = rows?.[at];
    playSpotify(saved ? { uris: all, offset: { position: at } } : { context_uri: c.uri, ...(first && { offset: { position: at } }) }, { title: first?.title ?? c.title, artist: first?.note ?? "", cover: first?.cover ?? c.cover }, shuffle);
  };
  async function next() {
    setLoading(true);
    try {
      const page = await loadTracks(c, rows!.length);
      setMore(page.more);
      setRows((old) => {
        const list = [...old!, ...page.rows];
        if (!saved) return list;
        const uris = [...all, ...page.rows.map((r) => (r.request as { uris: string[]; offset?: { position: number } })).flatMap((r) => r.uris[r.offset!.position])];
        return list.map((r, position) => ({ ...r, key: uris[position] + position, request: { uris, offset: { position } } }));
      });
    } catch (e) { setError(message(e)); }
    setLoading(false);
  }
  const ready = !busy && rows !== undefined && (!saved || rows.length > 0);
  return (
    <div>
      <button type="button" onClick={onBack} className="btn btn-quiet -ml-3 min-h-11 px-3">Voltar</button>
      <div className="mt-2 flex flex-col gap-5 sm:flex-row sm:items-end">
        <Cover src={c.cover} className="size-44 shrink-0 self-center rounded-2xl sm:self-auto" />
        <div className="min-w-0 max-sm:text-center">
          <h2 className="font-display text-3xl font-semibold text-balance break-words">{c.title}</h2>
          <p className="mt-1 text-soft">{c.note}</p>
          <div className="mt-4 flex gap-2 max-sm:justify-center">
            <button type="button" disabled={!ready} onClick={() => start(false)} className="btn btn-accent press min-h-12 px-6">Tocar tudo</button>
            <button type="button" disabled={!ready} onClick={() => start(true)} className="btn press min-h-12 border border-line px-5">Aleatório</button>
          </div>
        </div>
      </div>
      <div className="mt-6" aria-live="polite">
        {error && <p role="alert" className="py-4 text-soft">{error}</p>}
        {!rows ? <p className="py-6 text-soft">Carregando...</p> : rows.length ? <Rows rows={rows} cover={c.cover} /> : !error && <p className="py-6 text-soft">Nada por aqui.</p>}
        {more && <button type="button" disabled={loading} onClick={next} className="btn mt-4 border border-line">{loading ? "Carregando..." : "Mostrar mais"}</button>}
      </div>
    </div>
  );
}

const TABS = { inicio: "Início", playlists: "Playlists", curtidas: "Curtidas", recentes: "Recentes" } as const;
type Tab = keyof typeof TABS;
type HistoryState = { musica?: Collection } | null;

export function SpotifyLibrary() {
  const { device } = usePlayer();
  const [tab, setTab] = useState<Tab>("inicio");
  const [home, setHome] = useState(() => kept);
  const [found, setFound] = useState<Found | "buscando">();
  const [error, setError] = useState("");
  const [devices, setDevices] = useState<Device[]>([]);
  const [collection, setCollection] = useState<Collection>();
  const turn = useRef(0);
  const findDevices = () => void listDevices().then(setDevices).catch(() => {});

  function refresh() {
    setError("");
    loadHome().then((h) => { kept = h; setHome(h); }).catch((e) => setError(message(e)));
  }
  useEffect(() => {
    void prepare().then(findDevices);
    loadHome().then((h) => { kept = h; setHome(h); }).catch((e) => setError(message(e)));
    // O gesto de voltar do celular fecha o álbum, sem sair da Música.
    const back = (e: PopStateEvent) => setCollection((e.state as HistoryState)?.musica);
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);

  function open(c: Collection) {
    history.pushState({ ...history.state, musica: c }, "");
    setCollection(c);
    scrollTo(0, 0);
  }
  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("q")).trim();
    if (!text) return;
    const mine = ++turn.current;
    setError("");
    setFound("buscando");
    search(text).then((f) => { if (turn.current === mine) setFound(f); }).catch((e) => { if (turn.current === mine) { setFound(undefined); setError(message(e)); } });
  }
  function show(next: Tab) {
    turn.current++;
    setFound(undefined);
    setError("");
    setTab(next);
    if (!home) refresh();
  }

  if (collection) return <CollectionView key={collection.uri} collection={collection} onBack={() => history.back()} />;

  const empty = <p className="py-6 text-soft">Nada por aqui.</p>;
  const grid = (cards: Collection[]) => (cards.length ? (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
      {cards.map((c) => (
        <li key={c.uri}><button type="button" onClick={() => open(c)} className="press block w-full text-left"><Cover src={c.cover} className="aspect-square w-full rounded-xl" /><span className="mt-2 line-clamp-2 leading-snug break-words">{c.title}</span><span className="block truncate text-sm text-soft">{c.note}</span></button></li>
      ))}
    </ul>
  ) : empty);
  const views: Record<Tab, (h: Home) => ReactNode> = {
    inicio: (h) => (
      <>
        <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[LIKED, ...unique([...h.lately.slice(0, 3), ...h.playlists.slice(0, 4), ...h.lately.slice(3)], (c) => c.uri).slice(0, 7)].map((c) => (
            <li key={c.uri}>
              <button type="button" onClick={() => open(c)} className="press flex h-14 w-full items-center gap-2.5 overflow-hidden rounded-lg bg-surface pr-2 text-left">
                {c === LIKED
                  ? <span className="grid size-14 shrink-0 place-items-center bg-accent text-ground" aria-hidden><svg viewBox="0 0 24 24" className="size-6" fill="currentColor"><path d="M12 20.500S3.500 15.500 3.500 9.300A4.600 4.600 0 0112 6.900a4.600 4.600 0 018.500 2.400c0 6.200-8.500 11.200-8.500 11.200z" /></svg></span>
                  : <Cover src={c.cover} className="size-14 shrink-0" />}
                <span className="line-clamp-2 min-w-0 text-sm leading-tight font-medium break-words">{c.title}</span>
              </button>
            </li>
          ))}
        </ul>
        <Shelf title="Tocados há pouco" cards={h.lately} onOpen={open} />
        <Shelf title="Suas playlists" cards={h.playlists} onOpen={open} />
        <Shelf title="Álbuns com músicas que você curte" cards={h.albums} onOpen={open} />
      </>
    ),
    playlists: (h) => grid(h.playlists),
    curtidas: (h) => (h.liked.length ? <><Rows rows={h.liked} />{h.liked.length >= PAGE - 5 && <button type="button" className="btn mt-4 border border-line" onClick={() => open(LIKED)}>Ver todas</button>}</> : empty),
    recentes: (h) => (h.recent.length ? <Rows rows={h.recent} /> : empty),
  };

  return (
    <div>
      <div className="grid gap-3 lg:grid-cols-[1fr_18rem] lg:gap-6">
        <form onSubmit={onSearch} className="flex gap-2">
          <input name="q" type="search" maxLength={250} placeholder="O que você quer ouvir?" aria-label="Buscar no Spotify" />
          <button className="btn border border-line">Buscar</button>
        </form>
        <label className="flex items-center gap-3 text-sm text-soft">
          <span className="shrink-0">Tocar em</span>
          <select value={device} onFocus={findDevices} onChange={(e) => chooseDevice(e.target.value)}>
            <option value="">Este app</option>
            {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            {device && !devices.some((d) => d.id === device) && <option value={device}>Aparelho escolhido</option>}
          </select>
        </label>
      </div>
      <div className="my-5 flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <button key={key} type="button" aria-pressed={!found && tab === key} onClick={() => show(key)}
            className={`press min-h-11 rounded-full px-[clamp(0.6rem,3.4vw,1rem)] text-[clamp(0.8125rem,3.7vw,1rem)] ${!found && tab === key ? "bg-ink font-medium text-ground" : "bg-surface text-soft"}`}>{TABS[key]}</button>
        ))}
      </div>
      <div aria-live="polite">
        {error && <p role="alert" className="py-6 text-danger">{error}</p>}
        {found === "buscando" ? <p className="py-6 text-soft">Buscando...</p>
          : found ? (found.rows.length || found.albums.length || found.playlists.length ? <><Rows rows={found.rows} /><Shelf title="Álbuns" cards={found.albums} onOpen={open} /><Shelf title="Playlists" cards={found.playlists} onOpen={open} /></> : empty)
          : home ? <>{views[tab](home)}{home.failed.map((f) => <p key={f} role="alert" className="mt-6 text-sm text-danger">Uma parte não carregou. {f}</p>)}</>
          : !error && <p className="py-6 text-soft">Carregando...</p>}
      </div>
    </div>
  );
}
