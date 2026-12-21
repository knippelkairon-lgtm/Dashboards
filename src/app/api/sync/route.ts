// Sincronização Sankhya -> Supabase.
// Roda sozinha às 7h e às 13h (horário de Brasília) pelo agendador da Vercel (vercel.json → schedules).
import { obterSegredo } from "@/lib/servidor/segredos";
import { supabaseAdmin, supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 300;

interface Resultado {
  ok: boolean;
  mensagem: string;
}

async function sincronizar(): Promise<Resultado> {
  const sankhyaUrl = await obterSegredo("SANKHYA_URL").catch(() => null);
  if (!sankhyaUrl) return { ok: false, mensagem: "Chaves do Sankhya ainda não cadastradas. Painéis seguem com dados de exemplo." };
  // TODO (fase Sankhya): rodar as consultas do dashboard do Rogers e gravar no Supabase.
  return { ok: false, mensagem: "Leitura do Sankhya ainda não construída. Painéis seguem com dados de exemplo." };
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
