// Mapa dos locais de estoque do Sankhya para os 4 estoques do sistema. Só administradores (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerMapa, salvarMapa, type MapaLocal } from "@/lib/servidor/leitura-sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";
import { ESTOQUES_COMPRAS, type TipoEstoque } from "@/lib/tipos";

const SEM_CACHE = { "Cache-Control": "no-store" };

function erro(e: unknown) {
  if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
  const msg = e instanceof Error ? e.message : "erro";
  console.error("[sankhya/mapa]", msg);
  const semTabela = /mapa_estoques/.test(msg) && /does not exist|not find|schema cache/i.test(msg);
  return Response.json(
    { erro: semTabela ? "Rode no Supabase o arquivo supabase/atualizacao-06-dados-sankhya.sql." : "Erro interno" },
    { status: 500, headers: SEM_CACHE },
  );
}

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "O banco de dados ainda não foi ligado." }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    return Response.json({ mapa: await lerMapa() }, { headers: SEM_CACHE });
  } catch (e) {
    return erro(e);
  }
}

export async function PUT(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "O banco de dados ainda não foi ligado." }, { status: 503, headers: SEM_CACHE });
  try {
    const admin = await exigirAdmin(req);
    const corpo = (await req.json().catch(() => null)) as { mapa?: unknown } | null;
    if (!corpo || !Array.isArray(corpo.mapa) || corpo.mapa.length > 500) {
      return Response.json({ erro: "Mapa inválido" }, { status: 400, headers: SEM_CACHE });
    }
    const mapa: MapaLocal[] = [];
    for (const m of corpo.mapa as Record<string, unknown>[]) {
      const codlocal = Number(m?.codlocal);
      const estoque = m?.estoque as TipoEstoque;
      if (!Number.isInteger(codlocal) || !ESTOQUES_COMPRAS.includes(estoque)) {
        return Response.json({ erro: "Mapa inválido" }, { status: 400, headers: SEM_CACHE });
      }
      mapa.push({ codlocal, estoque, descricao: typeof m.descricao === "string" ? m.descricao.slice(0, 120) : null });
    }
    await salvarMapa(mapa, admin.email);
    return Response.json({ ok: true, mensagem: `Mapa salvo: ${mapa.length} local(is).` }, { headers: SEM_CACHE });
  } catch (e) {
    return erro(e);
  }
}
