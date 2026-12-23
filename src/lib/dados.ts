// Camada de dados: é o ÚNICO lugar que decide de onde os dados vêm.
// Hoje: dados de exemplo. Depois: tabelas do Supabase preenchidas pela sincronização com o Sankhya.
import { ITENS_ESTOQUE_EXEMPLO, PRODUTOS_TRADE_EXEMPLO, SUGESTOES_EXEMPLO } from "./dados-exemplo";
import { gerarAlertasCompras, REGRAS_PADRAO } from "./regras";
import { gerarAlertasTrade } from "./regras-trade";
import { lerDadosSankhya } from "./servidor/leitura-sankhya";
import { lerRegras } from "./servidor/regras-salvas";
import { lerSugestoes, type SugestoesSalvas } from "./servidor/sugestoes";
import type { AlertaCompra, AlertaTrade, RegrasNegocio } from "./tipos";

export type FonteDados = "exemplo" | "sankhya";

export interface PainelCompras {
  fonte: FonteDados;
  atualizadoEm: string;
  alertas: AlertaCompra[];
  regras: RegrasNegocio;
}

export interface PainelTrade {
  fonte: FonteDados;
  atualizadoEm: string;
  alertas: AlertaTrade[];
  regras: RegrasNegocio;
  /** Ação sugerida pelo Agente de IA para cada grupo de produto (quando já gerada). */
  acoesGrupo: Record<string, string>;
}

export async function obterPainelCompras(): Promise<PainelCompras> {
  // Dados reais do Sankhya quando já houve uma leitura; senão, os exemplos.
  const [{ compras }, regras] = await Promise.all([
    lerDadosSankhya().catch(() => ({ compras: null })),
    lerRegras().catch(() => REGRAS_PADRAO),
  ]);
  if (compras) {
    return { fonte: "sankhya", atualizadoEm: compras.geradoEm, alertas: gerarAlertasCompras(compras.itens, regras), regras };
  }
  return {
    fonte: "exemplo",
    atualizadoEm: new Date().toISOString(),
    alertas: gerarAlertasCompras(ITENS_ESTOQUE_EXEMPLO, regras),
    regras,
  };
}

export async function obterPainelTrade(): Promise<PainelTrade> {
  // Produtos reais do Sankhya quando já houve uma leitura; senão, os exemplos.
  // Sugestões: as do Agente de IA quando já existem; com dados de exemplo, também as de exemplo.
  const [{ trade }, ia, regras] = await Promise.all([
    lerDadosSankhya().catch(() => ({ trade: null })),
    lerSugestoes().catch((): SugestoesSalvas => ({ produtos: {}, grupos: {} })),
    lerRegras().catch(() => REGRAS_PADRAO),
  ]);
  const real = Boolean(trade);
  const alertas = gerarAlertasTrade(
    trade?.produtos ?? PRODUTOS_TRADE_EXEMPLO,
    real ? ia.produtos : { ...SUGESTOES_EXEMPLO, ...ia.produtos },
    real ? "ia" : "exemplo",
    regras,
  ).map((a) =>
    ia.produtos[a.produto.codigo] ? { ...a, origemSugestao: "ia" as const } : a,
  );
  return {
    fonte: real ? "sankhya" : "exemplo",
    atualizadoEm: trade?.geradoEm ?? new Date().toISOString(),
    alertas,
    regras,
    acoesGrupo: ia.grupos,
  };
}
