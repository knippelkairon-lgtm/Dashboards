"use client";
import { dataHora, duracao } from "@/lib/formato";
import { desfazerConclusao, DIAS_OCULTO_APOS_CONCLUIR } from "@/lib/registro";
import { horasResposta, ultimosDias } from "@/lib/sla";
import type { RegistroAcao } from "@/lib/tipos";

/** Lista do que foi concluído nos últimos dias, com opção de desfazer. */
export function ConcluidosRecentes({
  tela,
  registros,
  grande,
}: {
  tela: RegistroAcao["tela"];
  registros: RegistroAcao[];
  grande?: boolean;
}) {
  const recentes = ultimosDias(
    registros.filter((r) => r.tela === tela),
    DIAS_OCULTO_APOS_CONCLUIR,
  );
  if (recentes.length === 0) return null;

  return (
    <details className="nao-imprimir mt-8 rounded-xl border border-borda bg-superficie">
      <summary className={`cursor-pointer select-none p-4 text-texto-2 hover:text-texto ${grande ? "text-lg" : "text-sm"}`}>
        ✓ Concluídos nos últimos {DIAS_OCULTO_APOS_CONCLUIR} dias ({recentes.length})
      </summary>
      <ul className="divide-y divide-borda border-t border-borda">
        {recentes.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div>
              <p className="font-medium">{r.titulo}</p>
              <p className="text-texto-2">
                {r.oQueFoiFeito} · {dataHora(r.concluidoEm)} · respondido em {duracao(horasResposta(r))}
              </p>
            </div>
            <button
              onClick={() => desfazerConclusao(r.id)}
              className="rounded-lg border border-borda px-3 py-1.5 text-texto-2 hover:text-texto"
            >
              Desfazer
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
