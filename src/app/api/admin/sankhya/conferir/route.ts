// TEMPORÁRIO: histórico cru de compras dos itens, para conferir o fornecedor. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerDadosSankhya } from "@/lib/servidor/leitura-sankhya";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 120;
const SEM_CACHE = { "Cache-Control": "no-store" };
const txt = (v: unknown) => String(v ?? "").trim();

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const n = Math.min(50, Math.max(1, Number(new URL(req.url).searchParams.get("n")) || 20));

    const { compras } = await lerDadosSankhya();
    if (!compras) return Response.json({ erro: "Sem dados guardados." }, { status: 400, headers: SEM_CACHE });
    const amostra = compras.itens.filter((it) => it.fornecedor.codigo).slice(0, n);
    const codigos = [...new Set(amostra.map((a) => Math.trunc(Number(a.codigo))))].filter((c) => Number.isFinite(c));

    const linhas = await consultar(
      `SELECT I.CODPROD, C.CODPARC, P.NOMEPARC, C.DTNEG, C.TIPMOV, C.STATUSNOTA
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA JOIN TGFPAR P ON P.CODPARC = C.CODPARC
       WHERE C.TIPMOV = 'C' AND I.CODPROD IN (${codigos.join(", ")})
       ORDER BY I.CODPROD`,
    );

    const porCod = new Map<string, { parc: string; nome: string; dt: string; status: string }[]>();
    for (const l of linhas) {
      const cod = txt(l.CODPROD);
      if (!porCod.has(cod)) porCod.set(cod, []);
      porCod.get(cod)!.push({ parc: txt(l.CODPARC), nome: txt(l.NOMEPARC), dt: txt(l.DTNEG), status: txt(l.STATUSNOTA) });
    }

    const itens = amostra.map((a) => ({
      codigo: a.codigo,
      nome: a.nome.slice(0, 30),
      fornecedorNaTela: `${a.fornecedor.nome} (cod ${a.fornecedor.codigo})`,
      compras: (porCod.get(a.codigo) ?? []).slice(0, 6),
    }));

    return Response.json({ amostraDeDatas: linhas.slice(0, 3).map((l) => txt(l.DTNEG)), itens }, { headers: SEM_CACHE });
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 300) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
