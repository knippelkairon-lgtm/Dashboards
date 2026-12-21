"use client";
import { useCallback, useEffect, useState } from "react";
import { buscar } from "@/lib/sessao";

/** Tempo entre atualizações automáticas da tela. */
export const INTERVALO_ATUALIZACAO_MS = 5 * 60 * 1000;

/** Busca os dados de um painel na API e atualiza sozinho de tempos em tempos. */
export function usePainel<T>(url: string) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await buscar(url);
      if (!r.ok) throw new Error(`Erro ${r.status}`);
      setDados((await r.json()) as T);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    } finally {
      setCarregando(false);
    }
  }, [url]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial dos dados
    atualizar();
    const t = setInterval(atualizar, INTERVALO_ATUALIZACAO_MS);
    return () => clearInterval(t);
  }, [atualizar]);

  return { dados, erro, carregando, atualizar };
}
