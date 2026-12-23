// Regras do Trade Marketing: o que está parado ou vendendo menos, do pior para o melhor.
import { REGRAS_PADRAO } from "./regras";
import type { AlertaTrade, Gravidade, ProdutoTrade, RegrasNegocio, TipoEstoque } from "./tipos";
import { ESTOQUES_TRADE } from "./tipos";

type Sugestao = Pick<AlertaTrade, "acao" | "risco" | "nivelRisco">;

const PONTOS_MINIMOS = 30; // abaixo disso o produto não entra na lista
const PONTOS_CRITICO = 80;
const PONTOS_ALTO = 50;

export function valorParado(p: ProdutoTrade): number {
  return p.quantidade * p.custoUnitario;
}

export function margem(p: ProdutoTrade): number {
  return p.precoVenda > 0 ? (p.precoVenda - p.custoUnitario) / p.precoVenda : 0;
}

/** Venda média por dia, nas últimas 4 semanas. */
export function vendaDiaria(p: ProdutoTrade): number {
  const ultimas = p.vendasSemanais.slice(-4);
  if (!ultimas.length) return 0;
  return ultimas.reduce((s, v) => s + v, 0) / ultimas.length / 7;
}

/** Quantos dias de venda o estoque atual cobre. null = sem venda recente. */
export function coberturaDias(quantidade: number, porDia: number): number | null {
  if (porDia <= 0) return null;
  return quantidade / porDia;
}

/**
 * Custo financeiro do estoque parado: quanto esse dinheiro renderia aplicado na Selic
 * durante `dias` (juros compostos sobre a taxa anual).
 */
export function custoFinanceiro(valor: number, dias: number, taxaAnual = REGRAS_PADRAO.taxaSelicAnual): number {
  return valor * (Math.pow(1 + taxaAnual, dias / 365) - 1);
}

/** Vendas das 4 semanas anteriores (a base da variação "no mês"). */
function vendaBase(p: ProdutoTrade): number {
  return p.vendasSemanais.slice(0, 4).reduce((s, v) => s + v, 0);
}

/** Menos que isto vendido no período anterior: a variação % é ruído (ex.: "caiu 100%" de 1 peça). */
export const BASE_VENDA_MINIMA = 3;
export function baseVendaFraca(p: ProdutoTrade): boolean {
  return vendaBase(p) < BASE_VENDA_MINIMA;
}

/** Pontuação de gravidade: dias sem venda + queda de vendas + dinheiro parado. */
export function pontuacao(p: ProdutoTrade): number {
  // Com base de venda ridícula, a "queda" não conta (senão 1 peça vira -100% e infla a gravidade).
  const queda = baseVendaFraca(p) ? 0 : Math.max(0, -p.variacaoVendas) * 100;
  return p.diasSemVenda * 2 + queda + valorParado(p) / 500;
}

function gravidade(pontos: number): Gravidade {
  if (pontos >= PONTOS_CRITICO) return "critico";
  if (pontos >= PONTOS_ALTO) return "alto";
  return "medio";
}

export function descreverProblema(p: ProdutoTrade): string {
  if (p.diasSemVenda >= 7) return `Sem venda há ${p.diasSemVenda} dias`;
  if (baseVendaFraca(p)) return "Venda fraca, estoque parado";
  const queda = Math.round(-p.variacaoVendas * 100);
  if (queda >= 20) return `Vendas caíram ${queda}% ${p.periodoVariacao === "mes" ? "no mês" : "na semana"}`;
  return "Estoque alto, giro lento";
}

export function gerarAlertasTrade(
  produtos: ProdutoTrade[],
  sugestoes: Record<string, Sugestao>,
  origem: AlertaTrade["origemSugestao"],
  regras: RegrasNegocio = REGRAS_PADRAO,
  estoques: TipoEstoque[] = ESTOQUES_TRADE,
): AlertaTrade[] {
  return produtos
    .filter((p) => estoques.includes(p.estoque))
    .map((p) => ({ p, pontos: pontuacao(p) }))
    .filter(({ pontos }) => pontos >= PONTOS_MINIMOS)
    .sort((a, b) => b.pontos - a.pontos)
    .map(({ p, pontos }) => {
      const s = sugestoes[p.codigo] ?? {
        acao: "Sugestão ainda não gerada.",
        risco: "Configure a chave do Claude para gerar ações com análise de risco.",
        nivelRisco: "medio" as const,
      };
      const porDia = vendaDiaria(p);
      const cobertura = coberturaDias(p.quantidade, porDia);
      return {
        id: `trade-${p.estoque}-${p.codigo}`,
        produto: p,
        gravidade: gravidade(pontos),
        problema: descreverProblema(p),
        valorParado: valorParado(p),
        margemAtual: margem(p),
        vendaDiaria: porDia,
        coberturaDias: cobertura,
        custoFinanceiro: cobertura === null ? null : custoFinanceiro(valorParado(p), cobertura, regras.taxaSelicAnual),
        custoFinanceiroMes: custoFinanceiro(valorParado(p), 30, regras.taxaSelicAnual),
        ...s,
        origemSugestao: origem,
      };
    });
}

export interface GrupoTrade {
  grupo: string;
  alertas: AlertaTrade[];
  gravidade: Gravidade;
  quantidade: number;
  valorParado: number;
  coberturaDias: number | null;
  custoFinanceiro: number | null;
  custoFinanceiroMes: number;
}

export const ORDEM_GRAVIDADE: Record<Gravidade, number> = { critico: 0, alto: 1, medio: 2 };

/**
 * Junta os alertas por grupo de produto (a ação de marketing é feita na categoria).
 * Cobertura do grupo = estoque total ÷ venda diária total. Custo = soma do custo de cada produto
 * (produto sem venda entra com o custo de 30 dias). Ordem: pior gravidade, depois maior custo.
 */
export function agruparPorGrupo(alertas: AlertaTrade[]): GrupoTrade[] {
  const mapa = new Map<string, AlertaTrade[]>();
  for (const a of alertas) mapa.set(a.produto.grupo, [...(mapa.get(a.produto.grupo) ?? []), a]);
  return [...mapa.entries()]
    .map(([grupo, lista]) => {
      const quantidade = lista.reduce((s, a) => s + a.produto.quantidade, 0);
      const porDia = lista.reduce((s, a) => s + a.vendaDiaria, 0);
      const cobertura = coberturaDias(quantidade, porDia);
      return {
        grupo,
        alertas: lista,
        gravidade: lista.reduce<Gravidade>((g, a) => (ORDEM_GRAVIDADE[a.gravidade] < ORDEM_GRAVIDADE[g] ? a.gravidade : g), "medio"),
        quantidade,
        valorParado: lista.reduce((s, a) => s + a.valorParado, 0),
        coberturaDias: cobertura,
        custoFinanceiro: cobertura === null ? null : lista.reduce((s, a) => s + (a.custoFinanceiro ?? a.custoFinanceiroMes), 0),
        custoFinanceiroMes: lista.reduce((s, a) => s + a.custoFinanceiroMes, 0),
      };
    })
    .sort(
      (a, b) =>
        ORDEM_GRAVIDADE[a.gravidade] - ORDEM_GRAVIDADE[b.gravidade] ||
        (b.custoFinanceiro ?? b.custoFinanceiroMes) - (a.custoFinanceiro ?? a.custoFinanceiroMes),
    );
}

export const ROTULO_GRAVIDADE: Record<Gravidade, string> = {
  // Mesma escala do Assistente de Compras.
  critico: "URGENTE",
  alto: "ATENÇÃO",
  medio: "MONITORAR",
};
