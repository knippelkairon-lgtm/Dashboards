// Regras do Dash Trade: o que está parado ou vendendo menos, do pior para o melhor.
import type { AlertaTrade, Gravidade, ProdutoTrade, TipoEstoque } from "./tipos";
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

/** Pontuação de gravidade: dias sem venda + queda de vendas + dinheiro parado. */
export function pontuacao(p: ProdutoTrade): number {
  const queda = Math.max(0, -p.variacaoVendas) * 100;
  return p.diasSemVenda * 2 + queda + valorParado(p) / 500;
}

function gravidade(pontos: number): Gravidade {
  if (pontos >= PONTOS_CRITICO) return "critico";
  if (pontos >= PONTOS_ALTO) return "alto";
  return "medio";
}

export function descreverProblema(p: ProdutoTrade): string {
  if (p.diasSemVenda >= 7) return `Sem venda há ${p.diasSemVenda} dias`;
  const queda = Math.round(-p.variacaoVendas * 100);
  if (queda >= 20) return `Vendas caíram ${queda}% ${p.periodoVariacao === "mes" ? "no mês" : "na semana"}`;
  return "Estoque alto, giro lento";
}

export function gerarAlertasTrade(
  produtos: ProdutoTrade[],
  sugestoes: Record<string, Sugestao>,
  origem: AlertaTrade["origemSugestao"],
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
      return {
        id: `trade-${p.estoque}-${p.codigo}`,
        produto: p,
        gravidade: gravidade(pontos),
        problema: descreverProblema(p),
        valorParado: valorParado(p),
        margemAtual: margem(p),
        ...s,
        origemSugestao: origem,
      };
    });
}

export const ROTULO_GRAVIDADE: Record<Gravidade, string> = {
  // Mesma escala do Assistente de Compras.
  critico: "URGENTE",
  alto: "ATENÇÃO",
  medio: "MONITORAR",
};
