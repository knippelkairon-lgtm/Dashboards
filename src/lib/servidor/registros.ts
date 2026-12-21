import "server-only";
import type { TelaRegistro } from "@/lib/papeis";
import type { RegistroAcao } from "@/lib/tipos";
import type { Usuario } from "./auth";
import { supabaseAdmin } from "./supabase-admin";

/**
 * Concluídos e "primeira vez que o alerta apareceu" (base do SLA), guardados no Supabase.
 * Só o servidor grava (chave de serviço). O navegador nunca acessa essas tabelas direto.
 */
const TABELA = "registros_acao";
const VISTOS = "alertas_vistos";

/** Depois de concluído, o alerta some e só volta se o problema continuar após este prazo. */
export const DIAS_OCULTO = 7;
/** Por quanto tempo dá para desfazer um "Concluir" (depois vira histórico definitivo). */
export const MINUTOS_PARA_DESFAZER = 15;
/** Proteção contra abuso: máximo de conclusões por endereço de rede. */
const LIMITE_POR_IP = 30;
const JANELA_LIMITE_MIN = 10;

interface Linha {
  id: string;
  alerta_id: string;
  tela: "compras" | "trade";
  titulo: string;
  urgencia: string;
  criado_em: string;
  concluido_em: string;
  o_que_foi_feito: string;
  usuario: string;
}

const COLUNAS = "id, alerta_id, tela, titulo, urgencia, criado_em, concluido_em, o_que_foi_feito, usuario";

function paraRegistro(l: Linha): RegistroAcao {
  return {
    id: l.id,
    alertaId: l.alerta_id,
    tela: l.tela,
    titulo: l.titulo,
    urgencia: l.urgencia,
    criadoEm: l.criado_em,
    concluidoEm: l.concluido_em,
    oQueFoiFeito: l.o_que_foi_feito,
    usuario: l.usuario,
  };
}

export class ErroRegistro extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export async function listarRegistros(telas: TelaRegistro[]): Promise<RegistroAcao[]> {
  const { data, error } = await supabaseAdmin()
    .from(TABELA)
    .select(COLUNAS)
    .in("tela", telas)
    .order("concluido_em", { ascending: false })
    .limit(5000);
  if (error) throw new ErroRegistro(500, "Não foi possível ler os concluídos");
  return (data as Linha[]).map(paraRegistro);
}

export interface NovoRegistro {
  alertaId: string;
  tela: "compras" | "trade";
  titulo: string;
  urgencia: string;
  oQueFoiFeito: string;
}

function texto(v: unknown, max: number, obrigatorio = true): string {
  if (typeof v !== "string") throw new ErroRegistro(400, "Dados inválidos");
  const t = v.trim();
  if ((obrigatorio && !t) || t.length > max) throw new ErroRegistro(400, "Dados inválidos");
  return t;
}

/** Valida o que veio do navegador: nada fora do formato entra no banco. */
export function validarNovo(corpo: unknown): NovoRegistro {
  if (!corpo || typeof corpo !== "object") throw new ErroRegistro(400, "Dados inválidos");
  const c = corpo as Record<string, unknown>;
  if (c.tela !== "compras" && c.tela !== "trade") throw new ErroRegistro(400, "Dados inválidos");
  return {
    alertaId: texto(c.alertaId, 200),
    tela: c.tela,
    titulo: texto(c.titulo, 300),
    urgencia: texto(c.urgencia, 30),
    oQueFoiFeito: texto(c.oQueFoiFeito, 1000),
  };
}

/** "Quem fez" vem do login, nunca do navegador. */
export async function registrar(novo: NovoRegistro, usuario: Usuario, ip: string): Promise<RegistroAcao> {
  const db = supabaseAdmin();
  const desde = new Date(Date.now() - JANELA_LIMITE_MIN * 60_000).toISOString();
  const { count } = await db.from(TABELA).select("id", { count: "exact", head: true }).eq("ip", ip).gte("concluido_em", desde);
  if ((count ?? 0) >= LIMITE_POR_IP) throw new ErroRegistro(429, "Muitas conclusões em pouco tempo. Tente de novo em alguns minutos.");

  const { data: visto } = await db.from(VISTOS).select("visto_em").eq("alerta_id", novo.alertaId).maybeSingle();
  const agora = new Date().toISOString();

  const { data, error } = await db
    .from(TABELA)
    .insert({
      alerta_id: novo.alertaId,
      tela: novo.tela,
      titulo: novo.titulo,
      urgencia: novo.urgencia,
      o_que_foi_feito: novo.oQueFoiFeito,
      usuario: usuario.nome.slice(0, 120),
      usuario_id: usuario.id,
      criado_em: visto?.visto_em ?? agora,
      concluido_em: agora,
      ip,
    })
    .select(COLUNAS)
    .single();
  if (error || !data) throw new ErroRegistro(500, "Não foi possível salvar. Confira se a atualização do banco foi rodada.");

  // Se o alerta voltar depois, o SLA conta a partir da nova aparição.
  await db.from(VISTOS).delete().eq("alerta_id", novo.alertaId);
  return paraRegistro(data as Linha);
}

/** Só quem concluiu (ou chefia/admin) desfaz, e só nos primeiros minutos. */
export async function desfazer(id: string, usuario: Usuario): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErroRegistro(400, "Dados inválidos");
  const db = supabaseAdmin();
  const limite = new Date(Date.now() - MINUTOS_PARA_DESFAZER * 60_000).toISOString();
  let consulta = db.from(TABELA).delete().eq("id", id).gte("concluido_em", limite);
  if (usuario.papel !== "admin" && usuario.papel !== "chefia") consulta = consulta.eq("usuario_id", usuario.id);
  const { data, error } = await consulta.select("id, alerta_id");
  if (error) throw new ErroRegistro(500, "Não foi possível desfazer");
  if (!data?.length) throw new ErroRegistro(409, `Só quem concluiu pode desfazer, e só nos primeiros ${MINUTOS_PARA_DESFAZER} minutos.`);
}

/**
 * Guarda a primeira vez que cada alerta apareceu. Ignora os que estão ocultos por terem
 * sido concluídos há pouco (assim o SLA de um alerta que volta começa quando ele volta).
 */
export async function marcarVistos(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = supabaseAdmin();
  const desde = new Date(Date.now() - DIAS_OCULTO * 86_400_000).toISOString();
  const { data: recentes } = await db.from(TABELA).select("alerta_id").in("alerta_id", ids).gte("concluido_em", desde);
  const ocultos = new Set((recentes ?? []).map((r: { alerta_id: string }) => r.alerta_id));
  const linhas = ids.filter((id) => !ocultos.has(id)).map((alerta_id) => ({ alerta_id }));
  if (!linhas.length) return;
  await db.from(VISTOS).upsert(linhas, { onConflict: "alerta_id", ignoreDuplicates: true });
}
