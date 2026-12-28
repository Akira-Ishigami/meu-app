import { publicUrl } from "@/lib/public-url";
import { supabaseEnv } from "@/lib/supabase/env";

/** Diz ao Claude onde pedir autorização (RFC 9728). Quem emite os tokens é o Supabase. */
export function GET(request: Request) {
  return Response.json({
    resource: `${publicUrl(request)}/api/mcp`,
    resource_name: "Meu Dia",
    authorization_servers: [`${supabaseEnv().url}/auth/v1`],
    bearer_methods_supported: ["header"],
  }, { headers: { "Access-Control-Allow-Origin": "*" } });
}
