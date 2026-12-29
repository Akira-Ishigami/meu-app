export type Station = { id: string; name: string; place: string; url: string };

/** Catálogo aberto do Radio Browser, mantido por voluntários. Se um servidor falha, vai no outro. */
const SERVERS = ["de1", "fi1", "de2"].map((s) => `https://${s}.api.radio-browser.info/json`);
export const GENRES: [string, Record<string, string>][] = [
  ["Brasil", { countrycode: "BR" }],
  ["Rondônia", { countrycode: "BR", state: "Rondônia" }],
  ["Gospel", { countrycode: "BR", tag: "gospel" }],
  ["Sertanejo", { countrycode: "BR", tag: "sertanejo" }],
  ["Notícias", { countrycode: "BR", tag: "news" }],
  ["MPB", { countrycode: "BR", tag: "mpb" }],
  ["Rock", { countrycode: "BR", tag: "rock" }],
  ["Mundo", {}],
];

/** Só o que toca dentro do app: endereço seguro, som comum e no ar na última conferência. */
export function parseStations(data: unknown): Station[] {
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  return data.flatMap((s: Record<string, unknown> | null) => {
    const [id, url] = [String(s?.stationuuid ?? ""), String(s?.url_resolved ?? "")];
    const name = String(s?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const key = name.toLowerCase();
    if (!/^[0-9a-f-]{36}$/.test(id) || !name || s?.hls || s?.lastcheckok === 0 || !URL.canParse(url) || new URL(url).protocol !== "https:" || seen.has(key)) return [];
    seen.add(key);
    const place = [s?.state, s?.countrycode === "BR" ? "Brasil" : s?.country].map((p) => String(p ?? "").trim()).filter(Boolean).join(", ").slice(0, 80);
    return [{ id, name, place, url }];
  });
}

export async function findStations(filter: Record<string, string>, signal?: AbortSignal): Promise<Station[]> {
  const query = new URLSearchParams({ ...filter, hidebroken: "true", is_https: "true", order: "clickcount", reverse: "true", limit: "60" });
  for (const server of SERVERS) {
    try {
      const response = await fetch(`${server}/stations/search?${query}`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6000)]) : AbortSignal.timeout(6000) });
      if (response.ok) return parseStations(await response.json());
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  throw new Error("O catálogo de rádios não respondeu. Tente de novo.");
}

/** O catálogo pede este aviso a cada rádio aberta: é assim que ele sabe quais são as mais ouvidas. */
export const countPlay = (id: string) => void fetch(`${SERVERS[0]}/url/${id}`).catch(() => {});
