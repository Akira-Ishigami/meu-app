import { parseDaily, parseGecko, parsePtax, parseSelic, type Quote } from "./quotes";
import { getJson, remember } from "./remote";

const AWESOME = "https://economia.awesomeapi.com.br/json/daily";
const BCB = "https://api.bcb.gov.br/dados/serie/bcdata.sgs";
const MINUTES = 5 * 60;

/** Tenta uma fonte e depois a outra. */
async function first(...tries: (() => Promise<Quote | null>)[]): Promise<Quote> {
  for (const attempt of tries) {
    const quote = await attempt().catch(() => null);
    if (quote) return quote;
  }
  throw new Error("nenhuma fonte respondeu");
}

export async function loadQuotes() {
  const [usd, btc, selic] = await Promise.all([
    remember("dolar", MINUTES, () => first(async () => parseDaily(await getJson(`${AWESOME}/USD-BRL/90`, MINUTES)), async () => parsePtax(await getJson(`${BCB}.1/dados/ultimos/20?formato=json`, MINUTES)))),
    remember("bitcoin", MINUTES, () => first(async () => parseDaily(await getJson(`${AWESOME}/BTC-BRL/90`, MINUTES)), async () => parseGecko(await getJson("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl&include_24hr_change=true", MINUTES)))),
    remember("selic", 12 * 3600, async () => parseSelic(await getJson(`${BCB}.432/dados/ultimos/1?formato=json`, 12 * 3600))),
  ]);
  return { usd, btc, selic };
}
