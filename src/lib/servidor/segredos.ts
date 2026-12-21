import "server-only";
import { CATALOGO_SEGREDOS, definicao, type StatusSegredo } from "@/lib/catalogo-segredos";
import { cifrar, criptoDisponivel, decifrar } from "./cripto";
import { supabaseAdmin, supabaseConfigurado } from "./supabase-admin";

const TABELA = "segredos";
const AUDITORIA = "segredos_auditoria";
const TENTATIVAS = "segredos_tentativas";

/** Limite de alterações por administrador: evita abuso se uma sessão for roubada. */
const LIMITE_ALTERACOES = 20;
const JANELA_MINUTOS = 15;

const CACHE_MS = 60_000;
const cache = new Map<string, { valor: string | null; ate: number }>();

function mostraFinal(nome: string) {
  return !/SENHA|USUARIO/.test(nome);
}

/** Valor de uma chave para uso no servidor: primeiro o salvo pela tela, senão a variável da Vercel. */
export async function obterSegredo(nome: string): Promise<string | null> {
  if (!definicao(nome)) throw new Error(`Segredo fora do catálogo: ${nome}`);
  const emCache = cache.get(nome);
  if (emCache && emCache.ate > Date.now()) return emCache.valor;

  let valor: string | null = null;
  if (supabaseConfigurado() && criptoDisponivel()) {
    const { data } = await supabaseAdmin().from(TABELA).select("valor_cifrado").eq("nome", nome).maybeSingle();
    if (data?.valor_cifrado) valor = decifrar(nome, data.valor_cifrado);
  }
  valor ??= process.env[nome] || null;
  cache.set(nome, { valor, ate: Date.now() + CACHE_MS });
  return valor;
}

/** Situação de cada chave, SEM o valor (no máximo os 4 últimos caracteres de chaves/tokens). */
export async function listarStatus(): Promise<StatusSegredo[]> {
  const salvos = new Map<string, { final: string | null; atualizado_em: string; atualizado_por: string }>();
  if (supabaseConfigurado()) {
    const { data, error } = await supabaseAdmin().from(TABELA).select("nome, final, atualizado_em, atualizado_por");
    if (error) throw new Error("Falha ao ler as chaves");
    for (const s of data ?? []) salvos.set(s.nome, s);
  }
  return CATALOGO_SEGREDOS.map(({ nome }) => {
    const s = salvos.get(nome);
    if (s) {
      return {
        nome,
        configurado: true,
        origem: "banco" as const,
        final: s.final ?? undefined,
        atualizadoEm: s.atualizado_em,
        atualizadoPor: s.atualizado_por,
      };
    }
    return { nome, configurado: Boolean(process.env[nome]), origem: process.env[nome] ? ("vercel" as const) : null };
  });
}

export async function registrarTentativaEVerificarLimite(adminId: string) {
  const db = supabaseAdmin();
  const desde = new Date(Date.now() - JANELA_MINUTOS * 60_000).toISOString();
  const { count } = await db
    .from(TENTATIVAS)
    .select("id", { count: "exact", head: true })
    .eq("usuario_id", adminId)
    .gte("criado_em", desde);
  if ((count ?? 0) >= LIMITE_ALTERACOES) return false;
  await db.from(TENTATIVAS).insert({ usuario_id: adminId });
  return true;
}

async function auditar(acao: "salvou" | "removeu" | "bloqueado", nome: string, admin: { id: string; email: string }, ip: string) {
  await supabaseAdmin().from(AUDITORIA).insert({ nome, acao, usuario_id: admin.id, email: admin.email, ip });
}

export async function salvarSegredo(nome: string, valor: string, admin: { id: string; email: string }, ip: string) {
  if (!(await registrarTentativaEVerificarLimite(admin.id))) {
    await auditar("bloqueado", nome, admin, ip);
    return { ok: false as const, status: 429, mensagem: "Muitas alterações seguidas. Aguarde alguns minutos." };
  }
  const { error } = await supabaseAdmin()
    .from(TABELA)
    .upsert({
      nome,
      valor_cifrado: cifrar(nome, valor),
      final: mostraFinal(nome) ? valor.slice(-4) : null,
      atualizado_em: new Date().toISOString(),
      atualizado_por: admin.email,
    });
  if (error) return { ok: false as const, status: 500, mensagem: "Não foi possível salvar" };
  cache.delete(nome);
  await auditar("salvou", nome, admin, ip);
  return { ok: true as const };
}

export async function removerSegredo(nome: string, admin: { id: string; email: string }, ip: string) {
  if (!(await registrarTentativaEVerificarLimite(admin.id))) {
    await auditar("bloqueado", nome, admin, ip);
    return { ok: false as const, status: 429, mensagem: "Muitas alterações seguidas. Aguarde alguns minutos." };
  }
  const { error } = await supabaseAdmin().from(TABELA).delete().eq("nome", nome);
  if (error) return { ok: false as const, status: 500, mensagem: "Não foi possível remover" };
  cache.delete(nome);
  await auditar("removeu", nome, admin, ip);
  return { ok: true as const };
}

export async function ultimasAlteracoes(limite = 20) {
  const { data } = await supabaseAdmin()
    .from(AUDITORIA)
    .select("nome, acao, email, ip, criado_em")
    .order("criado_em", { ascending: false })
    .limit(limite);
  return data ?? [];
}
