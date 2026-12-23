// DADOS DE EXEMPLO — fictícios, só para visualizar o sistema.
// Serão substituídos pelos dados do Sankhya (via Supabase) quando as chaves forem configuradas.
import type { AlertaTrade, Fornecedor, ItemEstoque, ProdutoTrade, RegistroAcao } from "./tipos";

const F = {
  malharia: { codigo: "101", nome: "Malharia Santa Clara", prazoEntregaDias: 30, pedidoMinimo: 200 },
  tinturaria: { codigo: "102", nome: "Tinturaria Vale Azul", prazoEntregaDias: 20, pedidoMinimo: 0 },
  aviamentos: { codigo: "103", nome: "Aviamentos Paulista", prazoEntregaDias: 15, pedidoMinimo: 100 },
  embalagens: { codigo: "104", nome: "Embalagens Prime", prazoEntregaDias: 10, pedidoMinimo: 1000 },
  textil: { codigo: "105", nome: "Têxtil Nordeste", prazoEntregaDias: 25, pedidoMinimo: 50 },
  acessorios: { codigo: "106", nome: "Acessórios Prime", prazoEntregaDias: 35, pedidoMinimo: 120 },
} satisfies Record<string, Fornecedor>;

const ITENS_COMPRADOS_EXEMPLO: Omit<ItemEstoque, "producaoPropria">[] = [
  { codigo: "2001", nome: "Tecido Algodão Premium Preto", estoque: "materia_prima", unidade: "m", quantidade: 540, consumoDiario: 30, custoUnitario: 18.9, fornecedor: F.malharia },
  { codigo: "2002", nome: "Tecido Algodão Premium Off-White", estoque: "materia_prima", unidade: "m", quantidade: 900, consumoDiario: 22, custoUnitario: 18.9, fornecedor: F.malharia },
  { codigo: "2003", nome: "Malha Dry Fit Grafite", estoque: "materia_prima", unidade: "m", quantidade: 1500, consumoDiario: 15, custoUnitario: 22.5, fornecedor: F.malharia },
  { codigo: "2101", nome: "Tinta Plastisol Branca", estoque: "materia_prima", unidade: "kg", quantidade: 60, consumoDiario: 2.5, custoUnitario: 64, fornecedor: F.tinturaria },
  { codigo: "2102", nome: "Tinta Plastisol Vermelha", estoque: "materia_prima", unidade: "kg", quantidade: 40, consumoDiario: 0.8, custoUnitario: 71, fornecedor: F.tinturaria },
  { codigo: "3001", nome: "Etiqueta Bordada BRK", estoque: "almoxarifado", unidade: "un", quantidade: 3000, consumoDiario: 110, custoUnitario: 0.42, fornecedor: F.aviamentos },
  { codigo: "3002", nome: "Linha Poliéster Preta", estoque: "almoxarifado", unidade: "cone", quantidade: 48, consumoDiario: 1.2, custoUnitario: 14.5, fornecedor: F.aviamentos },
  { codigo: "3003", nome: "Linha Poliéster Branca", estoque: "almoxarifado", unidade: "cone", quantidade: 30, consumoDiario: 1, custoUnitario: 14.5, fornecedor: F.aviamentos },
  { codigo: "3101", nome: "Embalagem Saco Kraft", estoque: "almoxarifado", unidade: "un", quantidade: 2400, consumoDiario: 95, custoUnitario: 0.85, fornecedor: F.embalagens },
  { codigo: "4001", nome: "Camiseta Lisa Básica Branca", estoque: "revenda", unidade: "un", quantidade: 420, consumoDiario: 14, custoUnitario: 21, fornecedor: F.textil },
  { codigo: "4002", nome: "Boné Aba Curva BRK", estoque: "revenda", unidade: "un", quantidade: 18, consumoDiario: 0.35, custoUnitario: 38, fornecedor: F.acessorios },
  { codigo: "5001", nome: "Camiseta Oversized Preta", estoque: "loja", unidade: "un", quantidade: 35, consumoDiario: 2.2, custoUnitario: 46, fornecedor: F.textil },
  { codigo: "5002", nome: "Camiseta Básica Preta", estoque: "loja", unidade: "un", quantidade: 80, consumoDiario: 2.5, custoUnitario: 24, fornecedor: F.textil },
];

const FORNECEDOR_PRODUCAO = { codigo: "", nome: "Produção própria", prazoEntregaDias: 15, pedidoMinimo: 0 };
// Itens feitos/transferidos internamente (sem compra externa): aparecem na seção separada.
const ITENS_PRODUCAO_EXEMPLO: Omit<ItemEstoque, "producaoPropria">[] = [
  { codigo: "6001", nome: "Camisa Personalizada BRK Master M.Longa - G", estoque: "revenda", unidade: "un", quantidade: 0, consumoDiario: 12, custoUnitario: 39, fornecedor: FORNECEDOR_PRODUCAO },
  { codigo: "6002", nome: "Camisa Agro BRK Camuflada - GG", estoque: "revenda", unidade: "un", quantidade: 0, consumoDiario: 4, custoUnitario: 41, fornecedor: FORNECEDOR_PRODUCAO },
];

