import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { CHALLENGE_COOKIE, cookieOptions, needsUnlock, sign, UNLOCK_COOKIE, unlockToken, verify } from "@/lib/lock";
import { getSession } from "@/lib/supabase/server";
import { relyingParty } from "@/lib/webauthn";

// Rotas em vez de ações do servidor: uma ação que grava cookie recarrega a página,
// e o que estava sendo digitado atrás do bloqueio se perderia.

const problem = (error: string, status: number) => NextResponse.json({ error }, { status });
const EXPIRED = "Sua sessão terminou. Entre de novo.";

/** Avisa que o app está em uso e adia o bloqueio. */
export async function GET() {
  const session = await getSession();
  const store = await cookies();
  if (!session || needsUnlock((name) => store.get(name)?.value, session.userId)) return problem("Bloqueado.", 401);
  store.set(UNLOCK_COOKIE, unlockToken(session.userId), cookieOptions);
  return new NextResponse(null, { status: 204 });
}

/** Bloqueia agora. */
export async function DELETE() {
  (await cookies()).delete(UNLOCK_COOKIE);
  return new NextResponse(null, { status: 204 });
}

type Body =
  | { type: "password"; password: string }
  | { type: "options" }
  | { type: "passkey"; response: AuthenticationResponseJSON };

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return problem(EXPIRED, 401);
  const { supabase, userId, email } = session;
  const store = await cookies();
  const body = (await request.json().catch(() => null)) as Body | null;

  if (body?.type === "password") {
    const { error } = await supabase.auth.signInWithPassword({ email, password: String(body.password ?? "") });
    if (error?.code === "invalid_credentials") return problem("Senha incorreta.", 400);
    if (error) {
      console.error("[desbloqueio]", error.code, error.message);
      return problem("Não foi possível conferir a senha agora. Tente em instantes.", 503);
    }
  } else if (body?.type === "options") {
    const { rpID } = await relyingParty();
    const { data, error } = await supabase.from("passkeys").select("credential_id, transports").is("archived_at", null);
    if (error) return problem("Não foi possível iniciar a biometria. Use a senha.", 503);
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "required",
      allowCredentials: data.map((k) => ({ id: k.credential_id, transports: k.transports })),
    });
    store.set(CHALLENGE_COOKIE, sign("auth", options.challenge, 300), cookieOptions);
    return NextResponse.json(options);
  } else if (body?.type === "passkey" && typeof body.response?.id === "string") {
    const challenge = verify("auth", store.get(CHALLENGE_COOKIE)?.value);
    store.delete(CHALLENGE_COOKIE);
    if (!challenge) return problem("O pedido expirou. Tente de novo.", 400);
    const { data: key } = await supabase.from("passkeys").select("*")
      .eq("credential_id", body.response.id).is("archived_at", null).maybeSingle();
    if (!key) return problem("Este aparelho não está cadastrado. Use a senha.", 400);
    const { rpID, origin } = await relyingParty();
    const result = await verifyAuthenticationResponse({
      response: body.response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: key.credential_id,
        publicKey: new Uint8Array(Buffer.from(key.public_key, "base64url")),
        counter: Number(key.counter),
        transports: key.transports,
      },
    }).catch((error: Error) => {
      console.error("[biometria]", error.message);
      return null;
    });
    if (!result?.verified) return problem("Biometria não reconhecida. Use a senha.", 400);
    await supabase.from("passkeys")
      .update({ counter: result.authenticationInfo.newCounter, last_used_at: new Date().toISOString() })
      .eq("id", key.id);
  } else return problem("Pedido inválido.", 400);

  store.set(UNLOCK_COOKIE, unlockToken(userId), cookieOptions);
  return NextResponse.json({});
}
