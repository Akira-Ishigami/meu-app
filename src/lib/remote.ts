/** Busca em site de fora: espera pouco, e a mesma resposta serve por alguns minutos. */
export async function getText(url: string, seconds: number): Promise<string> {
  const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; leitor pessoal)" }, signal: AbortSignal.timeout(7000), next: { revalidate: seconds } });
  if (!response.ok) throw new Error(`${new URL(url).hostname} respondeu ${response.status}`);
  return response.text();
}
export const getJson = async (url: string, seconds: number): Promise<unknown> => JSON.parse(await getText(url, seconds));

const memory = new Map<string, { at: number; value: unknown }>();
/** Salvar algo no app descarta as cópias do Next. Esta fica, e também cobre o site que saiu do ar. */
export async function remember<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T | null> {
  const old = memory.get(key) as { at: number; value: T } | undefined;
  if (old && Date.now() - old.at < seconds * 1000) return old.value;
  try {
    const value = await load();
    memory.set(key, { at: Date.now(), value });
    return value;
  } catch (error) {
    console.warn("fonte de fora falhou:", key, error instanceof Error ? error.message : error);
    return old?.value ?? null;
  }
}
