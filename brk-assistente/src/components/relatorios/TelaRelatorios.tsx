"use client";
import { useMemo, useState } from "react";
import { dataHora, duracao, inteiro } from "@/lib/formato";
import { historicoCompleto, useRegistros } from "@/lib/registro";
import { horasResposta, mediaHoras } from "@/lib/sla";
import type { RegistroAcao } from "@/lib/tipos";
import { Cabecalho, Filtros, Kpi, Vazio } from "../ui";

type Periodo = "mes" | "mes_passado" | "7d" | "30d" | "personalizado";
type Tela = "todas" | RegistroAcao["tela"];

function paraInput(d: Date) {
  return d.toISOString().slice(0, 10);
}

function intervalo(periodo: Periodo, inicio: string, fim: string): [Date, Date] {
  const hoje = new Date();
  switch (periodo) {
    case "mes":
      return [new Date(hoje.getFullYear(), hoje.getMonth(), 1), hoje];
    case "mes_passado":
      return [
        new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1),
        new Date(hoje.getFullYear(), hoje.getMonth(), 0, 23, 59, 59),
      ];
    case "7d":
      return [new Date(Date.now() - 7 * 86_400_000), hoje];
    case "30d":
      return [new Date(Date.now() - 30 * 86_400_000), hoje];
    case "personalizado":
      return [new Date(`${inicio}T00:00:00`), new Date(`${fim}T23:59:59`)];
  }
}

function exportarCSV(linhas: RegistroAcao[]) {
  const cab = ["Concluído em", "Tela", "Alerta", "Urgência", "O que foi feito", "Quem", "Tempo de resposta (h)"];
  const corpo = linhas.map((r) => [
    dataHora(r.concluidoEm),
    r.tela === "compras" ? "Assistente de Compras" : "Dash Trade",
    r.titulo,
    r.urgencia,
    r.oQueFoiFeito,
    r.usuario,
    horasResposta(r).toFixed(1).replace(".", ","),
  ]);
  const csv = [cab, ...corpo]
    .map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `relatorio-brk-${paraInput(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function TelaRelatorios() {
  const registros = useRegistros();
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [tela, setTela] = useState<Tela>("todas");
  const [inicio, setInicio] = useState(() => paraInput(new Date(Date.now() - 30 * 86_400_000)));
  const [fim, setFim] = useState(() => paraInput(new Date()));

  const linhas = useMemo(() => {
    const [de, ate] = intervalo(periodo, inicio, fim);
    return historicoCompleto(registros).filter((r) => {
      const d = new Date(r.concluidoEm);
      return d >= de && d <= ate && (tela === "todas" || r.tela === tela);
    });
  }, [registros, periodo, inicio, fim, tela]);

  const urgentes = linhas.filter((r) => r.urgencia === "URGENTE" || r.urgencia === "CRÍTICO");
  const ate24h = linhas.filter((r) => horasResposta(r) <= 24).length;

  return (
    <div className="mx-auto max-w-6xl">
      <Cabecalho
        titulo="Relatórios"
        subtitulo="O que foi feito com cada alerta e o tempo de resposta (SLA)."
        extra={undefined}
      />

      <div className="nao-imprimir flex flex-wrap items-start justify-between gap-3">
        <Filtros<Periodo>
          valor={periodo}
          onMudar={setPeriodo}
          opcoes={[
            { valor: "mes", rotulo: "Este mês" },
            { valor: "mes_passado", rotulo: "Mês passado" },
            { valor: "7d", rotulo: "Últimos 7 dias" },
            { valor: "30d", rotulo: "Últimos 30 dias" },
            { valor: "personalizado", rotulo: "Escolher datas" },
          ]}
        />
        <div className="flex gap-2">
          <button
            onClick={() => exportarCSV(linhas)}
            className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm hover:border-dourado/60 hover:text-dourado"
          >
            ⬇ Exportar Excel (CSV)
          </button>
          <button
            onClick={() => window.print()}
            className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm hover:border-dourado/60 hover:text-dourado"
          >
            🖨 Imprimir / PDF
          </button>
        </div>
      </div>

      {periodo === "personalizado" && (
        <div className="nao-imprimir mb-4 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            De
            <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className="rounded-lg border border-borda bg-superficie px-2 py-1.5" />
          </label>
          <label className="flex items-center gap-2">
            Até
            <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} className="rounded-lg border border-borda bg-superficie px-2 py-1.5" />
          </label>
        </div>
      )}

      <Filtros<Tela>
        valor={tela}
        onMudar={setTela}
        opcoes={[
          { valor: "todas", rotulo: "Todas as telas" },
          { valor: "compras", rotulo: "Assistente de Compras" },
          { valor: "trade", rotulo: "Dash Trade" },
        ]}
      />

      <section className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi rotulo="Alertas concluídos" valor={inteiro(linhas.length)} />
        <Kpi rotulo="Tempo médio de resposta" valor={duracao(mediaHoras(linhas))} />
        <Kpi rotulo="Tempo médio (urgentes)" valor={duracao(mediaHoras(urgentes))} detalhe="Urgente / Crítico" />
        <Kpi
          rotulo="Resolvidos em até 24 h"
          valor={linhas.length ? `${Math.round((ate24h / linhas.length) * 100)}%` : "—"}
        />
      </section>

      {linhas.length === 0 ? (
        <Vazio>Nenhum alerta concluído nesse período.</Vazio>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-borda">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-superficie-2 text-texto-2">
              <tr>
                <th className="px-4 py-3 font-medium">Concluído em</th>
                <th className="px-4 py-3 font-medium">Tela</th>
                <th className="px-4 py-3 font-medium">Alerta</th>
                <th className="px-4 py-3 font-medium">Urgência</th>
                <th className="px-4 py-3 font-medium">O que foi feito</th>
                <th className="px-4 py-3 font-medium">Quem</th>
                <th className="px-4 py-3 text-right font-medium">Tempo de resposta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borda bg-superficie">
              {linhas.map((r) => (
                <tr key={r.id}>
                  <td className="num whitespace-nowrap px-4 py-3">{dataHora(r.concluidoEm)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-texto-2">{r.tela === "compras" ? "Compras" : "Trade"}</td>
                  <td className="px-4 py-3 font-medium">{r.titulo}</td>
                  <td className="px-4 py-3 text-texto-2">{r.urgencia}</td>
                  <td className="px-4 py-3">{r.oQueFoiFeito}</td>
                  <td className="px-4 py-3 text-texto-2">{r.usuario}</td>
                  <td className="num whitespace-nowrap px-4 py-3 text-right">{duracao(horasResposta(r))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-texto-2">
        Inclui um histórico de exemplo até o sistema estar ligado ao banco de dados.
      </p>
    </div>
  );
}
