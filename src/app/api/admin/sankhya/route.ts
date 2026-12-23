// "Testar conexão com o Sankhya": só administradores com verificação em duas etapas.
// Faz o login e lista empresas e locais de estoque (só leitura). Nunca devolve chaves.
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { ErroSankhya, consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 60;

const SEM_CACHE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "O banco de dados ainda não foi ligado." }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const empresas = await consultar("SELECT CODEMP, NOMEFANTASIA FROM TSIEMP ORDER BY CODEMP");
    const locais = await consultar("SELECT CODLOCAL, DESCRLOCAL, ANALITICO, ATIVO FROM TGFLOC ORDER BY CODLOCAL");
    return Response.json(
      {
        ok: true,
        mensagem: `Conectado ao Sankhya: ${empresas.length} empresa(s) e ${locais.length} local(is) de estoque.`,
        empresas,
        locais,
      },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    if (e instanceof ErroSankhya) return Response.json({ erro: e.message, etapa: e.etapa }, { status: 502, headers: SEM_CACHE });
    console.error("[sankhya]", e instanceof Error ? e.message : "erro");
    return Response.json({ erro: "Erro interno" }, { status: 500, headers: SEM_CACHE });
  }
}
