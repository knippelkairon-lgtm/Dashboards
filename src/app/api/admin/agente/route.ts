// "Gerar sugestões agora": só administradores com verificação em duas etapas.
// Gera de novo todos os grupos (ignora o que já estava salvo).
import { obterPainelTrade } from "@/lib/dados";
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { gerarSugestoesTrade, textoResumoIA } from "@/lib/servidor/sugestoes";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 300;

const SEM_CACHE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "O banco de dados ainda não foi ligado." }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const painel = await obterPainelTrade();
    const r = await gerarSugestoesTrade(painel.alertas, true, painel.regras);
    if (!r) return Response.json({ erro: "Cadastre a chave do Claude antes." }, { status: 400, headers: SEM_CACHE });
    return Response.json({ ok: true, mensagem: textoResumoIA(r), resumo: r }, { headers: SEM_CACHE });
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    console.error("[agente]", e instanceof Error ? e.message : "erro");
    return Response.json({ erro: "Erro interno" }, { status: 500, headers: SEM_CACHE });
  }
}
