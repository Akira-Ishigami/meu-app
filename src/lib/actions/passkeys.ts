"use server";

import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { cookies, headers } from "next/headers";
import { CHALLENGE_COOKIE, cookieOptions, sign, verify } from "@/lib/lock";
import { requireSession, unwrap } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { deviceName, relyingParty } from "@/lib/webauthn";
import { done, fail, setArchived } from "./shared";

export async function startPasskey() {
  const { supabase, userId, email } = await requireSession();
  const { rpID } = await relyingParty();
  const keys = unwrap(await supabase.from("passkeys").select("credential_id, transports").is("archived_at", null)) ?? [];
  const options = await generateRegistrationOptions({
    rpName: "Meu Dia",
    rpID,
    userName: email,
    userID: new TextEncoder().encode(userId),
    attestationType: "none",
    excludeCredentials: keys.map((k) => ({ id: k.credential_id, transports: k.transports })),
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      residentKey: "preferred",
      userVerification: "required",
    },
  });
  (await cookies()).set(CHALLENGE_COOKIE, sign("register", options.challenge, 300), cookieOptions);
  return options;
}

export async function finishPasskey(response: RegistrationResponseJSON): Promise<ActionResult> {
  const { supabase } = await requireSession();
  const store = await cookies();
  const challenge = verify("register", store.get(CHALLENGE_COOKIE)?.value);
  store.delete(CHALLENGE_COOKIE);
  if (!challenge) return { error: "O pedido expirou. Tente de novo." };

  const { rpID, origin } = await relyingParty();
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  }).catch((error: Error) => {
    console.error("[biometria]", error.message);
    return null;
  });
  if (!result?.verified) return { error: "Não foi possível confirmar a biometria deste aparelho." };

  const { credential } = result.registrationInfo;
  const { error } = await supabase.from("passkeys").insert({
    credential_id: credential.id,
    public_key: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: credential.transports ?? [],
    device_name: deviceName((await headers()).get("user-agent") ?? ""),
  });
  return error ? fail(error) : done();
}

export async function removePasskey(id: string) {
  return setArchived("passkeys", id, true);
}
