"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ChatEvent } from "@/app/api/assistente/route";
import { clearChat } from "@/lib/actions/life";
import { askUrl } from "@/lib/claude-address";
import { compressPhoto, PHOTO_ERROR } from "@/lib/compress";
import { PageHeader } from "./ui";

export type ChatMessage = { id: string; role: "user" | "assistant"; content: string; photo?: string; actions: string[] };

const IDEAS = [
  "O que tenho para hoje?",
  "Gastei 45 reais no mercado agora",
  "Tenho dentista quinta às 15h",
  "Guardei o passaporte na gaveta do escritório",
  "Como estão meus gastos este mês?",
];

/** Endereços no texto, como as fontes de uma pesquisa, viram links. */
const linked = (text: string) => text.split(/(https?:\/\/\S+)/).map((part, i) =>
  i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer" className="break-all underline underline-offset-4">{part}</a> : part);

export function Chat({ initial, question, ready }: { initial: ChatMessage[]; question: string; ready: boolean }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState(question);
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [opened, setOpened] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);

  async function send(value = text) {
    if (busy || (!value.trim() && !photo)) return;
    if (!ready) {
      // Sem chave, a pergunta vai para o Claude da pessoa, que lê e grava pelo conector. A cópia cobre os aparelhos que abrem com a caixa vazia.
      navigator.clipboard?.writeText(askUrl(value).question).catch(() => {});
      window.open(askUrl(value).url, "_blank", "noopener");
      setOpened(true);
      return;
    }
    const sent = { text: value.trim(), photo };
    const answerId = crypto.randomUUID();
    const patch = (change: (m: ChatMessage) => ChatMessage) => setMessages((list) => list.map((m) => (m.id === answerId ? change(m) : m)));
    setMessages((list) => [
      ...list,
      { id: crypto.randomUUID(), role: "user", content: sent.text, photo: sent.photo || undefined, actions: [] },
      { id: answerId, role: "assistant", content: "", actions: [] },
    ]);
    setText("");
    setPhoto("");
    setError(undefined);
    setBusy(true);
    try {
      const response = await fetch("/api/assistente", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: sent.text, photo: sent.photo || undefined }),
      });
      if (!response.ok || !response.body) {
        const problem = await response.json().catch(() => null);
        // Não chegou a ser enviada: devolve o texto para a pessoa não digitar de novo.
        setMessages((list) => list.slice(0, -2));
        setText(sent.text);
        setPhoto(sent.photo);
        setError(problem?.error ?? "Não foi possível enviar. Tente de novo.");
        return;
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line) as ChatEvent;
          if (event.type === "text") patch((m) => ({ ...m, content: m.content + event.text }));
          else if (event.type === "action") patch((m) => ({ ...m, actions: [...m.actions, event.text] }));
          else if (event.type === "error") setError(event.text);
          else finished = true;
        }
      }
      if (!finished) setError("A resposta foi interrompida. Confira o que foi gravado antes de repetir.");
    } catch {
      setError("A conexão caiu. Confira o que foi gravado antes de repetir.");
    } finally {
      setMessages((list) => list.filter((m) => m.role === "user" || m.content || m.actions.length));
      setBusy(false);
      router.refresh();
    }
  }

  async function restart() {
    if (!window.confirm("Começar uma conversa nova? O que já foi gravado no app continua.")) return;
    const result = await clearChat().catch(() => ({ error: "Não foi possível limpar. Tente de novo." }));
    if (result.error) return setError(result.error);
    setMessages([]);
    setError(undefined);
  }

  return (
    <>
      <PageHeader title="Claude">
        {messages.length > 0 && <button type="button" className="btn btn-quiet px-3 text-sm" disabled={busy} onClick={restart}>Conversa nova</button>}
      </PageHeader>
      {!ready && (
        <p className="mb-6 rounded-xl bg-surface p-4">
          Escreva aqui e toque em Abrir no Claude: a pergunta segue para o seu app do Claude, com a sua assinatura. A resposta aparece lá, e o que ele anotar aparece aqui. Se ainda não conectou, abra <Link href="/configuracoes/claude" className="underline underline-offset-4">Conectar o Claude</Link>.
        </p>
      )}
      <div className="grid gap-5 pb-40 md:pb-28" aria-live="polite">
        {!messages.length && (
          <div>
            <p className="text-soft">{ready ? "Conte o que aconteceu ou o que não pode esquecer, ou mande uma foto. Eu guardo no lugar certo." : "Conte o que aconteceu ou o que não pode esquecer."}</p>
            <ul className="mt-4 grid justify-items-start gap-2">
              {IDEAS.map((idea) => (
                <li key={idea}><button type="button" onClick={() => setText(idea)} className="btn justify-start border border-line py-2 text-left whitespace-normal">{idea}</button></li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "max-w-[85%] justify-self-end rounded-2xl rounded-br-sm bg-raised px-4 py-2.5" : "max-w-[95%]"}>
            {/* eslint-disable-next-line @next/next/no-img-element -- foto privada, sem otimização no servidor */}
            {m.photo && <img src={m.photo} alt="Foto enviada" className="mb-2 max-h-64 rounded-lg object-contain" />}
            {m.content ? <p className="break-words whitespace-pre-line">{linked(m.content)}</p> : m.role === "assistant" && <p className="text-soft">Pensando...</p>}
            {m.actions.length > 0 && (
              <ul className="mt-2 grid gap-1 border-l-2 border-accent pl-3 text-sm">
                {m.actions.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            )}
          </div>
        ))}
        {opened && <p role="status" className="text-soft">Pergunta enviada para o Claude. Se a caixa de lá abrir vazia, é só colar: o texto já está copiado.</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div ref={end} className="scroll-mb-44" />
      </div>

      <form
        className="chat-bar fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 border-t border-line bg-ground px-4 py-3 md:bottom-0 md:left-56"
        onSubmit={(event) => { event.preventDefault(); send(); }}
      >
        <div className="mx-auto max-w-2xl">
          {photo && (
            <div className="mb-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- pré-visualização local */}
              <img src={photo} alt="Foto a enviar" className="size-14 rounded-lg object-cover" />
              <button type="button" className="btn btn-quiet px-3 text-sm" onClick={() => setPhoto("")}>Remover foto</button>
            </div>
          )}
          <div className="flex items-end gap-2">
            {ready && <label className="btn shrink-0 cursor-pointer border border-line px-3 has-focus-visible:outline-2 has-focus-visible:outline-accent">
              Foto
              <input type="file" accept="image/*" className="sr-only" onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try { setPhoto(await compressPhoto(file)); setError(undefined); } catch { setError(PHOTO_ERROR); }
              }} />
            </label>}
            <textarea
              rows={1} value={text} onChange={(event) => setText(event.target.value)} maxLength={8000}
              placeholder="Escreva para o Claude" aria-label="Mensagem para o Claude" className="field-sizing-content max-h-40 resize-none"
              onKeyDown={(event) => {
                // No computador, Enter envia. No celular, o teclado usa Enter para quebrar linha.
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { event.preventDefault(); send(); }
              }}
            />
            <button className="btn btn-primary shrink-0" disabled={busy || (!text.trim() && !photo)}>{busy ? "..." : ready ? "Enviar" : "Abrir no Claude"}</button>
          </div>
        </div>
      </form>
    </>
  );
}
