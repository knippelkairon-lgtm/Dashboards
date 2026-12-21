"use client";
// Concluídos e "quando o alerta apareceu" (base do SLA).
// Com o Supabase ligado: tudo fica no banco, igual para todos (TV, Rogers, chefe).
// Sem banco (ex.: rodando no PC sem chaves): fica só neste navegador, com histórico de exemplo.
import { useSyncExternalStore } from "react";
import { HISTORICO_EXEMPLO } from "./dados-exemplo";
import { buscar } from "./sessao";
import type { RegistroAcao } from "./tipos";

/** Depois de concluído, o alerta some e só volta se o problema continuar após este prazo. */
export const DIAS_OCULTO_APOS_CONCLUIR = 7;
/** Igual ao servidor: só dá para desfazer nos primeiros minutos. */
export const MINUTOS_PARA_DESFAZER = 15;
const RECARREGAR_MS = 60_000;

type Modo = "carregando" | "banco" | "local";

const CHAVE_REGISTROS = "brk.registros.v1";
const CHAVE_VISTOS = "brk.vistos.v1";

const VAZIO: RegistroAcao[] = [];
let modo: Modo = "carregando";
let registros: RegistroAcao[] = VAZIO;
let erro: string | null = null;
const ouvintes = new Set<() => void>();

function avisar() {
  for (const f of ouvintes) f();
}

function definir(novos: RegistroAcao[]) {
  registros = [...novos].sort((a, b) => b.concluidoEm.localeCompare(a.concluidoEm));
  avisar();
}

function definirErro(msg: string | null) {
  erro = msg;
  avisar();
}

// ---------- modo local (sem banco) ----------

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? (JSON.parse(bruto) as T) : padrao;
  } catch {
    return padrao;
  }
}

function gravarLocal(lista: RegistroAcao[]) {
  localStorage.setItem(CHAVE_REGISTROS, JSON.stringify(lista));
  definir(lista);
}

// ---------- carregar do servidor ----------

let carregando: Promise<void> | null = null;

async function carregar(): Promise<void> {
  carregando ??= (async () => {
    try {
      const r = await buscar("/api/registros");
      const corpo = await r.json();
      if (corpo.modo === "local") {
        modo = "local";
        definir(lerLocal<RegistroAcao[]>(CHAVE_REGISTROS, []));
      } else if (r.ok && corpo.modo === "banco") {
        modo = "banco";
        erro = null;
        // Mantém os que ainda estão sendo salvos (temporários) para não piscarem na tela.
        definir([...registros.filter((x) => x.id.startsWith("temp-")), ...(corpo.registros as RegistroAcao[])]);
      } else {
        definirErro(corpo.mensagem ?? "Não foi possível carregar os concluídos.");
      }
    } catch {
      definirErro("Sem conexão com o servidor. Tentando de novo em 1 minuto.");
    } finally {
      carregando = null;
    }
  })();
  return carregando;
}

let timer: ReturnType<typeof setInterval> | null = null;
const aoFocar = () => {
  if (document.visibilityState === "visible") void carregar();
};

function assinar(f: () => void) {
  ouvintes.add(f);
  if (ouvintes.size === 1) {
    void carregar();
    timer = setInterval(() => void carregar(), RECARREGAR_MS);
    document.addEventListener("visibilitychange", aoFocar);
  }
  return () => {
    ouvintes.delete(f);
    if (ouvintes.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", aoFocar);
    }
  };
}

/** Ao sair ou trocar de usuário: esquece os concluídos do anterior. */
export function limparRegistros() {
  modo = "carregando";
  registros = VAZIO;
  erro = null;
  avisar();
}

/** Hook: concluídos sempre atualizados (recarrega a cada minuto e ao voltar para a aba). */
export function useRegistros(): RegistroAcao[] {
  return useSyncExternalStore(assinar, () => registros, () => VAZIO);
}

/** Hook: mensagem de erro ao salvar/carregar, ou null. */
export function useErroRegistros(): string | null {
  return useSyncExternalStore(assinar, () => erro, () => null);
}

