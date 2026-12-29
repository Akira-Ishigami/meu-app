import { expect, it } from "vitest";
import { embedUrl } from "@/lib/music";
import { clipRows, clipSong, duration, playlistRows, splitFound } from "@/lib/youtube";
import { videoIdOf } from "@/lib/youtube-player";
import { isClientId, youtubeLoginUrl } from "@/lib/youtube-account";

it("mostra a duração como no YouTube", () => {
  expect(["PT3M7S", "PT1H2M3S", "PT45S", "P1DT1M", "P0D", ""].map(duration)).toEqual(["3:07", "1:02:03", "0:45", "24:01:00", "", ""]);
});

it("tira da lista o vídeo apagado ou privado", () => {
  const item = (id: string, owner?: string) => ({ id: "x", snippet: { title: id, resourceId: { videoId: id }, videoOwnerChannelTitle: owner } });
  expect(clipRows([item("a", "Canal"), item("b")]).map((c) => c.id)).toEqual(["a"]);
  expect(playlistRows([{ id: "p", snippet: { title: "Uma" }, contentDetails: { itemCount: 1 } }])[0].note).toBe("1 vídeo");
});

it("toca o escolhido e segue pelos próximos", () => {
  const clips = ["a", "b", "c"].map((id) => ({ id, title: id, note: "" }));
  expect(embedUrl(clipSong(clips, 1))).toBe("https://www.youtube.com/embed/b?autoplay=1&playsinline=1&playlist=c");
  expect(embedUrl(clipSong(clips, 2))).not.toContain("playlist");
});

it("pede ao Google só leitura e o código de renovação", () => {
  const url = new URL(youtubeLoginUrl("1-a.apps.googleusercontent.com", "https://app.exemplo", "estado"));
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ scope: "https://www.googleapis.com/auth/youtube.readonly", access_type: "offline", prompt: "consent", redirect_uri: "https://app.exemplo/api/youtube/volta", state: "estado" });
  expect(isClientId("123-abc.apps.googleusercontent.com")).toBe(true);
  expect(isClientId("123-abc.apps.googleusercontent.com.evil.com")).toBe(false);
});

it("separa a busca por tipo e limpa os nomes", () => {
  const snippet = { title: "Tom &amp; Jerry &#39;ao vivo&#39;", channelTitle: "Dono" };
  const found = splitFound([{ id: { videoId: "v1" }, snippet }, { id: { channelId: "UC1" }, snippet }, { id: { playlistId: "PL1" }, snippet }]);
  expect(found).toMatchObject({ videos: ["v1"], channels: [{ id: "UC1", title: "Tom & Jerry 'ao vivo'" }], lists: [{ id: "PL1", note: "Dono" }] });
});

it("descobre qual vídeo da fila está tocando", () => {
  expect(videoIdOf("https://www.youtube.com/watch?t=3&v=M7lc1UVf-VE")).toBe("M7lc1UVf-VE");
  expect([videoIdOf("https://www.youtube.com/watch"), videoIdOf("")]).toEqual([null, null]);
});
