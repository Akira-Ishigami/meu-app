/** Só os endereços do próprio Claude podem receber autorização para ler e gravar no app. */
export function isClaudeAddress(address: string): boolean {
  try {
    const { protocol, hostname } = new URL(address);
    return protocol === "https:" && (hostname === "claude.ai" || hostname === "claude.com");
  } catch {
    return false;
  }
}

/** Conversa nova no Claude com a pergunta já escrita. Cita o app para ele usar o conector. */
export function askUrl(text: string) {
  const question = `No Meu Dia: ${text.trim()}`;
  return { question, url: `https://claude.ai/new?${new URLSearchParams({ q: question })}` };
}
