import { headers } from "next/headers";

/** Domínio e origem em uso. A biometria cadastrada vale só para este domínio. */
export async function relyingParty() {
  const h = await headers();
  const host = h.get("host") ?? "";
  const protocol = h.get("x-forwarded-proto")?.split(",")[0] ?? "https";
  return { rpID: host.replace(/:\d+$/, ""), origin: `${protocol}://${host}` };
}

export function deviceName(userAgent: string): string {
  const names: [RegExp, string][] = [
    [/iPhone/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"],
    [/Windows/, "Windows"], [/Macintosh/, "Mac"],
  ];
  return names.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "Outro aparelho";
}
