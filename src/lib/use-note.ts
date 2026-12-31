"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { act } from "@/lib/offline/act";
import { noteArgs, queuedItems, ready, run } from "@/lib/offline/outbox";
import type { Note } from "@/lib/types";

export type Draft = { title: string; content: string; tags: string };
type Status = "" | "Salvando..." | "Salvo" | "Salvo no aparelho" | { error: string };

/**
 * Folha que se salva sozinha enquanto a pessoa escreve, também sem internet.
 * `fixed` é a folha com id conhecido antes de existir, como a de um capítulo da Bíblia.
 */
export function useNote(note?: Note, fixed?: { id: string; title: string; tags: string }) {
  const [draft, setDraft] = useState<Draft>({
    title: note?.title ?? fixed?.title ?? "", content: note?.content ?? "", tags: note?.tags.join(", ") ?? fixed?.tags ?? "",
  });
  const router = useRouter();
  const [photo, setPhoto] = useState(note?.photo_id ? `/api/fotos/${note.photo_id}` : undefined);
  const [status, setStatus] = useState<Status>("");
  const noteId = fixed?.id ?? note?.id;
  const create = !note || Boolean(fixed);
  const id = useRef(noteId ?? null);
  const latest = useRef(draft);
  const saved = useRef(JSON.stringify(draft));
  const queue = useRef<Promise<void>>(Promise.resolve());
  const area = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLTextAreaElement>(null);

  const change = useCallback((part: Partial<Draft>) => {
    latest.current = { ...latest.current, ...part };
    setDraft(latest.current);
  }, []);

  // Texto escrito sem internet e ainda não enviado vale mais do que a cópia guardada da tela.
  useEffect(() => {
    const waiting = noteId ?? new URLSearchParams(location.search).get("folha");
    if (!waiting) return;
    let left = false;
    void ready().then(() => {
      if (left) return;
      const queued = queuedItems().find((q) => q.name === "saveNote" && noteArgs(q)[0] === waiting);
      // Já foi enviada: abre a folha de verdade.
      if (!queued) return noteId ? undefined : router.replace(`/anotacoes/${waiting}`);
      const { title, content, tags, photo } = noteArgs(queued)[1];
      id.current = waiting;
      saved.current = JSON.stringify({ title, content, tags });
      change({ title, content, tags });
      if (photo) setPhoto(photo);
      setStatus("Salvo no aparelho");
    });
    return () => { left = true; };
  }, [noteId, router, change]);

  // Uma gravação por vez, na ordem em que foram feitas.
  const save = useCallback((newPhoto?: string) => {
    queue.current = queue.current.then(async () => {
      const value = latest.current;
      const snapshot = JSON.stringify(value);
      if (!newPhoto && snapshot === saved.current) return;
      if (!value.title.trim() && !value.content.trim()) {
        if (newPhoto) setStatus({ error: "Escreva um título antes de colar a foto." });
        return;
      }
      setStatus("Salvando...");
      const result = await run(act("saveNote", (id.current ??= crypto.randomUUID()), { ...value, photo: newPhoto, create }))
        .catch(() => ({ error: "O texto ainda não foi salvo. Tente de novo.", queued: false }));
      if (result.error) return setStatus({ error: result.error });
      saved.current = snapshot;
      if (newPhoto) setPhoto(newPhoto);
      setStatus(result.queued ? "Salvo no aparelho" : "Salvo");
    });
    return queue.current;
  }, [create]);

  useEffect(() => {
    // A folha cresce com o título e com o texto.
    for (const element of [heading.current, area.current]) {
      if (!element) continue;
      element.style.height = "0";
      element.style.height = `${element.scrollHeight}px`;
    }
    const timer = setTimeout(save, 1000);
    return () => clearTimeout(timer);
  }, [draft, save]);

  useEffect(() => {
    const flush = () => { if (document.visibilityState === "hidden") save(); };
    const warn = (event: BeforeUnloadEvent) => { if (JSON.stringify(latest.current) !== saved.current) event.preventDefault(); };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("beforeunload", warn);
      save();
    };
  }, [save]);

  return { draft, change, photo, status, setStatus, save, area, heading };
}
