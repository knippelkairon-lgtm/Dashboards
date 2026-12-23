// Sincronização Sankhya -> Supabase.
// Roda sozinha às 7h e às 13h (horário de Brasília) pelo agendador da Vercel (vercel.json → schedules).
import { obterPainelTrade } from "@/lib/dados";
import { obterSegredo } from "@/lib/servidor/segredos";
import { gerarSugestoesTrade, textoResumoIA } from "@/lib/servidor/sugestoes";
import { supabaseAdmin, supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 300;

interface Resultado {
  ok: boolean;
  mensagem: string;
}

async function sincronizar(): Promise<Resultado> {
  const sankhyaId = await obterSegredo("SANKHYA_CLIENT_ID").catch(() => null);
  // TODO (fase Sankhya): rodar as consultas do Sankhya e gravar no Supabase antes do agente.
  const sankhya = sankhyaId
    ? "Leitura do Sankhya ainda não construída."
    : "Chaves do Sankhya ainda não cadastradas.";

  // Agente de IA: gera as sugestões do Trade Marketing com os dados atuais (só o que mudou).
  const painel = await obterPainelTrade();
  const ia = await gerarSugestoesTrade(painel.alertas);
  return { ok: Boolean(ia && !ia.falhas.length), mensagem: `${sankhya} ${textoResumoIA(ia)}` };
}

export async function POST(req: Request) {
  // Só o agendador da Vercel (que envia o CRON_SECRET) pode disparar.
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return Response.json({ ok: false, mensagem: "Não autorizado" }, { status: 401 });
  }
  if (!supabaseConfigurado()) {
    return Response.json({ ok: false, mensagem: "Banco não configurado" }, { status: 503 });
  }

  // Cada execução fica registrada na tabela "sincronizacoes" (dá para ver no Supabase se rodou).
  const db = supabaseAdmin();
  const { data: linha } = await db.from("sincronizacoes").insert({}).select("id").single();

  let resultado: Resultado;
  try {
    resultado = await sincronizar();
  } catch (e) {
    console.error("[sync]", e);
    resultado = { ok: false, mensagem: `Falhou: ${(e as Error).message}`.slice(0, 500) };
  }

  if (linha) {
    await db
      .from("sincronizacoes")
      .update({ terminada_em: new Date().toISOString(), ok: resultado.ok, mensagem: resultado.mensagem })
      .eq("id", linha.id);
  }
  console.log("[sync]", resultado.mensagem);
  // 200 mesmo sem Sankhya: o agendamento funcionou; o motivo fica registrado.
  return Response.json(resultado);
}
