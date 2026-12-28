export function supabaseEnv() {
  // O Next só embute NEXT_PUBLIC_* quando o nome aparece escrito por inteiro.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Configure as variáveis do Supabase no .env.local (veja .env.example).");
  return { url, key };
}
