import type { Metadata } from "next";
import { ComputerControls, Refresh } from "@/components/computer-controls";
import { Empty, PageHeader } from "@/components/ui";
import { EVENT_LABEL, isOnline, type EventKind } from "@/lib/computers";
import { formatTimestamp } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Meus computadores" };

type Device = { id: string; name: string; seen_at: string; latitude: number | null; longitude: number | null; city: string | null; located_at: string | null };
type Event = { id: number; kind: EventKind; created_at: string };

export default async function ComputersPage() {
  const supabase = await requireUser();
  const { data, error } = await supabase.from("devices").select("id,name,seen_at,latitude,longitude,city,located_at").is("archived_at", null).order("seen_at", { ascending: false }).returns<Device[]>();
  if (error) console.error("[computadores]", error.message);
  const devices = data ?? [];
  const events = await Promise.all(devices.map(async (d) =>
    (await supabase.from("device_events").select("id,kind,created_at").eq("device_id", d.id).order("created_at", { ascending: false }).limit(12).returns<Event[]>()).data ?? []));

  return (
    <>
      <PageHeader title="Meus computadores" />
      <Refresh seconds={5} />
      {!devices.length && <Empty>{error ? "Não foi possível carregar agora." : "Nenhum ainda. Abra o JARVIS no computador, entre na sua conta e ele aparece aqui."}</Empty>}
      {devices.map((d, i) => {
        const online = isOnline(d.seen_at, new Date().getTime(), events[i][0]?.kind);
        return (
          <section key={d.id} aria-label={d.name} className="mb-4 rounded-2xl bg-surface p-4">
            <h2 className="font-medium break-words">{d.name}</h2>
            <p className="text-sm text-soft">{online ? <span className="text-accent">Ligado agora</span> : `Visto pela última vez: ${formatTimestamp(d.seen_at)}`}</p>
            {d.latitude !== null && d.longitude !== null && (
              <a href={`https://www.google.com/maps?q=${d.latitude},${d.longitude}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm underline">
                Ver no mapa{d.city ? `, ${d.city}` : ""}{d.located_at ? ` (${formatTimestamp(d.located_at)})` : ""}
              </a>
            )}
            <ComputerControls device={d.id} online={online} />
            {events[i].length > 0 && (
              <details className="mt-1">
                <summary className="flex min-h-11 items-center text-sm text-soft">Histórico</summary>
                <ul className="divide-y divide-line">
                  {events[i].map((e) => (
                    <li key={e.id} className="flex justify-between gap-3 py-2 text-sm"><span>{EVENT_LABEL[e.kind]}</span><span className="text-soft">{formatTimestamp(e.created_at)}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}
