import type { Metadata } from "next";
import { headers } from "next/headers";
import { ActionButton } from "@/components/actions";
import { CopyText } from "@/components/copy-text";
import { FormSheet } from "@/components/form-sheet";
import { SongButtons } from "@/components/music";
import { MusicHub } from "@/components/music-hub";
import { RadioPanel } from "@/components/radio-panel";
import { SpotifyLogin, YouTubeLogin } from "@/components/spotify-login";
import { SpotifyLibrary } from "@/components/spotify-library";
import { YouTubeContinue, YouTubeLibrary } from "@/components/youtube-library";
import { Field, PageHeader, Section } from "@/components/ui";
import { disconnectSpotify, disconnectYouTube } from "@/lib/actions/me";
import { kindLabel, SOURCES, type Song, type Source } from "@/lib/music";
import { act } from "@/lib/offline/act";
import { redirectUri, spotifyStatus } from "@/lib/spotify-account";
import { requireUser, unwrap } from "@/lib/supabase/server";
import { YOUTUBE_CALLBACK, youtubeStatus } from "@/lib/youtube-account";

export const metadata: Metadata = { title: "Música" };

const RESULT: Record<string, string> = {
  negou: "Você cancelou a autorização no Spotify. Nada foi conectado.",
  falhou: "A conexão não foi concluída. Confira o código e o endereço de retorno no painel do Spotify e tente de novo.",
};

const YOUTUBE_RESULT: Record<string, string> = {
  negou: "Você cancelou a autorização no Google. Nada foi conectado.",
  falhou: "A conexão não foi concluída. Confira os dois códigos e o endereço de retorno no Google e, na tela de permissão, deixe marcado o acesso ao YouTube.",
};

const NOTE: Record<Source, (connected: boolean) => string> = {
  spotify: (connected) => (connected ? "Tocam pela sua conta." : "Sem conectar, o Spotify costuma liberar só um trecho."),
  youtube: () => "Minimize o vídeo para ele tocar num cantinho enquanto você usa o app. Com a tela desligada e sem anúncio, só no app do YouTube com a assinatura Premium.",
};

const GoogleLink = ({ to, children }: { to: string; children: string }) => <a className="underline underline-offset-4" href={`https://console.cloud.google.com/${to}`} target="_blank" rel="noopener noreferrer">{children}</a>;

