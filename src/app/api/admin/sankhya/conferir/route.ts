// TEMPORÁRIO: confere "Pedir X" do Compras contra o Sankhya. Recalcula estoque, consumo diário
// (com a composição venda/requisição/produção) e o "pedir" do zero. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerDadosSankhya, lerMapa } from "@/lib/servidor/leitura-sankhya";
import { lerRegras } from "@/lib/servidor/regras-salvas";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";
import { NOMES_ESTOQUE, type ItemEstoque, type TipoEstoque } from "@/lib/tipos";

export const maxDuration = 160;
const SEM_CACHE = { "Cache-Control": "no-store" };
const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."))) || 0;
const txt = (v: unknown) => String(v ?? "").trim();

type Dialeto = "oracle" | "mssql";
async function pegarDialeto(): Promise<Dialeto> {
  try {
    await consultar("SELECT 1 AS X FROM DUAL");
    return "oracle";
  } catch {
    return "mssql";
  }
}

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const porEstoqueN = Math.min(30, Math.max(1, Number(new URL(req.url).searchParams.get("n")) || 20));

    const [{ compras }, mapa, regras, dialeto] = await Promise.all([lerDadosSankhya(), lerMapa(), lerRegras(), pegarDialeto()]);
    if (!compras) return Response.json({ erro: "Sem dados guardados." }, { status: 400, headers: SEM_CACHE });
    const tipoDoLocal = new Map(mapa.map((m) => [m.codlocal, m.estoque]));
    const locais = mapa.map((m) => Math.trunc(m.codlocal)).join(", ");

    // Amostra: os N maiores "Pedir" de cada estoque (onde o exagero apareceria).
    const pedirPadrao = (it: ItemEstoque) =>
      Math.max(0, Math.ceil(it.consumoDiario * (it.fornecedor.prazoEntregaDias + regras.coberturaAlvoDias) - it.quantidade));
    const amostra: ItemEstoque[] = [];
    for (const est of ["almoxarifado", "revenda", "materia_prima", "loja"] as TipoEstoque[]) {
      const doEst = compras.itens.filter((it) => it.estoque === est).sort((a, b) => pedirPadrao(b) - pedirPadrao(a));
      amostra.push(...doEst.slice(0, porEstoqueN));
    }
    const codigos = [...new Set(amostra.map((a) => Math.trunc(Number(a.codigo))))].filter(Number.isFinite);
    const lista = codigos.join(", ");

    // Estoque ao vivo.
    const estoqueVivo = new Map<string, number>();
    for (const l of await consultar(
      `SELECT E.CODPROD, E.CODLOCAL, SUM(E.ESTOQUE - E.RESERVADO) AS QTD
       FROM TGFEST E WHERE E.CODPARC = 0 AND E.TIPO = 'P' AND E.CODPROD IN (${lista})
       GROUP BY E.CODPROD, E.CODLOCAL`,
    )) {
      const tipo = tipoDoLocal.get(num(l.CODLOCAL));
      if (!tipo) continue;
      estoqueVivo.set(`${txt(l.CODPROD)}|${tipo}`, (estoqueVivo.get(`${txt(l.CODPROD)}|${tipo}`) ?? 0) + Math.max(0, num(l.QTD)));
    }

    // Saídas das últimas 4 semanas (semana<=3), por tipo de movimento, igual à leitura.
    const semana = dialeto === "oracle" ? "FLOOR((TRUNC(SYSDATE) - TRUNC(C.DTNEG)) / 7)" : "(DATEDIFF(DAY, C.DTNEG, GETDATE()) / 7)";
    const diasAtras56 = dialeto === "oracle" ? "(TRUNC(SYSDATE) - 56)" : "DATEADD(DAY,-56,CAST(GETDATE() AS DATE))";
    type Comp = { V: number; Q: number; F: number };
    const saidas = new Map<string, Comp>();
    for (const l of await consultar(
      `SELECT I.CODPROD, I.CODLOCALORIG AS CODLOCAL, C.TIPMOV, SUM(I.QTDNEG) AS QTD
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
       WHERE C.STATUSNOTA = 'L' AND I.ATUALESTOQUE < 0 AND C.TIPMOV IN ('V','Q','F')
         AND C.DTNEG >= ${diasAtras56} AND ${semana} <= 3 AND I.CODLOCALORIG IN (${locais}) AND I.CODPROD IN (${lista})
       GROUP BY I.CODPROD, I.CODLOCALORIG, C.TIPMOV`,
    )) {
      const tipo = tipoDoLocal.get(num(l.CODLOCAL));
      if (!tipo) continue;
      const chave = `${txt(l.CODPROD)}|${tipo}`;
      const c = saidas.get(chave) ?? { V: 0, Q: 0, F: 0 };
      const mv = txt(l.TIPMOV) as keyof Comp;
      if (mv === "V" || mv === "Q" || mv === "F") c[mv] += num(l.QTD);
      saidas.set(chave, c);
    }

    const fator = 15 + regras.coberturaAlvoDias; // prazo provisório 15 + cobertura
    let batem = 0;
    const itens = amostra.map((it) => {
      const chave = `${it.codigo}|${it.estoque}`;
      const est = estoqueVivo.get(chave) ?? 0;
      const c = saidas.get(chave) ?? { V: 0, Q: 0, F: 0 };
      const totalSaidas = c.V + c.Q + c.F;
      const consumoVivo = totalSaidas / 28;
      const pedirVivo = Math.max(0, Math.ceil(consumoVivo * fator - est));
      const pedirTela = pedirPadrao(it);
      const bate = pedirVivo === pedirTela && Math.abs(est - it.quantidade) < 0.5;
      if (bate) batem++;
      const pctProducao = totalSaidas > 0 ? Math.round(((c.Q + c.F) / totalSaidas) * 100) : 0;
      return {
        codigo: it.codigo,
        nome: it.nome.slice(0, 30),
        estoque: NOMES_ESTOQUE[it.estoque],
        unidade: it.unidade,
        estoqueAtual: Math.round(est),
        consumoDia: Math.round(consumoVivo * 100) / 100,
        saidas4sem: { venda: Math.round(c.V), requisicao: Math.round(c.Q), producao: Math.round(c.F) },
        pctEhProducao: pctProducao,
        pedir_tela: pedirTela,
        pedir_recalculado: pedirVivo,
        bate,
        cobreDias: Math.round(fator),
      };
    });

    return Response.json(
      {
        regra: { prazoEntregaDias: 15, coberturaAlvoDias: regras.coberturaAlvoDias, totalDiasCobertos: fator },
        conferidos: itens.length,
        batem,
        divergem: itens.length - batem,
        mediaPctProducao: Math.round(itens.reduce((s, i) => s + i.pctEhProducao, 0) / (itens.length || 1)),
        itens,
      },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 400) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
