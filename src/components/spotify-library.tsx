"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PlayRequest } from "@/lib/music";
import { chooseDevice, listDevices, playSpotify, prepare, spotify, usePlayer, type Device } from "@/lib/player";

type Image = { url: string };
type TrackData = { uri: string; name: string; artists: { name: string }[]; album?: { images: Image[] } };
type PlaylistData = { uri: string; name: string; images: Image[] | null; owner?: { display_name: string | null }; items?: { total: number }; tracks?: { total: number } };
type Row = { key: string; title: string; note: string; cover?: string; request: PlayRequest };
const TABS = { playlists: "Playlists", curtidas: "Curtidas", recentes: "Recentes" } as const;
type Tab = keyof typeof TABS;

// A menor capa que ainda fica nítida.
const cover = (images?: Image[] | null) => images?.at(-1)?.url ?? images?.[0]?.url;

function trackRows(tracks: (TrackData | null)[]): Row[] {
  const list = tracks.filter((t): t is TrackData => Boolean(t?.uri)).filter((t, i, all) => all.findIndex((o) => o.uri === t.uri) === i);
  const uris = list.map((t) => t.uri);
  // Toca a escolhida e segue pela lista.
  return list.map((t, position) => ({ key: t.uri, title: t.name, note: t.artists.map((a) => a.name).join(", "), cover: cover(t.album?.images), request: { uris, offset: { position } } }));
}
const playlistRows = (lists: (PlaylistData | null)[]): Row[] =>
  lists.filter((p): p is PlaylistData => Boolean(p?.uri)).map((p) => {
    const total = p.items?.total ?? p.tracks?.total;
    return { key: p.uri, title: p.name, note: [total !== undefined && `${total} músicas`, p.owner?.display_name].filter(Boolean).join(", "), cover: cover(p.images), request: { context_uri: p.uri } };
  });

const LOAD: Record<Tab, () => Promise<Row[]>> = {
  playlists: async () => playlistRows((await spotify<{ items: PlaylistData[] }>("/me/playlists?limit=50"))?.items ?? []),
  curtidas: async () => trackRows((await spotify<{ items: { track: TrackData }[] }>("/me/tracks?limit=50"))?.items.map((i) => i.track) ?? []),
  recentes: async () => trackRows((await spotify<{ items: { track: TrackData }[] }>("/me/player/recently-played?limit=30"))?.items.map((i) => i.track) ?? []),
};
async function search(text: string): Promise<Row[]> {
  const found = await spotify<{ tracks?: { items: TrackData[] }; playlists?: { items: PlaylistData[] } }>(`/search?${new URLSearchParams({ q: text.slice(0, 250), type: "track,playlist", limit: "10" })}`);
  return [...trackRows(found?.tracks?.items ?? []), ...playlistRows(found?.playlists?.items ?? []).slice(0, 5).map((r) => ({ ...r, note: `Playlist, ${r.note}` }))];
}

export function SpotifyLibrary() {
  const { device, busy, track } = usePlayer();
  const [tab, setTab] = useState<Tab | "busca">("playlists");
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState("");
  const [devices, setDevices] = useState<Device[]>([]);
  const turn = useRef(0);

  function show(next: Tab | "busca", load: () => Promise<Row[]>) {
    const mine = ++turn.current;
    setTab(next);
    setRows(undefined);
    setError("");
    load().then((list) => { if (turn.current === mine) setRows(list); })
      .catch((e: Error) => { if (turn.current === mine) setError(e instanceof TypeError ? "Sem internet para falar com o Spotify." : e.message); });
  }
  const findDevices = () => void listDevices().then(setDevices).catch(() => {});

  useEffect(() => {
    void prepare().then(findDevices);
    const mine = ++turn.current;
    LOAD.playlists().then((list) => { if (turn.current === mine) setRows(list); }).catch((e: Error) => { if (turn.current === mine) setError(e.message); });
  }, []);

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("q")).trim();
    if (text) show("busca", () => search(text));
  }

  return (
    <div>
      <form onSubmit={onSearch} className="flex gap-2">
        <input name="q" type="search" maxLength={250} placeholder="Buscar no Spotify" aria-label="Buscar no Spotify" />
        <button className="btn border border-line">Buscar</button>
      </form>
      <label className="mt-3 flex items-center gap-3 text-sm text-soft">
        <span className="shrink-0">Tocar em</span>
        <select value={device} onFocus={findDevices} onChange={(e) => chooseDevice(e.target.value)}>
          <option value="">Este app</option>
          {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          {device && !devices.some((d) => d.id === device) && <option value={device}>Aparelho escolhido</option>}
        </select>
      </label>
      <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-surface p-1">
        {Object.entries(TABS).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => show(key as Tab, LOAD[key as Tab])}
            className={`press min-h-11 rounded-lg text-[clamp(0.875rem,4vw,1rem)] ${tab === key ? "bg-raised font-medium text-ink" : "text-soft"}`}>{label}</button>
        ))}
      </div>
      <div aria-live="polite">
        {error ? <p role="alert" className="py-6 text-danger">{error}</p>
          : !rows ? <p className="py-6 text-soft">Carregando...</p>
          : !rows.length ? <p className="py-6 text-soft">Nada por aqui.</p> : (
            <ul className="mt-2 divide-y divide-line">
              {rows.map((r) => (
                <li key={r.key}>
                  <button type="button" disabled={busy} onClick={() => playSpotify(r.request, { title: r.title, artist: r.note, cover: r.cover })} className="press flex w-full items-center gap-3 py-2 text-left">
                    {/* eslint-disable-next-line @next/next/no-img-element -- capa servida pelo Spotify */}
                    {r.cover ? <img src={r.cover} alt="" loading="lazy" className="size-12 shrink-0 rounded-sm object-cover" /> : <span className="size-12 shrink-0 rounded-sm bg-raised" />}
                    <span className="min-w-0"><span className={`block truncate ${track?.title === r.title ? "text-accent" : ""}`}>{r.title}</span><span className="block truncate text-sm text-soft">{r.note}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </div>
  );
}