export default async function MusicPage({ searchParams }: PageProps<"/musica">) {
  const { spotify: result, youtube: youtubeResult } = await searchParams;
  const supabase = await requireUser();
  const [songResult, { clientId, connected, renew }, youtube, head] = await Promise.all([
    supabase.from("songs").select("id, title, source, kind, media_id").is("archived_at", null).order("created_at", { ascending: false }).returns<Song[]>(),
    spotifyStatus(supabase),
    youtubeStatus(supabase),
    headers(),
  ]);
  const songs = unwrap(songResult) ?? [];
  const host = head.get("x-forwarded-host") ?? head.get("host") ?? "";
  const local = /^(localhost|127\.)/.test(host);
  const origin = `${local ? "http" : "https"}://${host}`;
  const problem = typeof result === "string" && !connected ? RESULT[result] : undefined;

  const setup = (label: string, className?: string) => (
    <FormSheet title="Conectar ao Spotify" trigger={label} triggerClassName={className} action={act("saveSpotifyClient")}>
      <p className="text-soft">O Spotify pede que cada app pessoal tenha um código. É de graça, se faz uma vez, e a sua conta precisa ser Premium.</p>
      <ol className="grid list-decimal gap-3 pl-5">
        <li>Abra o <a className="underline underline-offset-4" href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">painel do Spotify</a>, entre com a sua conta e toque em Create app.</li>
        <li>Nome e descrição: Meu Dia. Em Redirect URI, cole este endereço:
          <div className="mt-2"><CopyText text={redirectUri(origin)} /></div>
        </li>
        <li>Salve, copie o Client ID e cole aqui. Ao salvar, o login do Spotify abre sozinho.</li>
      </ol>
      <Field label="Client ID"><input name="client_id" required autoComplete="off" autoCapitalize="off" spellCheck={false} defaultValue={clientId} /></Field>
      <p className="text-sm text-soft">Não copie o Client Secret: o app não precisa dele.</p>
    </FormSheet>
  );

  const saved = (source: Source) => {
    const list = songs.filter((s) => s.source === source);
    const { label } = SOURCES[source];
    return (
      <Section title="Links guardados">
        {list.length ? (
          <ul className="rise mt-2 grid gap-3 lg:grid-cols-2">
            {list.map((song) => (
              <li key={song.id} className="rounded-2xl bg-surface p-4">
                <p className="text-sm text-soft">{kindLabel(song)}</p>
                <h3 className="font-display text-xl font-semibold break-words">{song.title}</h3>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <SongButtons song={song} connected={connected} />
                  <span className="-ml-3 inline-flex"><ActionButton confirm="Apagar?" action={act("archiveItem", "songs", song.id, true)}>Apagar</ActionButton></span>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1 border-y border-line py-6 text-soft">Nenhum link do {label} ainda. Toque em Adicionar e cole um.</p>}
        <p className="mt-3 text-sm text-soft">{NOTE[source](connected)}</p>
      </Section>
    );
  };

  const library = connected ? <SpotifyLibrary /> : (
        <div className="grid justify-items-start gap-3 rounded-2xl bg-surface p-4">
          <h2 className="font-display text-xl font-semibold">{clientId ? "Falta autorizar" : "Suas músicas do Spotify"}</h2>
          <p className="text-soft">{clientId ? "Entre no Spotify e permita que o Meu Dia veja suas playlists e toque." : "Conecte a sua conta para ver playlists e curtidas aqui e tocar as músicas inteiras."}</p>
          {problem && <p role="alert" className="text-danger">{problem}</p>}
          {/* Link comum: o Spotify abre fora do app, sem carregamento antecipado. */}
          {clientId ? <a href="/api/spotify/entrar" className="btn btn-accent">Entrar no Spotify</a> : setup("Conectar Spotify", "btn btn-accent")}
          {clientId && setup("Trocar o código", "text-sm text-soft underline underline-offset-4 min-h-10")}
        </div>
      );
  const leave = connected && <div className="mt-4 -ml-3"><ActionButton confirm="Desconectar o Spotify deste app?" action={disconnectSpotify}>Desconectar Spotify</ActionButton></div>;

  const youtubeSetup = (label: string, className?: string) => (
    <FormSheet title="Conectar ao YouTube" trigger={label} triggerClassName={className} action={act("saveYouTubeClient")}>
      <p className="text-soft">O Google pede que cada app pessoal tenha os próprios códigos. É de graça e se faz uma vez. No computador é mais fácil, e vale também no celular.</p>
      <ol className="grid list-decimal gap-3 pl-5">
        <li>Abra o <GoogleLink to="projectcreate">Google Cloud</GoogleLink>, entre com a conta em que você usa o YouTube e crie um projeto chamado Meu Dia.</li>
        <li>Ative a <GoogleLink to="apis/library/youtube.googleapis.com">YouTube Data API v3</GoogleLink>.</li>
        <li>Abra a <GoogleLink to="auth/overview/personal">tela de login do app</GoogleLink> e preencha nome e e-mail. Escolha o público Pessoal. Se só houver Externo, use ele e depois, em Público, toque em Publicar aplicativo: sem isso o login cai a cada 7 dias.</li>
        <li>Em <GoogleLink to="auth/clients">Clientes</GoogleLink>, crie um cliente do tipo Aplicativo da Web. Em URIs de redirecionamento autorizados, cole:
          <div className="mt-2"><CopyText text={origin + YOUTUBE_CALLBACK} label="Endereço de retorno" /></div>
        </li>
        <li>Copie os dois códigos para cá. Ao salvar, o login do Google abre sozinho.</li>
      </ol>
      <Field label="ID do cliente"><input name="client_id" required autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="....apps.googleusercontent.com" defaultValue={youtube.clientId} /></Field>
      <Field label="Chave secreta do cliente">{/* Campo de senha faria o navegador preencher com o login salvo. */}<input name="client_secret" required autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="GOCSPX-..." style={{ WebkitTextSecurity: "disc" } as React.CSSProperties} /></Field>
      <p className="text-sm text-soft">A chave fica cifrada. O app só lê: não publica, não curte e não apaga nada no seu YouTube.</p>
    </FormSheet>
  );
  const youtubeProblem = typeof youtubeResult === "string" ? YOUTUBE_RESULT[youtubeResult] : youtube.ended ? "A conexão terminou. Entre de novo." : undefined;
  const youtubeLibrary = youtube.connected ? <YouTubeLibrary /> : (
    <div className="grid justify-items-start gap-3 rounded-2xl bg-surface p-4">
      <h2 className="font-display text-xl font-semibold">{youtube.clientId ? "Falta entrar" : "Seu YouTube aqui"}</h2>
      <p className="text-soft">{youtube.clientId ? "Entre com o Google e permita que o Meu Dia veja o seu YouTube." : "Entre com a sua conta para ver aqui suas playlists, vídeos curtidos e canais inscritos."}</p>
      {youtubeProblem && <p role="alert" className="text-danger">{youtubeProblem}</p>}
      {youtube.clientId ? <a href="/api/youtube/entrar" className="btn btn-accent">Entrar com o Google</a> : youtubeSetup("Conectar YouTube", "btn btn-accent")}
      {youtube.clientId && youtubeSetup("Trocar os códigos", "text-sm text-soft underline underline-offset-4 min-h-10")}
    </div>
  );
  const youtubeLeave = youtube.connected && <div className="mt-4 -ml-3"><ActionButton confirm="Desconectar o YouTube deste app?" action={disconnectYouTube}>Desconectar YouTube</ActionButton></div>;

  return (
    <>
      <PageHeader title="Música">
        <FormSheet title="Guardar um link" trigger="Adicionar" action={act("saveSong")}>
          <Field label="Link da música, álbum, playlist ou vídeo"><input name="link" required inputMode="url" autoCapitalize="off" placeholder="https://" /></Field>
          <p className="text-sm text-soft">Vale Spotify e YouTube. Lá, toque em Compartilhar e em Copiar link.</p>
          <Field label="Nome (opcional)"><input name="title" maxLength={200} placeholder="Para focar" /></Field>
        </FormSheet>
      </PageHeader>

      <SpotifyLogin clientId={clientId} renew={renew && !result} />
      <YouTubeLogin clientId={youtube.clientId} />
      <MusicHub panels={{ spotify: <>{library}{saved("spotify")}{leave}</>, youtube: <><YouTubeContinue />{youtubeLibrary}{saved("youtube")}{youtubeLeave}</>, radio: <RadioPanel /> }} />
    </>
  );
}
