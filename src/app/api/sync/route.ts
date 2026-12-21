// Sincronização Sankhya -> Supabase. Será chamada pelo cron e pelo botão "Atualizar agora".
import { obterSegredo } from "@/lib/servidor/segredos";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export async function POST(req: Request) {
  // Só o cron da Vercel (CRON_SECRET) pode disparar. O botão da tela passará por login na fase Sankhya.
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return Response.json({ ok: false, mensagem: "Não autorizado" }, { status: 401 });
  }
  const sankhyaOk = supabaseConfigurado() && Boolean(await obterSegredo("SANKHYA_URL").catch(() => null));
  if (!sankhyaOk) {
    return Response.json(
      { ok: false, mensagem: "Sankhya e Supabase ainda não configurados. Usando dados de exemplo." },
      { status: 503 },
    );
  }
  // TODO (fase Sankhya): rodar as consultas do dashboard do Rogers e gravar no Supabase.
  return Response.json({ ok: false, mensagem: "Sincronização ainda não implementada." }, { status: 501 });
}
