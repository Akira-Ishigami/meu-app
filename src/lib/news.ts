import { normalizeSearch } from "./text";

export const NEWS_KINDS = {
  acidentes: "Acidentes", policia: "Polícia", saude: "Saúde", cidade: "Cidade e política", empregos: "Empregos", eventos: "Eventos e esporte", outras: "Outras", regiao: "Rondônia",
} as const;
export type NewsKind = keyof typeof NEWS_KINDS;
export type News = { link: string; title: string; source: string; at: string; kind: NewsKind };
export type Raw = { link: string; title: string; summary: string; at: string; tags: string[] };
export type Feed = { name: string; url: string; host: string; /** Tudo o que publica é de Vilhena. */ local?: boolean };

export const FEEDS: Feed[] = [
  { name: "Folha do Sul", url: "https://www.folhadosulonline.com.br/rss", host: "folhadosulonline.com.br" },
  { name: "Vilhena Notícias", url: "https://vilhenanoticias.com.br/feed/", host: "vilhenanoticias.com.br" },
  { name: "Extra de Rondônia", url: "https://www.extraderondonia.com.br/feed/", host: "extraderondonia.com.br" },
  { name: "g1 Rondônia", url: "https://g1.globo.com/rss/g1/ro/rondonia/", host: "g1.globo.com" },
  { name: "Prefeitura", url: "https://www.vilhena.ro.gov.br/feed", host: "vilhena.ro.gov.br", local: true },
];

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "–", mdash: "—", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’" };
const decode = (text: string) => text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (all, dec, hex, name) => {
  if (name) return NAMED[name.toLowerCase()] ?? all;
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
});
/** Texto puro: sem CDATA, sem marcas de página e com os acentos no lugar. */
const plain = (xml: string) => decode(decode(xml.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** Lê o RSS de um site. O link só vale se for do próprio site. */
export function parseFeed(xml: string, host: string): Raw[] {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].flatMap(([item]) => {
    const field = (name: string) => plain(item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
    const [title, link, time] = [field("title"), field("link"), Date.parse(field("pubDate"))];
    if (!title || !URL.canParse(link) || Number.isNaN(time)) return [];
    const url = new URL(link);
    if (!/^https?:$/.test(url.protocol) || (url.hostname !== host && !url.hostname.endsWith(`.${host}`))) return [];
    // O rodapé "O post ... apareceu primeiro em ..." repete o nome do site.
    const summary = field("description").replace(/\s*O post .*$/, "").slice(0, 700);
    const tags = [...item.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map((m) => normalizeSearch(plain(m[1])));
    return [{ link: url.href, title: title.slice(0, 300), summary, at: new Date(time).toISOString(), tags }];
  });
}

const HERE = /\bvilhena(?:nses?)?\b/;
const PEOPLE = /\b(?:paulo|paulinho|osmar)\s+vilhena\b/g;
const REGION = /\brondonia\b|\(ro\)|\bro\b|cone sul|colorado do oeste|cerejeiras|cabixi|corumbiara|chupinguaia|pimenteiras|pimenta bueno|cacoal|ji-parana|porto velho|ariquemes|\bjaru\b|rolim de moura|guajara/;

// A ordem importa: "preso após atropelar" é acidente, "briga em festa" é polícia.
const RULES: [NewsKind, RegExp][] = [
  ["acidentes", /acident|colis(?:ao|oes)|colid|capot|atropel|\bbatida|\bbate (?:na|no|em|de|contra)\b|\btomba|incendi|peg(?:a|ou) fogo|explos|afog|mergulho|desab|\bferragens/],
  ["policia", /polici|\bpm\b|\bpres[oa]s?\b|prisao|apreend|furt|\broub|assalt|droga|maconha|cocaina|trafic|\btiros?\b|balead|assassin|homicid|\bmat(?:a|ar|ou)\b|facad|agress|agredi|calote|\bbriga|\bgolpe|estupr|suspeit|machadad|tumulto|surto|ameac|vandal|\bunisp\b/],
  ["empregos", /concurso|seletivo|selecao para|vagas? de (?:emprego|trabalho)|estagi|\bsine\b|contratacao|oportunidades? de emprego/],
  ["saude", /saude|hospital|\bupa\b|\bhr\b|vacin|medic[oa]s?\b|cirurg|dengue|mpox|anvisa|cancer|\bsamu\b|\bubs\b|doacao de sangue/],
  ["eventos", /reveillon|\bfestas?\b|\bshows?\b|festival|\bfeira\b|campeonato|torneio|futebol|jogos abertos|esporte|\bcorrida|carnaval|semifina|\bcampea|\bcampeo|competicao|natal feliz|expovil/],
  ["cidade", /prefeit|vereador|\bcamara\b|deputad|senador|govern|secretari|escol|creche|matricul|\bobras?\b|asfalt|\biptu\b|\brefaz\b|orcamento|transito|semaforo|identidade|eleic|eleit|regulamenta|premios|municip/],
];
const TAGS: [NewsKind, RegExp][] = [["policia", /^polici/], ["saude", /^saude|^semus/], ["cidade", /^politica|^semed|^semfaz/], ["eventos", /^esporte|^variedades|^cultura|^semes$/]];

export function classify(raw: Pick<Raw, "title" | "tags">): NewsKind {
  const title = normalizeSearch(raw.title);
  return RULES.find(([, rule]) => rule.test(title))?.[0] ?? TAGS.find(([, rule]) => raw.tags.some((t) => rule.test(t)))?.[0] ?? "outras";
}

/** De Vilhena, só do estado, ou nem uma coisa nem outra (fica de fora). */
export function reach(raw: Pick<Raw, "title" | "summary">, local = false): "vilhena" | "regiao" | null {
  const text = normalizeSearch(`${raw.title} ${raw.summary}`).replace(PEOPLE, "");
  if (/^previsao do tempo hoje para/.test(text)) return null;
  return local || HERE.test(text) ? "vilhena" : REGION.test(text) ? "regiao" : null;
}

const words = (title: string) => new Set(normalizeSearch(title).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && w !== "vilhena"));
function alike(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return false;
  const both = [...a].filter((w) => b.has(w)).length;
  return both / (a.size + b.size - both) >= 0.6;
}

const DAYS = 14;
const MOST = { vilhena: 120, regiao: 30 };
/** Junta os sites, tira repetidas e antigas e põe a mais nova primeiro. */
export function organize(sites: { feed: Feed; items: Raw[] }[], now = Date.now()): News[] {
  const all = sites.flatMap(({ feed, items }) => items.flatMap((raw) => {
    const where = reach(raw, feed.local);
    const age = now - Date.parse(raw.at);
    if (!where || age > DAYS * 86_400_000 || age < -3_600_000) return [];
    return [{ where, words: words(raw.title), news: { link: raw.link, title: raw.title, source: feed.name, at: raw.at, kind: where === "regiao" ? "regiao" as const : classify(raw) } }];
  })).sort((a, b) => b.news.at.localeCompare(a.news.at));
  const kept: typeof all = [];
  const count = { vilhena: 0, regiao: 0 };
  for (const item of all) {
    if (count[item.where] >= MOST[item.where] || kept.some((k) => k.news.link === item.news.link || alike(k.words, item.words))) continue;
    count[item.where]++;
    kept.push(item);
  }
  return kept.map((k) => k.news);
}
