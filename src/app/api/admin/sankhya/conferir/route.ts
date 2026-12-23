// TEMPORÁRIO: lista os locais do Sankhya que têm estoque (nome, quantidade, nº de produtos),
// marcando os já mapeados. Serve para decidir quais locais entram em cada estoque. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerMapa } from "@/lib/servidor/leitura-sankhya";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";
import { NOMES_ESTOQUE } from "@/lib/tipos";

export const maxDuration = 120;
const SEM_CACHE = { "Cache-Control": "no-store" };
const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."))) || 0;
const txt = (v: unknown) => String(v ?? "").trim();

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const mapa = await lerMapa();
    const estoqueDoLocal = new Map(mapa.map((m) => [m.codlocal, m.estoque]));

    // Estoque por local (produtos próprios), com nome do local.
    const linhas = await consultar(
      `SELECT E.CODLOCAL, L.DESCRLOCAL, SUM(E.ESTOQUE - E.RESERVADO) AS QTD, COUNT(DISTINCT E.CODPROD) AS NPROD
       FROM TGFEST E JOIN TGFLOC L ON L.CODLOCAL = E.CODLOCAL
       WHERE E.CODPARC = 0 AND E.TIPO = 'P'
       GROUP BY E.CODLOCAL, L.DESCRLOCAL`,
    );

    const locais = linhas
      .map((l) => {
        const cod = num(l.CODLOCAL);
        const estoque = estoqueDoLocal.get(cod);
        return {
          codlocal: cod,
          nome: txt(l.DESCRLOCAL),
          quantidade: Math.round(num(l.QTD)),
          produtos: Math.round(num(l.NPROD)),
          mapeadoComo: estoque ? NOMES_ESTOQUE[estoque] : null,
        };
      })
      .filter((l) => l.quantidade > 0 || l.mapeadoComo)
      .sort((a, b) => b.quantidade - a.quantidade);

    return Response.json(
      {
        mapeados: locais.filter((l) => l.mapeadoComo),
        naoMapeadosComEstoque: locais.filter((l) => !l.mapeadoComo),
      },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 400) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
