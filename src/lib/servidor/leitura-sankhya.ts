import "server-only";
// Leitura do Sankhya: estoque por local, saídas e vendas das últimas 8 semanas, custo e último fornecedor.
// Monta os itens do Compras e os produtos do Trade Marketing e guarda no Supabase (tabela dados_sankhya).
// Só consultas SELECT. Os locais de estoque usados são os mapeados em Configurações (tabela mapa_estoques).
import { ESTOQUES_TRADE, type ItemEstoque, type ProdutoTrade, type TipoEstoque } from "@/lib/tipos";
import { lerRegras } from "./regras-salvas";
import { consultar, type Linha } from "./sankhya";
import { supabaseAdmin, supabaseConfigurado } from "./supabase-admin";

/** Até a BRK informar onde ficam prazo e pedido mínimo no Sankhya. */
const PRAZO_ENTREGA_PADRAO_DIAS = 15;
const SEMANAS = 8;
/** Consultas grandes vão em partes (por código de produto) para não passar do limite de linhas do Sankhya. */
const PARTES = 4;

type Dialeto = "oracle" | "mssql";

export interface MapaLocal {
  codlocal: number;
  estoque: TipoEstoque;
  descricao: string | null;
}

export interface DadosSankhya {
  itens: ItemEstoque[];
  produtos: ProdutoTrade[];
  geradoEm: string;
}

// ---------- mapa de locais ----------

export async function lerMapa(): Promise<MapaLocal[]> {
  if (!supabaseConfigurado()) return [];
  const { data, error } = await supabaseAdmin().from("mapa_estoques").select("codlocal, estoque, descricao").order("codlocal");
  if (error) throw new Error(`mapa_estoques: ${error.message}`);
  return (data ?? []) as MapaLocal[];
}

export async function salvarMapa(mapa: MapaLocal[], email: string): Promise<void> {
  const db = supabaseAdmin();
  const { error: e1 } = await db.from("mapa_estoques").delete().gte("codlocal", -2147483648);
  if (e1) throw new Error(`mapa_estoques: ${e1.message}`);
  if (!mapa.length) return;
  const { error: e2 } = await db
    .from("mapa_estoques")
    .insert(mapa.map((m) => ({ ...m, atualizado_por: email, atualizado_em: new Date().toISOString() })));
  if (e2) throw new Error(`mapa_estoques: ${e2.message}`);
}

// ---------- dados guardados ----------

export async function lerDadosSankhya(): Promise<{ compras: DadosSankhya | null; trade: DadosSankhya | null }> {
  if (!supabaseConfigurado()) return { compras: null, trade: null };
  const { data, error } = await supabaseAdmin().from("dados_sankhya").select("id, dados");
  if (error || !data) return { compras: null, trade: null };
  const achar = (id: string) => (data.find((d) => d.id === id)?.dados as DadosSankhya | undefined) ?? null;
  return { compras: achar("compras"), trade: achar("trade") };
}

// ---------- SQL por banco (o Sankhya roda em Oracle ou SQL Server) ----------

let dialetoEmCache: Dialeto | null = null;

async function dialeto(): Promise<Dialeto> {
  if (dialetoEmCache) return dialetoEmCache;
  try {
    await consultar("SELECT 1 AS X FROM DUAL");
    dialetoEmCache = "oracle";
  } catch {
    dialetoEmCache = "mssql";
  }
  return dialetoEmCache;
}

function sql(d: Dialeto) {
  return {
    /** Data de N dias atrás (começo do dia). */
    diasAtras: (n: number) => (d === "oracle" ? `(TRUNC(SYSDATE) - ${n})` : `DATEADD(DAY, -${n}, CAST(GETDATE() AS DATE))`),
    /** Quantas semanas atrás (0 = esta semana). */
    semana: (col: string) => (d === "oracle" ? `FLOOR((TRUNC(SYSDATE) - TRUNC(${col})) / 7)` : `(DATEDIFF(DAY, ${col}, GETDATE()) / 7)`),
    /** Dias desde a data. */
    diasDesde: (expr: string) => (d === "oracle" ? `(TRUNC(SYSDATE) - TRUNC(${expr}))` : `DATEDIFF(DAY, ${expr}, GETDATE())`),
    /** Filtro de bucket disjunto: resto = CODPROD mod módulo. */
    parte: (col: string, modulo: number, resto: number) => (d === "oracle" ? `MOD(${col}, ${modulo}) = ${resto}` : `(${col} % ${modulo}) = ${resto}`),
  };
}