export const ITENS_ESTOQUE_EXEMPLO: ItemEstoque[] = [
  ...ITENS_COMPRADOS_EXEMPLO.map((i) => ({ ...i, producaoPropria: false })),
  ...ITENS_PRODUCAO_EXEMPLO.map((i) => ({ ...i, producaoPropria: true })),
];

const produtos: Record<string, ProdutoTrade> = {
  verao: { codigo: "6001", nome: "Camiseta Estampada Verão", grupo: "Camisetas", estoque: "loja", quantidade: 310, custoUnitario: 42, precoVenda: 129, diasSemVenda: 4, variacaoVendas: -0.52, periodoVariacao: "mes", vendasSemanais: [48, 52, 45, 41, 30, 24, 19, 14] },
  regata: { codigo: "6002", nome: "Regata Básica Branca", grupo: "Regatas", estoque: "revenda", quantidade: 260, custoUnitario: 19, precoVenda: 59, diasSemVenda: 20, variacaoVendas: -1, periodoVariacao: "mes", vendasSemanais: [12, 10, 9, 7, 3, 0, 0, 0] },
  oversized: { codigo: "6003", nome: "Camiseta Oversized Off-White", grupo: "Camisetas", estoque: "loja", quantidade: 140, custoUnitario: 46, precoVenda: 149, diasSemVenda: 12, variacaoVendas: -0.71, periodoVariacao: "mes", vendasSemanais: [14, 16, 13, 11, 8, 4, 1, 0] },
  polo: { codigo: "6004", nome: "Polo Piquet Marinho", grupo: "Polos", estoque: "loja", quantidade: 95, custoUnitario: 55, precoVenda: 169, diasSemVenda: 3, variacaoVendas: -0.38, periodoVariacao: "mes", vendasSemanais: [22, 21, 23, 20, 17, 15, 14, 13] },
  manga: { codigo: "6005", nome: "Manga Longa Algodão Preta", grupo: "Manga longa", estoque: "revenda", quantidade: 380, custoUnitario: 32, precoVenda: 99, diasSemVenda: 6, variacaoVendas: -0.15, periodoVariacao: "mes", vendasSemanais: [9, 8, 9, 7, 8, 7, 6, 6] },
  dryfit: { codigo: "6006", nome: "Camiseta Dry Fit Grafite", grupo: "Camisetas", estoque: "loja", quantidade: 70, custoUnitario: 38, precoVenda: 119, diasSemVenda: 2, variacaoVendas: -0.25, periodoVariacao: "semana", vendasSemanais: [11, 12, 10, 12, 11, 12, 12, 9] },
  jeansSlim44: { codigo: "6101", nome: "Calça Jeans Slim Azul Escuro, tam. 44", grupo: "Calça jeans", estoque: "loja", quantidade: 85, custoUnitario: 79, precoVenda: 229, diasSemVenda: 9, variacaoVendas: -0.6, periodoVariacao: "mes", vendasSemanais: [8, 7, 8, 6, 4, 3, 2, 1] },
  jeansSlim46: { codigo: "6102", nome: "Calça Jeans Slim Azul Escuro, tam. 46", grupo: "Calça jeans", estoque: "loja", quantidade: 60, custoUnitario: 79, precoVenda: 229, diasSemVenda: 15, variacaoVendas: -1, periodoVariacao: "mes", vendasSemanais: [4, 3, 3, 2, 0, 0, 0, 0] },
  jeansReta42: { codigo: "6103", nome: "Calça Jeans Reta Black, tam. 42", grupo: "Calça jeans", estoque: "revenda", quantidade: 120, custoUnitario: 72, precoVenda: 199, diasSemVenda: 5, variacaoVendas: -0.33, periodoVariacao: "mes", vendasSemanais: [10, 11, 9, 10, 8, 7, 6, 6] },
  bota41: { codigo: "6201", nome: "Bota Couro Cano Curto Café, tam. 41", grupo: "Botas", estoque: "loja", quantidade: 48, custoUnitario: 160, precoVenda: 449, diasSemVenda: 11, variacaoVendas: -0.55, periodoVariacao: "mes", vendasSemanais: [5, 4, 5, 4, 3, 2, 1, 1] },
};

type Sugestao = Pick<AlertaTrade, "acao" | "risco" | "nivelRisco">;

