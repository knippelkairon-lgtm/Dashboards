import "server-only";
// Regras de cálculo editáveis em Configurações (tabela regras_negocio, uma linha só).
// Sem tabela ou sem linha, valem as regras padrão.
import { REGRAS_PADRAO } from "@/lib/regras";
import type { RegrasNegocio } from "@/lib/tipos";
import { supabaseAdmin, supabaseConfigurado } from "./supabase-admin";

export interface RegrasComOrigem extends RegrasNegocio {
  atualizadoEm?: string;
  atualizadoPor?: string;
}

let cache: { valor: RegrasComOrigem; ate: number } | null = null;

export async function lerRegras(): Promise<RegrasComOrigem> {
  if (cache && cache.ate > Date.now()) return cache.valor;
  let valor: RegrasComOrigem = { ...REGRAS_PADRAO };
  if (supabaseConfigurado()) {
    const { data } = await supabaseAdmin().from("regras_negocio").select("*").eq("id", 1).maybeSingle();
    if (data) {
      valor = {
        margemSegurancaDias: Number(data.margem_seguranca_dias),
        coberturaAlvoDias: Number(data.cobertura_alvo_dias),
        margemMinima: Number(data.margem_minima),
        descontoMaximo: Number(data.desconto_maximo),
        taxaSelicAnual: Number(data.taxa_selic_anual),
        atualizadoEm: data.atualizado_em,
        atualizadoPor: data.atualizado_por,
      };
    }
  }
  cache = { valor, ate: Date.now() + 60_000 };
  return valor;
}

export async function salvarRegras(r: RegrasNegocio, email: string): Promise<void> {
  const { error } = await supabaseAdmin().from("regras_negocio").upsert({
    id: 1,
    margem_seguranca_dias: r.margemSegurancaDias,
    cobertura_alvo_dias: r.coberturaAlvoDias,
    margem_minima: r.margemMinima,
    desconto_maximo: r.descontoMaximo,
    taxa_selic_anual: r.taxaSelicAnual,
    atualizado_em: new Date().toISOString(),
    atualizado_por: email,
  });
  if (error) throw new Error(`regras_negocio: ${error.message}`);
  cache = null;
}