// O DbExplorer do Sankhya corta a resposta em 5.000 linhas, sem avisar. Quando uma parte bate
// nesse teto, ela é subdividida em buckets disjuntos menores (por CODPROD) até caber tudo.
const LIMITE_DBEXPLORER = 5000;

async function buscarBucket(
  montar: (filtro: (col: string) => string) => string,
  s: ReturnType<typeof sql>,
  modulo: number,
  resto: number,
): Promise<Linha[]> {
  const linhas = await consultar(montar((col) => s.parte(col, modulo, resto)));
  if (linhas.length < LIMITE_DBEXPLORER) return linhas;
  // Pode ter sido cortada: divide este bucket em 4 sub-buckets disjuntos e soma.
  const subs = await Promise.all([0, 1, 2, 3].map((k) => buscarBucket(montar, s, modulo * 4, resto + k * modulo)));
  return subs.flat();
}

async function emPartes(montar: (filtro: (col: string) => string) => string, d: Dialeto): Promise<Linha[]> {
  const s = sql(d);
  const partes = await Promise.all(Array.from({ length: PARTES }, (_, j) => buscarBucket(montar, s, PARTES, j)));
  return partes.flat();
}

const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."))) || 0;
const txt = (v: unknown) => String(v ?? "").trim();

// ---------- leitura ----------

