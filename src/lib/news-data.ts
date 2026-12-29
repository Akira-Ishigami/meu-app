import { FEEDS, organize, parseFeed, type News } from "./news";
import { getText, remember } from "./remote";

const FRESH = 10 * 60;

/** Notícias de todos os sites. Um site fora do ar não derruba os outros. */
export async function loadNews(): Promise<{ news: News[]; missing: string[] }> {
  const sites = await Promise.all(FEEDS.map(async (feed) => ({ feed, items: await remember(feed.url, FRESH, async () => parseFeed(await getText(feed.url, FRESH), feed.host)) })));
  return {
    news: organize(sites.flatMap(({ feed, items }) => (items ? [{ feed, items }] : []))),
    missing: sites.filter((s) => !s.items?.length).map((s) => s.feed.name),
  };
}
