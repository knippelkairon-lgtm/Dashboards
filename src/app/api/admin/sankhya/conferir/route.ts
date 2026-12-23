// TEMPORÁRIO: verificação de confiança. Compara estoque, consumo e "pedir" da tela
// contra o Sankhya ao vivo, por estoque, com controle de erro proposital. Só admin (2 etapas).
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
const diasAtras = (d: Dialeto, n: number) => (d === "oracle" ? `(TRUNC(SYSDATE) - ${n})` : `DATEADD(DAY, -${n}, CAST(GETDATE() AS DATE))`);

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const porEstoqueN = Math.min(30, Math.max(1, Number(new URL(req.url).searchParams.get("n")) || 20));

    const [{ compras }, mapa, regrasInfo, dialeto] = await Promise.all([lerDadosSankhya(), lerMapa(), lerRegras(), pegarDialeto()]);
    if (!compras) return Response.json({ erro: "Sem dados guardados." }, { status: 400, headers: SEM_CACHE });
    const regras = regrasInfo;
    const tipoDoLocal = new Map(mapa.map((m) => [m.codlocal, m.estoque]));
    const locais = mapa.map((m) => Math.trunc(m.codlocal)).join(", ");

    // Amostra: N itens de CADA estoque (os primeiros que a tela listaria).
    const amostra: ItemEstoque[] = [];
    for (const est of ["almoxarifado", "revenda", "materia_prima", "loja"] as TipoEstoque[]) {
      amostra.push(...compras.itens.filter((it) => it.estoque === est).slice(0, porEstoqueN));
    }
    const codigos = [...new Set(amostra.map((a) => Math.trunc(Number(a.codigo))))].filter((c) => Number.isFinite(c));
    if (!codigos.length) return Response.json({ erro: "Nenhum item na amostra." }, { status: 400, headers: SEM_CACHE });
    const listaCod = codigos.join(", ");

    // 1) Estoque ao vivo (mesma definição da leitura).
    const estoqueVivo = new Map<string, number>();
    const estoqueTodosLocais = new Map<string, number>(); // sem filtro de local, p/ achar estoque "órfão"
    for (const l of await consultar(
      `SELECT E.CODPROD, E.CODLOCAL, SUM(E.ESTOQUE - E.RESERVADO) AS QTD
       FROM TGFEST E WHERE E.CODPARC = 0 AND E.TIPO = 'P' AND E.CODPROD IN (${listaCod})
       GROUP BY E.CODPROD, E.CODLOCAL`,
    )) {
      const cod = txt(l.CODPROD);
      const q = Math.max(0, num(l.QTD));
      estoqueTodosLocais.set(cod, (estoqueTodosLocais.get(cod) ?? 0) + q);
      const tipo = tipoDoLocal.get(num(l.CODLOCAL));
      if (!tipo) continue;
      estoqueVivo.set(`${cod}|${tipo}`, (estoqueVivo.get(`${cod}|${tipo}`) ?? 0) + q);
    }

    // 2) Saídas das últimas 4 semanas (base do consumo diário), mesma definição da leitura.
    const saidasVivo = new Map<string, number>();
    for (const l of await consultar(
      `SELECT I.CODPROD, I.CODLOCALORIG AS CODLOCAL, SUM(I.QTDNEG) AS QTD
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
       WHERE C.STATUSNOTA = 'L' AND I.ATUALESTOQUE < 0 AND C.TIPMOV IN ('V','Q','F')
         AND C.DTNEG >= ${diasAtras(dialeto, 28)} AND I.CODLOCALORIG IN (${locais}) AND I.CODPROD IN (${listaCod})
       GROUP BY I.CODPROD, I.CODLOCALORIG`,
    )) {
      const tipo = tipoDoLocal.get(num(l.CODLOCAL));
      if (!tipo) continue;
      const chave = `${txt(l.CODPROD)}|${tipo}`;
      saidasVivo.set(chave, (saidasVivo.get(chave) ?? 0) + num(l.QTD));
    }

    // "Pedir" recalculado do zero, do jeito que a tela calcula.
    const pedir = (estoque: number, consumoDia: number, prazo: number) =>
      Math.max(0, Math.ceil(consumoDia * (prazo + regras.coberturaAlvoDias) - estoque));

    const porEstoque: Record<string, { conferidos: number; estoqueBate: number; consumoBate: number; pedirBate: number; divergencias: unknown[] }> = {};
    const orfaos: unknown[] = [];

    for (const it of amostra) {
      const nomeEst = NOMES_ESTOQUE[it.estoque];
      porEstoque[nomeEst] ??= { conferidos: 0, estoqueBate: 0, consumoBate: 0, pedirBate: 0, divergencias: [] };
      const bloco = porEstoque[nomeEst];
      bloco.conferidos++;

      const chave = `${it.codigo}|${it.estoque}`;
      const estVivo = estoqueVivo.get(chave) ?? 0;
      const consVivo = (saidasVivo.get(chave) ?? 0) / 28;

      const estoqueBate = Math.abs(estVivo - it.quantidade) < 0.5;
      const consumoBate = Math.abs(consVivo - it.consumoDiario) < 0.02;
      const prazo = it.fornecedor.prazoEntregaDias;
      const pedirTela = pedir(it.quantidade, it.consumoDiario, prazo);
      const pedirVivo = pedir(estVivo, consVivo, prazo);
      const pedirBate = pedirTela === pedirVivo;

      if (estoqueBate) bloco.estoqueBate++;
      if (consumoBate) bloco.consumoBate++;
      if (pedirBate) bloco.pedirBate++;
      if (!estoqueBate || !consumoBate || !pedirBate) {
        bloco.divergencias.push({
          codigo: it.codigo,
          nome: it.nome.slice(0, 32),
          estoque: { tela: Math.round(it.quantidade * 100) / 100, sankhya: Math.round(estVivo * 100) / 100 },
          consumoDia: { tela: Math.round(it.consumoDiario * 1000) / 1000, sankhya: Math.round(consVivo * 1000) / 1000 },
          pedir: { tela: pedirTela, sankhya: pedirVivo },
        });
      }

      // Estoque em locais fora do mapa (seria ignorado pelo sistema).
      const total = estoqueTodosLocais.get(it.codigo) ?? 0;
      const foraDoMapa = Math.round((total - (estoqueVivo.get(chave) ?? 0)) * 100) / 100;
      if (foraDoMapa > 0.5 && orfaos.length < 10) orfaos.push({ codigo: it.codigo, nome: it.nome.slice(0, 28), foraDoMapa });
    }

    // Controle de erro: injeta +5 no estoque de 3 itens e confirma que o teste ACUSA diferença.
    const controleErro = amostra.slice(0, 3).map((it) => {
      const estVivo = estoqueVivo.get(`${it.codigo}|${it.estoque}`) ?? 0;
      const falso = it.quantidade + 5;
      return { codigo: it.codigo, estoqueFalsoInjetado: falso, sankhya: Math.round(estVivo * 100) / 100, testeAcusa: Math.abs(estVivo - falso) >= 0.5 };
    });

    // Sanidade geral dos dados guardados.
    const sanidade = {
      itensTotais: compras.itens.length,
      comEstoqueNegativo: compras.itens.filter((i) => i.quantidade < 0).length,
      comConsumoInvalido: compras.itens.filter((i) => !Number.isFinite(i.consumoDiario) || i.consumoDiario < 0).length,
      comCustoNaN: compras.itens.filter((i) => !Number.isFinite(i.custoUnitario)).length,
    };

    return Response.json(
      {
        lidoEm: compras.geradoEm,
        regrasUsadas: { prazoPadraoDias: amostra[0]?.fornecedor.prazoEntregaDias, coberturaAlvoDias: regras.coberturaAlvoDias, margemSegurancaDias: regras.margemSegurancaDias },
        porEstoque,
        controleErro,
        estoqueForaDoMapa: orfaos,
        sanidade,
      },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 400) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
