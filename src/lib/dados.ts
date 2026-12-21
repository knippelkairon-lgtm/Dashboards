// Camada de dados: é o ÚNICO lugar que decide de onde os dados vêm.
// Hoje: dados de exemplo. Depois: tabelas do Supabase preenchidas pela sincronização com o Sankhya.
import { ITENS_ESTOQUE_EXEMPLO, PRODUTOS_TRADE_EXEMPLO, SUGESTOES_EXEMPLO } from "./dados-exemplo";
import { gerarAlertasCompras, REGRAS_PADRAO } from "./regras";
import { gerarAlertasTrade } from "./regras-trade";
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
}

export function integracaoConfigurada() {
  return {
    sankhya: Boolean(process.env.SANKHYA_URL && process.env.SANKHYA_TOKEN),
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
    claude: Boolean(process.env.ANTHROPIC_API_KEY),
  };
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
  // TODO (fase Sankhya + Claude): ler produtos do Supabase e sugestões geradas pela IA.
  return {
    fonte: "exemplo",
    atualizadoEm: new Date().toISOString(),
    alertas: gerarAlertasTrade(PRODUTOS_TRADE_EXEMPLO, SUGESTOES_EXEMPLO, "exemplo"),
  };
}
