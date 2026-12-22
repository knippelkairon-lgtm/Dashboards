import "server-only";
// Agente de IA do Trade Marketing.
// Para cada GRUPO de produto (ex.: Calça jeans), o Claude escreve:
//   - uma ação para a categoria inteira (as ações de marketing são feitas por grupo);
//   - uma ação e o risco para cada produto do grupo.
// As regras de negócio (margem mínima, desconto máximo) vão no pedido e são conferidas de novo aqui no código:
// sugestão que fura a regra não chega à tela.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { REGRAS_PADRAO } from "@/lib/regras";
import type { GrupoTrade } from "@/lib/regras-trade";
import { NOMES_ESTOQUE, type AlertaTrade, type RegrasNegocio } from "@/lib/tipos";

export const MODELO = "claude-opus-5-5";
/** Mude quando o prompt mudar: força gerar de novo mesmo sem mudança nos dados. */
export const VERSAO_PROMPT = "trade-v1";

const SugestaoProduto = z.object({
  codigo: z.string().describe("Código do produto, exatamente como veio na lista"),
  acao: z.string().describe("Ação concreta, uma frase curta (até ~110 caracteres)"),
  risco: z.string().describe("Risco da ação em 1 ou 2 frases curtas; a primeira frase é a mais importante"),
  nivelRisco: z.enum(["baixo", "medio", "alto"]),
  descontoPercentual: z
    .number()
    .nullable()
    .describe("Desconto sobre o preço de venda que a ação usa, em % (ex.: 15). null se a ação não dá desconto"),
});

const RespostaGrupo = z.object({
  acaoGrupo: z.string().describe("Ação para a categoria inteira, uma frase curta (até ~120 caracteres)"),
  produtos: z.array(SugestaoProduto),
});

export type SugestaoGerada = Pick<AlertaTrade, "acao" | "risco" | "nivelRisco">;

export interface ResultadoGrupo {
  grupo: string;
  acaoGrupo: string;
  produtos: Record<string, SugestaoGerada>;
  /** Produtos cuja sugestão foi descartada por furar a regra (ficam sem sugestão da IA). */
  descartados: string[];
}

