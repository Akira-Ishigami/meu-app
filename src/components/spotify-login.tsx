"use client";

import { useEffect, useRef } from "react";

const TRIED = "meu-dia-spotify-renovou";
// A rota leva para fora do app, no site do Spotify: precisa ser uma navegação comum.
// eslint-disable-next-line @next/next/no-location-assign-relative-destination
const login = () => location.assign("/api/spotify/entrar");

/** Abre o login do Google logo depois de salvar os códigos. */
export function YouTubeLogin({ clientId }: { clientId: string }) {
  const last = useRef(clientId);
  useEffect(() => {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (clientId && clientId !== last.current) location.assign("/api/youtube/entrar");
    last.current = clientId;
  }, [clientId]);
  return null;
}

/** Abre a autorização do Spotify sozinho: logo depois de salvar o código e quando a conexão está no fim do prazo. */
export function SpotifyLogin({ clientId, renew }: { clientId: string; renew: boolean }) {
  const last = useRef(clientId);
  useEffect(() => {
    if (clientId && clientId !== last.current) login();
    last.current = clientId;
  }, [clientId]);
  useEffect(() => {
    // Uma tentativa por abertura do app: quem cancelar não fica preso indo e voltando.
    if (!renew || !navigator.onLine || sessionStorage.getItem(TRIED)) return;
    sessionStorage.setItem(TRIED, "1");
    login();
  }, [renew]);
  return null;
}
