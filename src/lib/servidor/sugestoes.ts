import "server-only";
// Sugestões do Agente de IA: gerar (na sincronização) e ler (ao montar o painel).
// Só gera de novo o grupo cujos dados mudaram, ou depois de DIAS_VALIDADE: economiza chamadas à IA.
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { REGRAS_PADRAO } from "@/lib/regras";
import { agruparPorGrupo, type GrupoTrade } from "@/lib/regras-trade";
import type { AlertaTrade, RegrasNegocio } from "@/lib/tipos";
import { ErroAgente, MODELO, sugerirParaGrupo, VERSAO_PROMPT, type SugestaoGerada } from "./agente-trade";
import { obterSegredo } from "./segredos";
import { supabaseAdmin, supabaseConfigurado } from "./supabase-admin";

const DIAS_VALIDADE = 7;
/** Quantos grupos a IA analisa ao mesmo tempo. */
const PARALELO = 3;

export interface SugestoesSalvas {
  produtos: Record<string, SugestaoGerada>;
  grupos: Record<string, string>;
}

const VAZIO: SugestoesSalvas = { produtos: {}, grupos: {} };

/** Impressão digital dos dados do grupo: muda quando estoque, vendas, preço ou regras mudam. */
function hashGrupo(g: GrupoTrade, regras: RegrasNegocio): string {
  const dados = {
    v: VERSAO_PROMPT,
    m: MODELO,
    r: regras,
    p: g.alertas
      .map((a) => [a.produto.codigo, a.produto.quantidade, a.produto.custoUnitario, a.produto.precoVenda, a.produto.vendasSemanais, a.gravidade])
      .sort(),
  };
  return createHash("sha256").update(JSON.stringify(dados)).digest("hex");
}

/** Lê as sugestões já geradas. Sem banco, ou se a tabela ainda não existe, devolve vazio. */
export async function lerSugestoes(): Promise<SugestoesSalvas> {
  if (!supabaseConfigurado()) return VAZIO;
  const db = supabaseAdmin();
  const [prod, grp] = await Promise.all([
    db.from("sugestoes_trade").select("produto_codigo, acao, risco, nivel_risco"),
    db.from("sugestoes_grupo_trade").select("grupo, acao"),
  ]);
  if (prod.error) return VAZIO;
  const produtos: SugestoesSalvas["produtos"] = {};
  for (const l of prod.data ?? []) {
    produtos[l.produto_codigo] = { acao: l.acao, risco: l.risco, nivelRisco: l.nivel_risco };
  }
  const grupos: SugestoesSalvas["grupos"] = {};
  for (const l of grp.data ?? []) grupos[l.grupo] = l.acao;
  return { produtos, grupos };
}

export interface ResumoGeracao {
  gerados: number;
  pulados: number;
  falhas: string[];
  descartados: number;
}

/** Gera (ou atualiza) as sugestões da IA para os alertas do Trade Marketing. */
export async function gerarSugestoesTrade(
  alertas: AlertaTrade[],
  forcar = false,
  regras: RegrasNegocio = REGRAS_PADRAO,
): Promise<ResumoGeracao | null> {
  const chave = await obterSegredo("ANTHROPIC_API_KEY").catch(() => null);
  if (!chave || !supabaseConfigurado()) return null;

  const cliente = new Anthropic({ apiKey: chave });
  const db = supabaseAdmin();
  const grupos = agruparPorGrupo(alertas);

  const { data: salvos } = await db.from("sugestoes_grupo_trade").select("grupo, entrada_hash, gerada_em");
  const anterior = new Map((salvos ?? []).map((s) => [s.grupo, s]));
  const limite = Date.now() - DIAS_VALIDADE * 86_400_000;

  const resumo: ResumoGeracao = { gerados: 0, pulados: 0, falhas: [], descartados: 0 };
  const fila = grupos.filter((g) => {
    const s = anterior.get(g.grupo);
    const atual = !forcar && s && s.entrada_hash === hashGrupo(g, regras) && new Date(s.gerada_em).getTime() > limite;
    if (atual) resumo.pulados++;
    return !atual;
  });

  async function processar(g: GrupoTrade) {
    try {
      const r = await sugerirParaGrupo(cliente, g, regras);
      const hash = hashGrupo(g, regras);
      const agora = new Date().toISOString();
      const linhas = Object.entries(r.produtos).map(([codigo, s]) => ({
        produto_codigo: codigo,
        acao: s.acao,
        risco: s.risco,
        nivel_risco: s.nivelRisco,
        grupo: g.grupo,
        modelo: MODELO,
        entrada_hash: hash,
        gerada_em: agora,
      }));
      if (linhas.length) {
        const { error } = await db.from("sugestoes_trade").upsert(linhas, { onConflict: "produto_codigo" });
        if (error) throw new Error("Não foi possível salvar as sugestões dos produtos");
      }
      // Produto descartado (furou a regra de margem/desconto): apaga a sugestão antiga dele.
      if (r.descartados.length) await db.from("sugestoes_trade").delete().in("produto_codigo", r.descartados);
      const { error } = await db
        .from("sugestoes_grupo_trade")
        .upsert({ grupo: g.grupo, acao: r.acaoGrupo, entrada_hash: hash, modelo: MODELO, gerada_em: agora }, { onConflict: "grupo" });
      if (error) throw new Error("Não foi possível salvar a sugestão do grupo");
      resumo.gerados++;
      resumo.descartados += r.descartados.length;
    } catch (e) {
      const motivo =
        e instanceof ErroAgente
          ? e.message
          : e instanceof Anthropic.AuthenticationError
            ? "chave do Claude inválida"
            : e instanceof Anthropic.RateLimitError
              ? "limite de uso da IA atingido"
              : e instanceof Anthropic.APIError
                ? `erro da IA (${e.status})`
                : (e as Error).message;
      console.error("[agente-trade]", g.grupo, motivo);
      resumo.falhas.push(`${g.grupo}: ${motivo}`);
    }
  }

  for (let i = 0; i < fila.length; i += PARALELO) {
    await Promise.all(fila.slice(i, i + PARALELO).map(processar));
  }
  return resumo;
}

/** Resumo em português da última geração (vai para o registro da sincronização). */
export function textoResumoIA(r: ResumoGeracao | null): string {
  if (!r) return "Agente de IA: chave do Claude não cadastrada.";
  const partes = [`Agente de IA: ${r.gerados} grupo(s) gerado(s), ${r.pulados} sem mudança`];
  if (r.descartados) partes.push(`${r.descartados} sugestão(ões) descartada(s) por furar margem/desconto`);
  if (r.falhas.length) partes.push(`falhas: ${r.falhas.join("; ")}`);
  return partes.join(", ") + ".";
}
