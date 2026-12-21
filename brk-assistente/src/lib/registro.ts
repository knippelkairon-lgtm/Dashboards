"use client";
// Registro de alertas concluídos e de quando cada alerta apareceu pela primeira vez.
// Hoje fica salvo no navegador (localStorage). Na fase Supabase, troca-se só este arquivo.
import { useSyncExternalStore } from "react";
import { HISTORICO_EXEMPLO } from "./dados-exemplo";
import type { RegistroAcao } from "./tipos";

const CHAVE_REGISTROS = "brk.registros.v1";
const CHAVE_VISTOS = "brk.vistos.v1";
const EVENTO = "brk-registro-mudou";

/** Depois de concluído, o alerta some e só volta se o problema continuar após este prazo. */
export const DIAS_OCULTO_APOS_CONCLUIR = 7;

function ler<T>(chave: string, padrao: T): T {
  if (typeof window === "undefined") return padrao;
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? (JSON.parse(bruto) as T) : padrao;
  } catch {
    return padrao;
  }
}

function gravar(chave: string, valor: unknown) {
  localStorage.setItem(chave, JSON.stringify(valor));
  window.dispatchEvent(new Event(EVENTO));
}

export function lerRegistros(): RegistroAcao[] {
  return ler<RegistroAcao[]>(CHAVE_REGISTROS, []);
}

/** Registros do usuário + histórico de exemplo (enquanto não há dados reais). */
export function historicoCompleto(registros: RegistroAcao[]): RegistroAcao[] {
  return [...registros, ...HISTORICO_EXEMPLO].sort((a, b) =>
    b.concluidoEm.localeCompare(a.concluidoEm),
  );
}

/** Guarda a primeira vez que cada alerta apareceu (base do SLA). */
export function marcarVistos(ids: string[]): Record<string, string> {
  const vistos = ler<Record<string, string>>(CHAVE_VISTOS, {});
  const agora = new Date().toISOString();
  let mudou = false;
  for (const id of ids) {
    if (!vistos[id]) {
      vistos[id] = agora;
      mudou = true;
    }
  }
  if (mudou) localStorage.setItem(CHAVE_VISTOS, JSON.stringify(vistos));
  return vistos;
}

export function concluirAlerta(r: Omit<RegistroAcao, "id" | "concluidoEm" | "criadoEm">) {
  const vistos = ler<Record<string, string>>(CHAVE_VISTOS, {});
  const agora = new Date().toISOString();
  const registro: RegistroAcao = {
    ...r,
    id: `${r.alertaId}-${Date.now()}`,
    criadoEm: vistos[r.alertaId] ?? agora,
    concluidoEm: agora,
  };
  gravar(CHAVE_REGISTROS, [registro, ...lerRegistros()]);
  // Se o alerta voltar depois, o SLA conta a partir da nova aparição.
  delete vistos[r.alertaId];
  localStorage.setItem(CHAVE_VISTOS, JSON.stringify(vistos));
}

export function desfazerConclusao(registroId: string) {
  gravar(
    CHAVE_REGISTROS,
    lerRegistros().filter((r) => r.id !== registroId),
  );
}

/** Ids de alertas concluídos há menos de DIAS_OCULTO_APOS_CONCLUIR dias. */
export function idsOcultos(registros: RegistroAcao[]): Set<string> {
  const limite = Date.now() - DIAS_OCULTO_APOS_CONCLUIR * 86_400_000;
  return new Set(
    registros.filter((r) => new Date(r.concluidoEm).getTime() > limite).map((r) => r.alertaId),
  );
}

const VAZIO: RegistroAcao[] = [];
let cacheBruto: string | null = null;
let cacheValor: RegistroAcao[] = VAZIO;

function assinar(aoMudar: () => void) {
  window.addEventListener(EVENTO, aoMudar);
  window.addEventListener("storage", aoMudar);
  return () => {
    window.removeEventListener(EVENTO, aoMudar);
    window.removeEventListener("storage", aoMudar);
  };
}

function fotoAtual(): RegistroAcao[] {
  const bruto = localStorage.getItem(CHAVE_REGISTROS);
  if (bruto !== cacheBruto) {
    cacheBruto = bruto;
    try {
      cacheValor = bruto ? (JSON.parse(bruto) as RegistroAcao[]) : VAZIO;
    } catch {
      cacheValor = VAZIO;
    }
  }
  return cacheValor;
}

/** Hook: registros sempre atualizados, inclusive entre abas abertas. */
export function useRegistros(): RegistroAcao[] {
  return useSyncExternalStore(assinar, fotoAtual, () => VAZIO);
}
