// Sincronização Sankhya -> Supabase. Será chamada pelo cron e pelo botão "Atualizar agora".
import { integracaoConfigurada } from "@/lib/dados";

export async function POST() {
  const st = integracaoConfigurada();
  if (!st.sankhya || !st.supabase) {
    return Response.json(
      { ok: false, mensagem: "Sankhya e Supabase ainda não configurados. Usando dados de exemplo." },
      { status: 503 },
    );
  }
  // TODO (fase Sankhya): rodar as consultas do dashboard do Rogers e gravar no Supabase.
  return Response.json({ ok: false, mensagem: "Sincronização ainda não implementada." }, { status: 501 });
}