/** Hook: "banco" (Supabase), "local" (só este navegador) ou "carregando". */
export function useModoRegistros(): Modo {
  return useSyncExternalStore(assinar, () => modo, () => "carregando");
}

/** Registros reais + histórico de exemplo só enquanto não há banco. */
export function historicoCompleto(lista: RegistroAcao[]): RegistroAcao[] {
  if (modo === "banco") return lista;
  return [...lista, ...HISTORICO_EXEMPLO].sort((a, b) => b.concluidoEm.localeCompare(a.concluidoEm));
}

/** No modo banco o servidor já guarda isso ao montar os painéis. */
export function marcarVistos(ids: string[]) {
  if (modo === "banco") return;
  const vistos = lerLocal<Record<string, string>>(CHAVE_VISTOS, {});
  const agora = new Date().toISOString();
  let mudou = false;
  for (const id of ids) {
    if (!vistos[id]) {
      vistos[id] = agora;
      mudou = true;
    }
  }
  if (mudou) localStorage.setItem(CHAVE_VISTOS, JSON.stringify(vistos));
}

export async function concluirAlerta(r: Omit<RegistroAcao, "id" | "concluidoEm" | "criadoEm">) {
  const agora = new Date().toISOString();

  if (modo !== "banco") {
    const vistos = lerLocal<Record<string, string>>(CHAVE_VISTOS, {});
    gravarLocal([{ ...r, id: `${r.alertaId}-${Date.now()}`, criadoEm: vistos[r.alertaId] ?? agora, concluidoEm: agora }, ...registros]);
    delete vistos[r.alertaId];
    localStorage.setItem(CHAVE_VISTOS, JSON.stringify(vistos));
    return;
  }

  // Some da tela na hora; se o servidor recusar, volta e mostra o motivo.
  const temporario: RegistroAcao = { ...r, id: `temp-${Date.now()}`, criadoEm: agora, concluidoEm: agora };
  definir([temporario, ...registros]);
  try {
    const resp = await buscar("/api/registros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(r),
    });
    const corpo = await resp.json();
    if (!resp.ok) throw new Error(corpo.mensagem ?? "Não foi possível salvar.");
    erro = null;
    definir([corpo.registro as RegistroAcao, ...registros.filter((x) => x.id !== temporario.id)]);
  } catch (e) {
    registros = registros.filter((x) => x.id !== temporario.id);
    definirErro(`Não salvou "${r.titulo}": ${(e as Error).message}`);
  }
}

export async function desfazerConclusao(registroId: string) {
  if (modo !== "banco") {
    gravarLocal(registros.filter((r) => r.id !== registroId));
    return;
  }
  const antes = registros;
  definir(registros.filter((r) => r.id !== registroId));
  try {
    const resp = await buscar(`/api/registros?id=${encodeURIComponent(registroId)}`, { method: "DELETE" });
    const corpo = await resp.json();
    if (!resp.ok) throw new Error(corpo.mensagem ?? "Não foi possível desfazer.");
    erro = null;
  } catch (e) {
    registros = antes;
    definirErro((e as Error).message);
  }
}

/** No banco, só dá para desfazer nos primeiros minutos; depois vira histórico. */
export function podeDesfazer(r: RegistroAcao, agora: number): boolean {
  if (modo !== "banco") return true;
  return !r.id.startsWith("temp-") && agora - new Date(r.concluidoEm).getTime() < MINUTOS_PARA_DESFAZER * 60_000;
}

/** Ids de alertas concluídos há menos de DIAS_OCULTO_APOS_CONCLUIR dias. */
export function idsOcultos(lista: RegistroAcao[]): Set<string> {
  const limite = Date.now() - DIAS_OCULTO_APOS_CONCLUIR * 86_400_000;
  return new Set(lista.filter((r) => new Date(r.concluidoEm).getTime() > limite).map((r) => r.alertaId));
}