/** Sugestões de exemplo. Com a chave do Claude configurada, elas passam a ser geradas pela IA. */
export const SUGESTOES_EXEMPLO: Record<string, Sugestao> = {
  "6001": { acao: "Kit combo com boné BRK por R$ 149 na loja e na Shopify, por 15 dias.", risco: "Margem do kit fica em 34%, acima do mínimo de 25%. Coleção sazonal: se não girar até fevereiro, encalha até o próximo verão.", nivelRisco: "baixo" },
  "6002": { acao: "15% de desconto na Shopify por 7 dias, com destaque na home.", risco: "Não passar de 20% de desconto: acima disso a margem fica abaixo do mínimo de 25%. Avaliar se a cor branca saiu de tendência antes de recomprar.", nivelRisco: "medio" },
  "6003": { acao: "Leve 3, pague 2 só na loja física, limitado a 30 unidades.", risco: "Pode reduzir as vendas pelo preço cheio. Margem efetiva cai para 54% na promoção; seguro, mas não estender além de 30 peças.", nivelRisco: "medio" },
  "6004": { acao: "Post patrocinado no Instagram com verba de R$ 300, foco em público corporativo.", risco: "Sem risco de margem. Queda parece sazonal (fim de ano); reavaliar em 15 dias antes de qualquer desconto.", nivelRisco: "baixo" },
  "6005": { acao: "Oferecer aos lojistas parceiros com 10% de desconto no atacado.", risco: "Libera cerca de R$ 12 mil parados antes do verão. Conferir estoque dos lojistas para não sobrecarregar a revenda.", nivelRisco: "baixo" },
  "6101": { acao: "Campanha da categoria Calça jeans: 2ª peça com 15% off na loja, por 10 dias.", risco: "Margem na 2ª peça fica em 58%, acima do mínimo. Tamanho 46 está sem giro: priorizar na vitrine.", nivelRisco: "baixo" },
  "6102": { acao: "Incluir na campanha de Calça jeans e oferecer ajuste de barra grátis.", risco: "Tamanho com pouca procura: não recomprar a grade 46 até o estoque girar.", nivelRisco: "medio" },
  "6103": { acao: "Destaque no Instagram junto com a campanha de Calça jeans, sem desconto.", risco: "Queda moderada; desconto agora reduziria margem sem necessidade.", nivelRisco: "baixo" },
  "6201": { acao: "Vitrine de inverno antecipada para Botas, com kit bota + meia por R$ 469.", risco: "Produto de alto custo: cada mês parado pesa no caixa. Margem do kit 62%.", nivelRisco: "medio" },
  "6006": { acao: "Vitrine em destaque na loja física e reposicionar perto do provador.", risco: "Sem custo. Queda de uma semana só pode ser ruído; não fazer promoção ainda.", nivelRisco: "baixo" },
};

export const PRODUTOS_TRADE_EXEMPLO: ProdutoTrade[] = Object.values(produtos);

function diasAtras(dias: number, hora = 9): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  d.setHours(hora, 0, 0, 0);
  return d.toISOString();
}

/** Histórico de exemplo para o relatório não aparecer vazio. */
export const HISTORICO_EXEMPLO: RegistroAcao[] = [
  { id: "h1", alertaId: "compra-materia_prima-ex1", tela: "compras", titulo: "Tecido Algodão Premium Off-White", urgencia: "URGENTE", criadoEm: diasAtras(3, 8), concluidoEm: diasAtras(3, 15), oQueFoiFeito: "Pedido de 1.200 m na Malharia Santa Clara", usuario: "Rogers" },
  { id: "h2", alertaId: "compra-almoxarifado-ex2", tela: "compras", titulo: "Etiqueta Bordada BRK", urgencia: "ATENÇÃO", criadoEm: diasAtras(6, 8), concluidoEm: diasAtras(4, 11), oQueFoiFeito: "Comprou 2.000 un junto com linhas para fechar o mínimo", usuario: "Rogers" },
  { id: "h3", alertaId: "compra-materia_prima-ex3", tela: "compras", titulo: "Tinta Plastisol Preta", urgencia: "URGENTE", criadoEm: diasAtras(9, 8), concluidoEm: diasAtras(8, 10), oQueFoiFeito: "Pedido de 80 kg na Tinturaria Vale Azul", usuario: "Rogers" },
  { id: "h4", alertaId: "compra-almoxarifado-ex4", tela: "compras", titulo: "Embalagem Caixa Presente", urgencia: "MONITORAR", criadoEm: diasAtras(14, 8), concluidoEm: diasAtras(10, 16), oQueFoiFeito: "Comprou o mínimo de 1.000 un", usuario: "Rogers" },
  { id: "h5", alertaId: "trade-loja-ex5", tela: "trade", titulo: "Camiseta Listrada Navy", urgencia: "CRÍTICO", criadoEm: diasAtras(5, 9), concluidoEm: diasAtras(4, 14), oQueFoiFeito: "Campanha leve 3 pague 2 na loja", usuario: "Vendas" },
  { id: "h6", alertaId: "trade-revenda-ex6", tela: "trade", titulo: "Moletom Cinza Mescla", urgencia: "ALTO", criadoEm: diasAtras(12, 9), concluidoEm: diasAtras(9, 17), oQueFoiFeito: "Post patrocinado + vitrine", usuario: "Marketing" },
  { id: "h7", alertaId: "compra-revenda-ex7", tela: "compras", titulo: "Camiseta Lisa Básica Preta", urgencia: "URGENTE", criadoEm: diasAtras(18, 8), concluidoEm: diasAtras(16, 9), oQueFoiFeito: "Pedido de 400 un na Têxtil Nordeste", usuario: "Rogers" },
];
