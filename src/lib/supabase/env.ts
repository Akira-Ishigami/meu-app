/** Com APP_OWNER_ID definido, só essa conta usa o app, mesmo que o projeto tenha outras. */
export const isOwner = (userId: string) => !process.env.APP_OWNER_ID || process.env.APP_OWNER_ID === userId;

export function supabaseEnv() {
  // O Next só embute NEXT_PUBLIC_* quando o nome aparece escrito por inteiro.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Configure as variáveis do Supabase no .env.local (veja .env.example).");
  // Em um projeto dividido com outro sistema, o app fica em um esquema só dele. O tipo não muda: as tabelas são as mesmas.
  const db = { schema: (process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "public") as "public" };
  return { url, key, db };
}
