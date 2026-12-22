// Camada de dados: é o ÚNICO lugar que decide de onde os dados vêm.
// Hoje: dados de exemplo. Depois: tabelas do Supabase preenchidas pela sincronização com o Sankhya.
import { ITENS_ESTOQUE_EXEMPLO, PRODUTOS_TRADE_EXEMPLO, SUGESTOES_EXEMPLO } from "./dados-exemplo";
import { gerarAlertasCompras, REGRAS_PADRAO } from "./regras";
import { gerarAlertasTrade } from "./regras-trade";
import { lerSugestoes, type SugestoesSalvas } from "./servidor/sugestoes";
import type { AlertaCompra, AlertaTrade } from "./tipos";

export type FonteDados = "exemplo" | "sankhya";

export interface PainelCompras {
  fonte: FonteDados;
  atualizadoEm: string;
  alertas: AlertaCompra[];
}

export interface PainelTrade {
  fonte: FonteDados;
  atualizadoEm: string;
  alertas: AlertaTrade[];
  /** Ação sugerida pelo Agente de IA para cada grupo de produto (quando já gerada). */
  acoesGrupo: Record<string, string>;
}

export async function obterPainelCompras(): Promise<PainelCompras> {
  // TODO (fase Sankhya): ler itens sincronizados do Supabase em vez dos exemplos.
  return {
    fonte: "exemplo",
    atualizadoEm: new Date().toISOString(),
    alertas: gerarAlertasCompras(ITENS_ESTOQUE_EXEMPLO, REGRAS_PADRAO),
  };
}

export async function obterPainelTrade(): Promise<PainelTrade> {
  // TODO (fase Sankhya): ler os produtos do Supabase em vez dos exemplos.
  // Sugestões: as do Agente de IA quando já existem; senão, as de exemplo.
  const ia: SugestoesSalvas = await lerSugestoes().catch(() => ({ produtos: {}, grupos: {} }));
  const alertas = gerarAlertasTrade(PRODUTOS_TRADE_EXEMPLO, { ...SUGESTOES_EXEMPLO, ...ia.produtos }, "exemplo").map((a) =>
    ia.produtos[a.produto.codigo] ? { ...a, origemSugestao: "ia" as const } : a,
  );
  return {
    fonte: "exemplo",
    atualizadoEm: new Date().toISOString(),
    alertas,
    acoesGrupo: ia.grupos,
  };
}