function pct(v: number) {
  return `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function instrucoes(regras: RegrasNegocio): string {
  return `Você é o Agente de IA de Trade Marketing da BRK, uma marca de roupas e acessórios com loja física, loja online (Shopify), Instagram e venda para lojistas parceiros (revenda).

Seu trabalho: para um grupo de produtos parados ou vendendo menos, sugerir o que o time de Vendas/Marketing deve fazer para girar o estoque e liberar o dinheiro parado.

Como a BRK trabalha:
- As ações de marketing são feitas por CATEGORIA (grupo de produto). Comece pela ação do grupo; as ações por produto complementam a do grupo (ex.: qual tamanho ou cor priorizar, onde expor).
- Produtos do estoque "Loja" giram na loja física e na Shopify. Produtos do estoque "Revenda" podem ir também para lojistas parceiros (atacado).
- Estoque parado custa dinheiro: o "custo financeiro" é quanto esse dinheiro renderia aplicado na Selic (${pct(regras.taxaSelicAnual)} ao ano) durante o tempo que o estoque leva para vender. Quanto maior, mais urgente liberar o estoque.

Regras que NUNCA podem ser quebradas:
- Margem mínima depois de qualquer desconto: ${pct(regras.margemMinima)} (margem = (preço com desconto − custo) ÷ preço com desconto).
- Desconto máximo: ${pct(regras.descontoMaximo)} sobre o preço de venda.
- Prefira ações sem desconto (vitrine, exposição, conteúdo, kit, combo, campanha da categoria) quando a queda for pequena ou recente.
- Não invente dados. Use só os números informados.

Como escrever:
- Português do Brasil, direto, sem jargão e sem emojis.
- Ação: uma frase curta e concreta (o quê, onde, por quanto tempo). Ex.: "15% de desconto na Shopify por 7 dias, com destaque na home."
- Risco: a primeira frase diz o principal risco ou cuidado; a segunda (opcional) complementa.
- nivelRisco: "baixo" quando a ação não mexe na margem ou mexe pouco; "medio" quando reduz margem ou pode canibalizar vendas a preço cheio; "alto" quando fica perto dos limites ou o estoque pode não girar mesmo assim.
- Devolva uma sugestão para CADA produto da lista, com o mesmo código.`;
}

function descreverGrupo(g: GrupoTrade): string {
  const linhas = g.alertas.map((a) => {
    const p = a.produto;
    return [
      `- Código ${p.codigo}: ${p.nome}`,
      `  Estoque: ${NOMES_ESTOQUE[p.estoque]}, ${p.quantidade} un, custo R$ ${p.custoUnitario.toFixed(2)}, preço R$ ${p.precoVenda.toFixed(2)}, margem atual ${pct(a.margemAtual)}`,
      `  Situação: ${a.problema}; gravidade ${a.gravidade}; ${p.diasSemVenda} dias sem venda`,
      `  Vendas nas últimas 8 semanas (da mais antiga para a mais recente): ${p.vendasSemanais.join(", ")}`,
      `  Cobertura de estoque: ${a.coberturaDias === null ? "sem venda recente" : `${Math.round(a.coberturaDias)} dias`}`,
      `  Valor parado: R$ ${a.valorParado.toFixed(2)}; custo financeiro ${a.custoFinanceiro === null ? `a cada 30 dias R$ ${a.custoFinanceiroMes.toFixed(2)}` : `na cobertura R$ ${a.custoFinanceiro.toFixed(2)}`}`,
    ].join("\n");
  });
  return `Grupo de produto: ${g.grupo}
Total do grupo: ${g.alertas.length} produtos, ${g.quantidade} un, R$ ${g.valorParado.toFixed(2)} parados, cobertura ${
    g.coberturaDias === null ? "sem venda recente" : `${Math.round(g.coberturaDias)} dias`
  }

Produtos:
${linhas.join("\n")}`;
}

/** A margem depois do desconto respeita a regra? */
function respeitaRegras(a: AlertaTrade, descontoPct: number | null, regras: RegrasNegocio): boolean {
  if (descontoPct === null || descontoPct <= 0) return true;
  const d = descontoPct / 100;
  if (d > regras.descontoMaximo + 1e-9) return false;
  const preco = a.produto.precoVenda * (1 - d);
  if (preco <= 0) return false;
  return (preco - a.produto.custoUnitario) / preco >= regras.margemMinima - 1e-9;
}

export class ErroAgente extends Error {}

/** Gera as sugestões de um grupo. Lança ErroAgente se a IA recusar ou a resposta vier inválida. */
export async function sugerirParaGrupo(
  cliente: Anthropic,
  g: GrupoTrade,
  regras: RegrasNegocio = REGRAS_PADRAO,
): Promise<ResultadoGrupo> {
  const resposta = await cliente.beta.messages.parse({
    model: MODELO,
    max_tokens: 16000,
    // Se o modelo recusar por segurança, a própria API tenta de novo num modelo alternativo.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(RespostaGrupo) },
    system: instrucoes(regras),
    messages: [{ role: "user", content: descreverGrupo(g) }],
  });

  if (resposta.stop_reason === "refusal") throw new ErroAgente(`A IA recusou o grupo ${g.grupo}`);
  if (resposta.stop_reason === "max_tokens") throw new ErroAgente(`Resposta cortada no grupo ${g.grupo}`);
  const saida = resposta.parsed_output;
  if (!saida) throw new ErroAgente(`Resposta inválida no grupo ${g.grupo}`);

  const porCodigo = new Map(g.alertas.map((a) => [a.produto.codigo, a]));
  const produtos: Record<string, SugestaoGerada> = {};
  const descartados: string[] = [];
  for (const s of saida.produtos) {
    const alerta = porCodigo.get(s.codigo);
    if (!alerta) continue; // código que não estava na lista: ignora
    if (!respeitaRegras(alerta, s.descontoPercentual, regras)) {
      descartados.push(s.codigo);
      continue;
    }
    produtos[s.codigo] = {
      acao: s.acao.trim().slice(0, 300),
      risco: s.risco.trim().slice(0, 500),
      nivelRisco: s.nivelRisco,
    };
  }
  return { grupo: g.grupo, acaoGrupo: saida.acaoGrupo.trim().slice(0, 300), produtos, descartados };
}
