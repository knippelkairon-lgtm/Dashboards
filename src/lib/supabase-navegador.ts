"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente do navegador (chave pública "anon"). Não acessa nada sensível:
 * as tabelas de chaves têm RLS sem nenhuma política, então este cliente não lê nem grava nelas.
 * A sessão fica salva no navegador (localStorage) para a TV e os computadores do time não
 * precisarem entrar toda vez. As Configurações continuam exigindo o código de duas etapas
 * e saem sozinhas depois de 10 minutos parado.
 */
let cliente: SupabaseClient | null = null;

export function supabaseNavegadorDisponivel(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function supabaseNavegador(): SupabaseClient {
  cliente ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: {
      persistSession: true,
      storage: typeof window !== "undefined" ? window.localStorage : undefined,
      storageKey: "brk-sessao",
      autoRefreshToken: true,
    },
  });
  return cliente;
}