export async function lerSankhya(): Promise<DadosSankhya> {
  const mapa = await lerMapa();
  if (!mapa.length) throw new Error("Nenhum local de estoque mapeado. Em Configurações, diga qual local é cada estoque.");
  const tipoDoLocal = new Map(mapa.map((m) => [m.codlocal, m.estoque]));
  const locais = mapa.map((m) => Math.trunc(m.codlocal)).join(", ");

  const [d, regras] = await Promise.all([dialeto(), lerRegras()]);
  const s = sql(d);
  const produtosDosLocais = `SELECT DISTINCT CODPROD FROM TGFEST WHERE CODLOCAL IN (${locais}) AND CODPARC = 0`;

  const [estoque, saidas, ultimaVenda, cadastro, custos, compras] = await Promise.all([
    emPartes(
      (f) => `SELECT E.CODPROD, E.CODLOCAL, SUM(E.ESTOQUE - E.RESERVADO) AS QTD
        FROM TGFEST E
        WHERE E.CODLOCAL IN (${locais}) AND E.CODPARC = 0 AND E.TIPO = 'P' AND ${f("E.CODPROD")}
        GROUP BY E.CODPROD, E.CODLOCAL`,
      d,
    ),
    emPartes(
      (f) => `SELECT I.CODPROD, I.CODLOCALORIG AS CODLOCAL, ${s.semana("C.DTNEG")} AS SEM,
          SUM(I.QTDNEG) AS QTD,
          SUM(CASE WHEN C.TIPMOV = 'V' THEN I.QTDNEG ELSE 0 END) AS QTDVENDA,
          SUM(CASE WHEN C.TIPMOV = 'V' THEN I.VLRTOT ELSE 0 END) AS VLRVENDA
        FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
        WHERE C.STATUSNOTA = 'L' AND I.ATUALESTOQUE < 0 AND C.TIPMOV IN ('V', 'Q', 'F')
          AND C.DTNEG >= ${s.diasAtras(SEMANAS * 7)} AND I.CODLOCALORIG IN (${locais}) AND ${f("I.CODPROD")}
        GROUP BY I.CODPROD, I.CODLOCALORIG, ${s.semana("C.DTNEG")}`,
      d,
    ),
    emPartes(
      (f) => `SELECT I.CODPROD, I.CODLOCALORIG AS CODLOCAL, ${s.diasDesde("MAX(C.DTNEG)")} AS DIAS
        FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
        WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'V' AND C.DTNEG >= ${s.diasAtras(365)}
          AND I.CODLOCALORIG IN (${locais}) AND ${f("I.CODPROD")}
        GROUP BY I.CODPROD, I.CODLOCALORIG`,
      d,
    ),
    emPartes(
      (f) => `SELECT P.CODPROD, P.DESCRPROD, P.CODVOL, G.DESCRGRUPOPROD
        FROM TGFPRO P JOIN TGFGRU G ON G.CODGRUPOPROD = P.CODGRUPOPROD
        WHERE P.CODPROD IN (${produtosDosLocais}) AND ${f("P.CODPROD")}`,
      d,
    ),
    emPartes(
      (f) => `SELECT C.CODPROD, AVG(C.CUSREP) AS CUSTO
        FROM TGFCUS C
        WHERE C.DTATUAL = (SELECT MAX(C2.DTATUAL) FROM TGFCUS C2 WHERE C2.CODPROD = C.CODPROD AND C2.CODEMP = C.CODEMP)
          AND C.CODPROD IN (${produtosDosLocais}) AND ${f("C.CODPROD")}
        GROUP BY C.CODPROD`,
      d,
    ),
    emPartes(
      (f) => `SELECT I.CODPROD, C.CODPARC, P.NOMEPARC, ${s.diasDesde("MAX(C.DTNEG)")} AS DIAS
        FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA JOIN TGFPAR P ON P.CODPARC = C.CODPARC
        WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'C' AND C.DTNEG >= ${s.diasAtras(730)}
          AND I.CODPROD IN (${produtosDosLocais}) AND ${f("I.CODPROD")}
        GROUP BY I.CODPROD, C.CODPARC, P.NOMEPARC`,
      d,
    ),
  ]);

  // Índices auxiliares
  const prod = new Map(cadastro.map((l) => [txt(l.CODPROD), l]));
  const custo = new Map(custos.map((l) => [txt(l.CODPROD), num(l.CUSTO)]));
  // Só consideramos fornecedor quem é externo (nome não começa com "BRK"): as empresas
  // do grupo (BRK IND, BRK AGRO, BRK STORE...) são transferência interna, não compra.
  const ehExterno = (nome: string) => !/^BRK\b/i.test(nome.trim());
  const fornecedor = new Map<string, { codigo: string; nome: string; dias: number }>();
  for (const l of compras) {
    const nome = txt(l.NOMEPARC);
    if (!ehExterno(nome)) continue;
    const c = txt(l.CODPROD);
    const atual = fornecedor.get(c);
    if (!atual || num(l.DIAS) < atual.dias) fornecedor.set(c, { codigo: txt(l.CODPARC), nome, dias: num(l.DIAS) });
  }

  // Agrupa por produto + estoque (vários locais podem ser do mesmo estoque)
  interface Acc {
    codigo: string;
    estoque: TipoEstoque;
    qtd: number;
    saidas: number[];
    vendas: number[];
    vlrVenda: number;
    diasSemVenda: number;
  }
  const acc = new Map<string, Acc>();
  const pegar = (codprod: unknown, codlocal: unknown): Acc | null => {
    const tipo = tipoDoLocal.get(num(codlocal));
    if (!tipo) return null;
    const codigo = txt(codprod);
    const chave = `${codigo}|${tipo}`;
    let a = acc.get(chave);
    if (!a) {
      a = { codigo, estoque: tipo, qtd: 0, saidas: Array(SEMANAS).fill(0), vendas: Array(SEMANAS).fill(0), vlrVenda: 0, diasSemVenda: 999 };
      acc.set(chave, a);
    }
    return a;
  };
  for (const l of estoque) {
    const a = pegar(l.CODPROD, l.CODLOCAL);
    if (a) a.qtd += num(l.QTD);
  }
  for (const l of saidas) {
    const a = pegar(l.CODPROD, l.CODLOCAL);
    const sem = Math.min(SEMANAS - 1, Math.max(0, Math.trunc(num(l.SEM))));
    if (!a) continue;
    const i = SEMANAS - 1 - sem; // última posição = esta semana
    a.saidas[i] += num(l.QTD);
    a.vendas[i] += num(l.QTDVENDA);
    a.vlrVenda += num(l.VLRVENDA);
  }
  for (const l of ultimaVenda) {
    const a = pegar(l.CODPROD, l.CODLOCAL);
    if (a) a.diasSemVenda = Math.min(a.diasSemVenda, num(l.DIAS));
  }

  const soma = (v: number[]) => v.reduce((x, y) => x + y, 0);
  const itens: ItemEstoque[] = [];
  const produtos: ProdutoTrade[] = [];

  for (const a of acc.values()) {
    const p = prod.get(a.codigo);
    if (!p) continue;
    const nome = txt(p.DESCRPROD) || `Produto ${a.codigo}`;
    const custoUnit = custo.get(a.codigo) ?? 0;
    const qtd = Math.max(0, a.qtd);
    const f = fornecedor.get(a.codigo);

    // Compras: consumo diário = saídas das últimas 4 semanas (vendas, requisições e produção) / 28
    const consumoDiario = soma(a.saidas.slice(-4)) / 28;
    if (consumoDiario > 0) {
      itens.push({
        codigo: a.codigo,
        nome,
        estoque: a.estoque,
        unidade: txt(p.CODVOL) || "un",
        quantidade: qtd,
        consumoDiario,
        custoUnitario: custoUnit,
        fornecedor: {
          codigo: f?.codigo ?? "",
          nome: f?.nome || "Produção própria",
          prazoEntregaDias: PRAZO_ENTREGA_PADRAO_DIAS,
          pedidoMinimo: 0,
        },
        producaoPropria: !f,
      });
    }

    // Trade Marketing: só Revenda e Loja, com estoque parado
    if (ESTOQUES_TRADE.includes(a.estoque) && qtd > 0) {
      const qtdVendida = soma(a.vendas);
      const antes = soma(a.vendas.slice(0, 4));
      const agora = soma(a.vendas.slice(-4));
      const precoVenda =
        qtdVendida > 0 ? a.vlrVenda / qtdVendida : custoUnit > 0 ? custoUnit / (1 - regras.margemMinima) : 0;
      produtos.push({
        codigo: a.codigo,
        nome,
        grupo: txt(p.DESCRGRUPOPROD) || "Sem grupo",
        estoque: a.estoque,
        quantidade: qtd,
        custoUnitario: custoUnit,
        precoVenda,
        diasSemVenda: a.diasSemVenda >= 999 ? 365 : a.diasSemVenda,
        variacaoVendas: antes > 0 ? agora / antes - 1 : 0,
        periodoVariacao: "mes",
        vendasSemanais: a.vendas,
      });
    }
  }

  return { itens, produtos, geradoEm: new Date().toISOString() };
}

/** Lê o Sankhya e guarda o resultado para as telas. */
export async function sincronizarSankhya(): Promise<{ itens: number; produtos: number }> {
  const dados = await lerSankhya();
  const db = supabaseAdmin();
  const { error } = await db.from("dados_sankhya").upsert([
    { id: "compras", dados: { itens: dados.itens, produtos: [], geradoEm: dados.geradoEm }, gerado_em: dados.geradoEm },
    { id: "trade", dados: { itens: [], produtos: dados.produtos, geradoEm: dados.geradoEm }, gerado_em: dados.geradoEm },
  ]);
  if (error) throw new Error(`dados_sankhya: ${error.message}`);
  return { itens: dados.itens.length, produtos: dados.produtos.length };
}
