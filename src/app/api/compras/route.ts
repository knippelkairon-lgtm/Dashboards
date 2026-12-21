import { obterPainelCompras } from "@/lib/dados";
import { marcarVistos } from "@/lib/servidor/registros";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export async function GET() {
  const painel = await obterPainelCompras();
  // Guarda quando cada alerta apareceu pela primeira vez (base do tempo de resposta).
  if (supabaseConfigurado()) {
    await marcarVistos(painel.alertas.map((a) => a.id)).catch((e) => console.error("[vistos]", e));
  }
  return Response.json(painel, { headers: { "Cache-Control": "no-store" } });
}
