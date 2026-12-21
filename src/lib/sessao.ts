"use client";
// Chamadas à API com o login de quem está usando a tela.
import { supabaseNavegador, supabaseNavegadorDisponivel } from "./supabase-navegador";

/** Avisado quando o servidor responde 401 (sessão expirou ou foi removida). */
export const EVENTO_SESSAO_EXPIRADA = "brk:sessao-expirada";

export async function tokenAtual(): Promise<string | null> {
  if (!supabaseNavegadorDisponivel()) return null;
  const { data } = await supabaseNavegador().auth.getSession();
  return data.session?.access_token ?? null;
}

/** fetch com o token do usuário. Sem banco configurado (PC de desenvolvimento), vai sem token. */
export async function buscar(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await tokenAtual();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const r = await fetch(url, { cache: "no-store", ...init, headers });
  if (r.status === 401 && token) window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA));
  return r;
}
