// TEMPORÁRIO: confere o estoque mostrado na tela contra o Sankhya ao vivo. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerDadosSankhya, lerMapa } from "@/lib/servidor/leitura-sankhya";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";
import { NOMES_ESTOQUE, type TipoEstoque } from "@/lib/tipos";

export const maxDuration = 120;
const SEM_CACHE = { "Cache-Control": "no-store" };
const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."))) || 0;

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const n = Math.min(50, Math.max(1, Number(new URL(req.url).searchParams.get("n")) || 20));

    const [{ compras }, mapa] = await Promise.all([lerDadosSankhya(), lerMapa()]);
    if (!compras) return Response.json({ erro: "Sem dados guardados. Rode 'Ler o Sankhya agora' antes." }, { status: 400, headers: SEM_CACHE });
    const tipoDoLocal = new Map(mapa.map((m) => [m.codlocal, m.estoque]));
    const locais = mapa.map((m) => Math.trunc(m.codlocal)).join(", ");

    // Pega uma amostra com variedade de estoques (os primeiros de cada), até n itens.
    const porEstoque = new Map<TipoEstoque, typeof compras.itens>();
    for (const it of compras.itens) {
      if (!porEstoque.has(it.estoque)) porEstoque.set(it.estoque, []);
      porEstoque.get(it.estoque)!.push(it);
    }
    const amostra: typeof compras.itens = [];
    let i = 0;
    while (amostra.length < n) {
      let adicionou = false;
      for (const lista of porEstoque.values()) {
        if (lista[i]) {
          amostra.push(lista[i]);
          adicionou = true;
          if (amostra.length >= n) break;
        }
      }
      if (!adicionou) break;
      i++;
    }

    // Estoque AO VIVO no Sankhya para esses códigos, nos locais mapeados (mesma definição da leitura).
    const codigos = [...new Set(amostra.map((a) => a.codigo))].map((c) => Math.trunc(Number(c))).filter((c) => Number.isFinite(c));
    const linhas = await consultar(
      `SELECT E.CODPROD, E.CODLOCAL, SUM(E.ESTOQUE - E.RESERVADO) AS QTD
       FROM TGFEST E
       WHERE E.CODLOCAL IN (${locais}) AND E.CODPARC = 0 AND E.TIPO = 'P' AND E.CODPROD IN (${codigos.join(", ")})
       GROUP BY E.CODPROD, E.CODLOCAL`,
    );

    // Soma por código + estoque, do jeito que a leitura faz.
    const vivo = new Map<string, number>();
    for (const l of linhas) {
      const tipo = tipoDoLocal.get(num(l.CODLOCAL));
      if (!tipo) continue;
      const chave = `${String(l.CODPROD).trim()}|${tipo}`;
      vivo.set(chave, (vivo.get(chave) ?? 0) + Math.max(0, num(l.QTD)));
    }

    let batem = 0;
    const itens = amostra.map((a) => {
      const sankhyaAgora = Math.max(0, vivo.get(`${a.codigo}|${a.estoque}`) ?? 0);
      const diff = Math.round((sankhyaAgora - a.quantidade) * 100) / 100;
      const bate = Math.abs(diff) < 0.5;
      if (bate) batem++;
      return {
        codigo: a.codigo,
        nome: a.nome,
        estoque: NOMES_ESTOQUE[a.estoque],
        estoqueNaTela: Math.round(a.quantidade * 100) / 100,
        estoqueSankhyaAgora: Math.round(sankhyaAgora * 100) / 100,
        diferenca: diff,
        bate,
      };
    });

    return Response.json(
      { lidoEm: compras.geradoEm, conferidos: itens.length, batem, divergem: itens.length - batem, itens },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 300) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
