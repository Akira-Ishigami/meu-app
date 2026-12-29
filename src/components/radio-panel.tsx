"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { pauseRadio, playRadio, usePlayer } from "@/lib/player";
import { findStations, GENRES, type Station } from "@/lib/radio";

const SAVED = "meu-dia-radios";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
const read = () => localStorage.getItem(SAVED) ?? "[]";
const parse = (text: string): Station[] => { try { const list = JSON.parse(text); return Array.isArray(list) ? list : []; } catch { return []; } };
function toggleFavorite(station: Station) {
  const list = parse(read());
  localStorage.setItem(SAVED, JSON.stringify(list.some((s) => s.id === station.id) ? list.filter((s) => s.id !== station.id) : [...list, station]));
  listeners.forEach((l) => l());
}

function Row({ station, saved }: { station: Station; saved: boolean }) {
  const { radio } = usePlayer();
  const on = radio?.station.id === station.id;
  const playing = on && radio.status !== "parada";
  return (
    <li className="flex items-center gap-1">
      <button type="button" aria-pressed={playing} onClick={() => (playing ? pauseRadio() : playRadio(station))} className="press flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2 text-left">
        <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full ${on ? "bg-accent text-ground" : "bg-raised"}`}>
          <svg viewBox="0 0 24 24" className="size-5" fill={playing ? "none" : "currentColor"} stroke="currentColor" strokeWidth={playing ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={playing ? "M9 6v12M15 6v12" : "M8 5l11 7-11 7z"} /></svg>
        </span>
        <span className="min-w-0"><span className={`block truncate ${on ? "text-accent" : ""}`}>{station.name}</span><span className="block truncate text-sm text-soft">{station.place}</span></span>
      </button>
      <button type="button" aria-pressed={saved} aria-label={`${saved ? "Tirar das favoritas" : "Guardar nas favoritas"}: ${station.name}`} onClick={() => toggleFavorite(station)} className={`press grid size-11 shrink-0 place-items-center rounded-full ${saved ? "text-accent" : "text-soft"}`}>
        <svg viewBox="0 0 24 24" className="size-5.5" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="M12 4l2.500 5.200 5.500.8-4 4 1 5.700-5-2.700-5 2.700 1-5.700-4-4 5.500-.8z" /></svg>
      </button>
    </li>
  );
}

export function RadioPanel() {
  const favorites = parse(useSyncExternalStore(subscribe, read, () => "[]"));
  const [genre, setGenre] = useState(0);
  const [text, setText] = useState("");
  const [again, setAgain] = useState(0);
  const search = text.trim();
  const wanted = `${search || genre} ${again}`;
  const [found, setFound] = useState<{ key: string; stations: Station[]; error?: string }>();
  useEffect(() => {
    const stop = new AbortController();
    // Espera a pessoa parar de digitar.
    const timer = setTimeout(() => {
      findStations(search ? { name: search } : GENRES[genre][1], stop.signal)
        .then((stations) => setFound({ key: wanted, stations }))
        .catch((e: Error) => { if (!stop.signal.aborted) setFound({ key: wanted, stations: [], error: e.message }); });
    }, search ? 450 : 0);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [search, genre, wanted]);
  const ready = found?.key === wanted ? found : undefined;
  const isSaved = (s: Station) => favorites.some((f) => f.id === s.id);

  return (
    <>
      <p className="text-soft">Rádios ao vivo do mundo todo. Escolha uma e continue usando o app.</p>
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Procurar rádio" placeholder="Nome da rádio ou cidade" className="mt-4" />
      {favorites.length > 0 && !search && (
        <section className="mt-6">
          <h2 className="mb-1 font-medium text-soft">Favoritas neste aparelho</h2>
          <ul className="divide-y divide-line border-y border-line lg:grid lg:grid-cols-2 lg:gap-x-8">{favorites.map((s) => <Row key={s.id} station={s} saved />)}</ul>
        </section>
      )}
      {!search && (
        <div role="group" aria-label="Tipo de rádio" className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
          {GENRES.map(([label], i) => <button key={label} type="button" aria-pressed={genre === i} onClick={() => setGenre(i)} className={`press min-h-11 shrink-0 rounded-full border px-4 ${genre === i ? "border-accent bg-raised font-medium" : "border-line text-soft hover:text-ink"}`}>{label}</button>)}
        </div>
      )}
      {!ready ? <p role="status" className="mt-3 py-4 text-soft">Procurando rádios...</p>
        : ready.error ? <div className="mt-3 grid justify-items-start gap-3"><p role="alert" className="text-danger">{ready.error}</p><button type="button" className="btn border border-line" onClick={() => setAgain(again + 1)}>Tentar de novo</button></div>
        : ready.stations.length ? <ul className="rise mt-3 divide-y divide-line border-y border-line lg:grid lg:grid-cols-2 lg:gap-x-8">{ready.stations.map((s) => <Row key={s.id} station={s} saved={isSaved(s)} />)}</ul>
        : <p className="mt-3 border-y border-line py-6 text-soft">Nenhuma rádio encontrada{search && ` com "${search}"`}. Tente no Radio Garden, no botão lá em cima.</p>}
      <p className="mt-4 text-sm text-soft">
        O Radio Garden não deixa abrir o globo dentro de outro app, então estas vêm do catálogo aberto Radio Browser.{" "}
        <a href="https://radio.garden/visit/vilhena-ro/5Z8vzLF9" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Ver Vilhena no Radio Garden</a>
      </p>
    </>
  );
}
