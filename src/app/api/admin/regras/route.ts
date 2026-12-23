// Regras de cálculo: ler e salvar. Só administradores com verificação em duas etapas.
import { validarRegras } from "@/lib/regras";
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerRegras, salvarRegras } from "@/lib/servidor/regras-salvas";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

const SEM_CACHE = { "Cache-Control": "no-store" };

function erro(e: unknown) {
  if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
  const msg = e instanceof Error ? e.message : "erro";
  console.error("[regras]", msg);
  const semTabela = /regras_negocio/.test(msg) && /does not exist|not find|schema cache/i.test(msg);
  return Response.json(
    { erro: semTabela ? "Rode no Supabase o arquivo supabase/atualizacao-07-regras.sql." : "Erro interno" },
    { status: 500, headers: SEM_CACHE },
  );
}

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "O banco de dados ainda não foi ligado." }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    return Response.json({ regras: await lerRegras() }, { headers: SEM_CACHE });
  } catch (e) {
    return erro(e);
  }
}

export async function PUT(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "O banco de dados ainda não foi ligado." }, { status: 503, headers: SEM_CACHE });
  try {
    const admin = await exigirAdmin(req);
    const r = validarRegras(await req.json().catch(() => null));
    if (typeof r === "string") return Response.json({ erro: r }, { status: 400, headers: SEM_CACHE });
    await salvarRegras(r, admin.email);
    return Response.json({ ok: true, mensagem: "Regras salvas. Valem a partir da próxima atualização das telas." }, { headers: SEM_CACHE });
  } catch (e) {
    return erro(e);
  }
}
