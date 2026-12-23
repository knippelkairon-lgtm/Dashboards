// Tipos centrais do sistema. Os dados reais do Sankhya serão convertidos para estes formatos.

export type TipoEstoque = "almoxarifado" | "materia_prima" | "revenda" | "loja";

export const NOMES_ESTOQUE: Record<TipoEstoque, string> = {
  almoxarifado: "Almoxarifado",
  materia_prima: "Matéria-prima",
  revenda: "Revenda",
  loja: "Loja",
};

/** Estoques analisados por cada tela (confirmado com a BRK). */
export const ESTOQUES_COMPRAS: TipoEstoque[] = ["almoxarifado", "revenda", "materia_prima", "loja"];
export const ESTOQUES_TRADE: TipoEstoque[] = ["revenda", "loja"];

export type Urgencia = "urgente" | "atencao" | "monitorar";

/** Item de estoque como vem da sincronização com o Sankhya (já sem ajustes de estoque). */
export interface ItemEstoque {
  codigo: string; // CODPROD no Sankhya
  nome: string;
  estoque: TipoEstoque;
  unidade: string;
  quantidade: number;
  consumoDiario: number; // média de vendas + uso na produção (sem ajustes)
  custoUnitario: number;
  fornecedor: Fornecedor;
  producaoPropria: boolean; // nunca comprado de fornecedor externo (feito/transferido internamente)
}

export interface Fornecedor {
  codigo: string; // CODPARC no Sankhya
  nome: string;
  prazoEntregaDias: number;
  pedidoMinimo: number; // em unidades; 0 = sem mínimo
}

export interface AlertaCompra {
  id: string;
  item: ItemEstoque;
  urgencia: Urgencia;
  diasAteAcabar: number;
  diasAteComprar: number; // <= 0 significa "comprar hoje / atrasado"
  /** Quanto falta para cobrir o prazo + a cobertura alvo. */
  quantidadeSugerida: number;
  /** Quanto dá para pedir de fato: a necessidade, ou o mínimo do fornecedor quando não há o que juntar. */
  quantidadePedido: number;
  pedidoMinimo?: AnalisePedidoMinimo;
}

export interface AnalisePedidoMinimo {
  minimo: number;
  /** Itens do mesmo fornecedor que podem ser agrupados no pedido. */
  agrupar: { codigo: string; nome: string; estoque: TipoEstoque; quantidade: number; diasAteAcabar: number }[];
  fechaMinimo: boolean;
  /** Se não fechar o mínimo: impacto de comprar o mínimo. */
  sobraUnidades: number;
  diasCobertura: number;
  valorParado: number;
}

export type Gravidade = "critico" | "alto" | "medio";

export interface ProdutoTrade {
  codigo: string;
  nome: string;
  /** Grupo de produto no Sankhya (ex.: Calça jeans, Bota). As ações de marketing são por grupo. */
  grupo: string;
  estoque: TipoEstoque;
  quantidade: number;
  custoUnitario: number;
  precoVenda: number;
  diasSemVenda: number;
  variacaoVendas: number; // ex.: -0.38 = caiu 38%
  periodoVariacao: "semana" | "mes";
  vendasSemanais: number[]; // últimas 8 semanas, para o mini gráfico
}

export interface AlertaTrade {
  id: string;
  produto: ProdutoTrade;
  gravidade: Gravidade;
  problema: string;
  valorParado: number;
  margemAtual: number;
  /** Venda média por dia (últimas 4 semanas). */
  vendaDiaria: number;
  /** Dias de venda que o estoque atual cobre. null = sem venda recente (não dá para calcular). */
  coberturaDias: number | null;
  /** Quanto o dinheiro parado renderia na Selic durante a cobertura. null quando não há cobertura. */
  custoFinanceiro: number | null;
  /** Mesmo custo, a cada 30 dias (serve quando não há venda). */
  custoFinanceiroMes: number;
  acao: string;
  risco: string;
  nivelRisco: "baixo" | "medio" | "alto";
  origemSugestao: "ia" | "exemplo";
}

/** Registro do que foi feito com cada alerta (base para relatório e SLA). */
export interface RegistroAcao {
  id: string;
  alertaId: string;
  tela: "compras" | "trade";
  titulo: string;
  urgencia: string;
  criadoEm: string; // ISO — quando o alerta apareceu
  concluidoEm: string; // ISO — quando foi marcado como concluído
  oQueFoiFeito: string;
  usuario: string;
}

export interface RegrasNegocio {
  margemSegurancaDias: number; // folga além do prazo do fornecedor
  coberturaAlvoDias: number; // quantos dias a compra deve cobrir
  margemMinima: number; // ex.: 0.25 = 25% (trava das sugestões do Trade)
  descontoMaximo: number; // ex.: 0.20 = 20%
  taxaSelicAnual: number; // ex.: 0.145 = 14,5% ao ano (custo do dinheiro parado em estoque)
}
