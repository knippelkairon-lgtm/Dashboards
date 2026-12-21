import { obterPainelCompras } from "@/lib/dados";
import { ErroAcesso, exigirTela } from "@/lib/servidor/auth";
import { marcarVistos } from "@/lib/servidor/registros";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

const SEM_CACHE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  // Com o banco ligado, só quem fez login e tem acesso a esta tela vê os dados.
  if (supabaseConfigurado()) {
    try {
      await exigirTela(req, "compras");
    } catch (e) {
      const status = e instanceof ErroAcesso ? e.status : 500;
      return Response.json({ ok: false, mensagem: e instanceof ErroAcesso ? e.message : "Erro inesperado" }, { status, headers: SEM_CACHE });
    }
  }
  const painel = await obterPainelCompras();
  // Guarda quando cada alerta apareceu pela primeira vez (base do tempo de resposta).
  if (supabaseConfigurado()) {
    await marcarVistos(painel.alertas.map((a) => a.id)).catch((e) => console.error("[vistos]", e));
  }
  return Response.json(painel, { headers: SEM_CACHE });
}
