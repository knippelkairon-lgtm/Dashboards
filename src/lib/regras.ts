// Regras de cálculo. Ficam separadas para valer igual com dados de exemplo e com dados reais.
import type {
  AlertaCompra,
  AnalisePedidoMinimo,
  ItemEstoque,
  RegrasNegocio,
  Urgencia,
} from "./tipos";

/** Valores provisórios: margem mínima e desconto máximo ainda serão definidos pela BRK. */
export const REGRAS_PADRAO: RegrasNegocio = {
  margemSegurancaDias: 7,
  coberturaAlvoDias: 30,
  margemMinima: 0.25,
  descontoMaximo: 0.2,
  taxaSelicAnual: 0.145,
};

/** A partir de quantos dias de folga um item entra na lista de Compras. */
const JANELA_MONITORAR_DIAS = 30;
const JANELA_ATENCAO_DIAS = 10;
/** Itens do mesmo fornecedor que acabam dentro deste prazo podem ser agrupados num pedido. */
const JANELA_AGRUPAR_DIAS = 60;

export function diasAteAcabar(item: ItemEstoque): number {
  if (item.consumoDiario <= 0) return Infinity;
  return item.quantidade / item.consumoDiario;
}

/** Dias até a data limite de compra: data de ruptura − prazo do fornecedor − margem de segurança. */
export function diasAteComprar(item: ItemEstoque, regras: RegrasNegocio): number {
  return diasAteAcabar(item) - item.fornecedor.prazoEntregaDias - regras.margemSegurancaDias;
}

export function classificarUrgencia(diasComprar: number): Urgencia | null {
  if (diasComprar <= 0) return "urgente";
  if (diasComprar <= JANELA_ATENCAO_DIAS) return "atencao";
  if (diasComprar <= JANELA_MONITORAR_DIAS) return "monitorar";
  return null;
}

/** Quanto comprar para cobrir o prazo de entrega + a cobertura alvo. */
export function quantidadeSugerida(item: ItemEstoque, regras: RegrasNegocio): number {
  const necessidade =
    item.consumoDiario * (item.fornecedor.prazoEntregaDias + regras.coberturaAlvoDias) -
    item.quantidade;
  return Math.max(0, Math.ceil(necessidade));
}

function analisarPedidoMinimo(
  item: ItemEstoque,
  qtd: number,
  todos: ItemEstoque[],
  regras: RegrasNegocio,
): AnalisePedidoMinimo | undefined {
  const minimo = item.fornecedor.pedidoMinimo;
  if (!minimo || qtd >= minimo) return undefined;

  // 1º tenta agrupar com outros itens do mesmo fornecedor que vão acabar em breve.
  const agrupar = todos
    .filter(
      (o) =>
        o.codigo !== item.codigo &&
        o.fornecedor.codigo === item.fornecedor.codigo &&
        diasAteAcabar(o) <= JANELA_AGRUPAR_DIAS,
    )
    .map((o) => ({
      codigo: o.codigo,
      nome: o.nome,
      estoque: o.estoque,
      quantidade: Math.max(1, quantidadeSugerida(o, regras)),
      diasAteAcabar: Math.round(diasAteAcabar(o)),
    }))
    .sort((a, b) => a.diasAteAcabar - b.diasAteAcabar);

  const total = qtd + agrupar.reduce((s, a) => s + a.quantidade, 0);
  const fechaMinimo = agrupar.length > 0 && total >= minimo;

  // 2º se não fechar, mostra o impacto de comprar o mínimo.
  const sobraUnidades = minimo - qtd;
  const diasCobertura = item.consumoDiario > 0 ? Math.round(minimo / item.consumoDiario) : 0;

  return {
    minimo,
    agrupar,
    fechaMinimo,
    sobraUnidades,
    diasCobertura,
    valorParado: sobraUnidades * item.custoUnitario,
  };
}

/** Gera a lista do Assistente de Compras, já ordenada por urgência. */
export function gerarAlertasCompras(
  itens: ItemEstoque[],
  regras: RegrasNegocio = REGRAS_PADRAO,
): AlertaCompra[] {
  const alertas: AlertaCompra[] = [];
  for (const item of itens) {
    const dc = diasAteComprar(item, regras);
    const urgencia = classificarUrgencia(dc);
    if (!urgencia) continue;
    const qtd = quantidadeSugerida(item, regras);
    const pm = analisarPedidoMinimo(item, qtd, itens, regras);
    alertas.push({
      id: `compra-${item.estoque}-${item.codigo}`,
      item,
      urgencia,
      diasAteAcabar: Math.round(diasAteAcabar(item)),
      diasAteComprar: Math.round(dc),
      quantidadeSugerida: qtd,
      quantidadePedido: pm && !pm.fechaMinimo ? pm.minimo : qtd,
      pedidoMinimo: pm,
    });
  }
  return alertas.sort((a, b) => a.diasAteComprar - b.diasAteComprar);
}

export const ROTULO_URGENCIA: Record<Urgencia, string> = {
  urgente: "URGENTE",
  atencao: "ATENÇÃO",
  monitorar: "MONITORAR",
};
