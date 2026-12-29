import { expect, it } from "vitest";
import { parseStations } from "@/lib/radio";

it("fica só com rádios que tocam dentro do app", () => {
  const base = { stationuuid: "ef07dbb2-1176-4b09-bb87-9e841300c3cf", name: " Rádio  Boa ", url_resolved: "https://a.com/x", state: "Rondônia", country: "Brazil", countrycode: "BR", hls: 0, lastcheckok: 1 };
  expect(parseStations([base, base, { ...base, name: "Sem cadeado", url_resolved: "http://a.com/x" }, { ...base, name: "Outro formato", hls: 1 }, { ...base, name: "Fora do ar", lastcheckok: 0 }, { ...base, name: "x", url_resolved: "javascript:alert(1)" }, { ...base, name: "y", stationuuid: "../x" }, null]))
    .toEqual([{ id: base.stationuuid, name: "Rádio Boa", place: "Rondônia, Brasil", url: "https://a.com/x" }]);
  expect(parseStations({ erro: 1 })).toEqual([]);
});
