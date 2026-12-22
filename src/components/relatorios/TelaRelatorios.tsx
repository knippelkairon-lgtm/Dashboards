"use client";
import { useMemo, useState } from "react";
import { dataHora, duracao, inteiro } from "@/lib/formato";
import { historicoCompleto, useModoRegistros, useRegistros } from "@/lib/registro";
import { estoqueDoRegistro, horasResposta, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type RegistroAcao, type TipoEstoque } from "@/lib/tipos";
import { Cabecalho, Filtros, Indicadores, Vazio } from "../ui";

type Periodo = "mes" | "mes_passado" | "7d" | "30d" | "personalizado";
type Tela = "todas" | RegistroAcao["tela"];
type FiltroEstoque = "todos" | TipoEstoque;

function nomeEstoque(r: RegistroAcao): string {
  const e = estoqueDoRegistro(r);
  return e ? NOMES_ESTOQUE[e] : "—";
}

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
  const cab = ["Concluído em", "Tela", "Estoque", "Alerta", "Urgência", "O que foi feito", "Quem", "Tempo de resposta (h)"];
  const corpo = linhas.map((r) => [
    dataHora(r.concluidoEm),
    r.tela === "compras" ? "Assistente de Compras" : "Dash Trade",
    nomeEstoque(r),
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
  const modo = useModoRegistros();
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [tela, setTela] = useState<Tela>("todas");
  const [estoque, setEstoque] = useState<FiltroEstoque>("todos");
  const [inicio, setInicio] = useState(() => paraInput(new Date(Date.now() - 30 * 86_400_000)));
  const [fim, setFim] = useState(() => paraInput(new Date()));

  const linhas = useMemo(() => {
    const [de, ate] = intervalo(periodo, inicio, fim);
    return historicoCompleto(registros).filter((r) => {
      const d = new Date(r.concluidoEm);
      return (
        d >= de &&
        d <= ate &&
        (tela === "todas" || r.tela === tela) &&
        (estoque === "todos" || estoqueDoRegistro(r) === estoque)
      );
    });
  }, [registros, periodo, inicio, fim, tela, estoque]);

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
        <div className="mb-5 flex flex-wrap gap-2">
          <button
            onClick={() => exportarCSV(linhas)}
            className="rounded border border-borda px-3 py-2 text-sm hover:border-texto-2"
          >
            Exportar para Excel
          </button>
          <button
            onClick={() => window.print()}
            className="rounded border border-borda px-3 py-2 text-sm hover:border-texto-2"
          >
            Imprimir ou salvar PDF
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

      <Filtros<FiltroEstoque>
        valor={estoque}
        onMudar={setEstoque}
        opcoes={[
          { valor: "todos", rotulo: "Todos os estoques" },
          ...ESTOQUES_COMPRAS.map((e) => ({ valor: e as FiltroEstoque, rotulo: NOMES_ESTOQUE[e] })),
        ]}
      />

      <Indicadores
        itens={[
          { rotulo: "Tempo médio de resposta", valor: duracao(mediaHoras(linhas)) },
          { rotulo: "Nos urgentes e críticos", valor: duracao(mediaHoras(urgentes)) },
          { rotulo: "Resolvidos em até 24 h", valor: linhas.length ? `${Math.round((ate24h / linhas.length) * 100)}%` : "—" },
          { rotulo: "Alertas concluídos", valor: inteiro(linhas.length) },
        ]}
      />

      {linhas.length === 0 ? (
        <Vazio>Nenhum alerta concluído nesse período.</Vazio>
      ) : (
        <>
        <ul className="divide-y divide-borda border-y border-borda lg:hidden">
          {linhas.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-medium">{r.titulo}</p>
                <p className="num shrink-0 text-sm">{duracao(horasResposta(r))}</p>
              </div>
              <p className="text-sm">{r.oQueFoiFeito}</p>
              <p className="text-[13px] text-texto-2">
                {r.tela === "compras" ? "Compras" : "Trade"}, {nomeEstoque(r)}, {r.urgencia.charAt(0) + r.urgencia.slice(1).toLowerCase()}, {r.usuario}, {dataHora(r.concluidoEm)}
              </p>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto border-t border-borda lg:block">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="text-[13px] text-texto-2">
              <tr>
                <th className="px-3 py-3 font-medium">Concluído em</th>
                <th className="px-3 py-3 font-medium">Tela</th>
                <th className="px-3 py-3 font-medium">Estoque</th>
                <th className="px-3 py-3 font-medium">Alerta</th>
                <th className="px-3 py-3 font-medium">Urgência</th>
                <th className="px-3 py-3 font-medium">O que foi feito</th>
                <th className="px-3 py-3 font-medium">Quem</th>
                <th className="px-3 py-3 text-right font-medium">Tempo de resposta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borda border-t border-borda">
              {linhas.map((r) => (
                <tr key={r.id}>
                  <td className="num whitespace-nowrap px-3 py-3">{dataHora(r.concluidoEm)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-texto-2">{r.tela === "compras" ? "Compras" : "Trade"}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-texto-2">{nomeEstoque(r)}</td>
                  <td className="px-3 py-3 font-medium">{r.titulo}</td>
                  <td className="px-3 py-3 text-texto-2">{r.urgencia.charAt(0) + r.urgencia.slice(1).toLowerCase()}</td>
                  <td className="px-3 py-3">{r.oQueFoiFeito}</td>
                  <td className="px-3 py-3 text-texto-2">{r.usuario}</td>
                  <td className="num whitespace-nowrap px-3 py-3 text-right">{duracao(horasResposta(r))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
      {modo === "local" && (
        <p className="mt-3 text-xs text-texto-2">
          Inclui um histórico de exemplo até o sistema estar ligado ao banco de dados.
        </p>
      )}
    </div>
  );
}
