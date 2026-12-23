"use client";
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { dataHora, duracao, inteiro } from "@/lib/formato";
import { historicoCompleto, useModoRegistros, useRegistros } from "@/lib/registro";
import { estoqueDoRegistro, horasResposta, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type RegistroAcao, type TipoEstoque } from "@/lib/tipos";
import { useSessao } from "../Sessao";
import { Cabecalho, Filtros, Indicadores, Vazio } from "../ui";
import { RelatorioImpresso } from "./RelatorioImpresso";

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

/** Período equivalente logo antes, para comparar: mês com mês (até o mesmo dia), dias com dias. */
function intervaloAnterior(periodo: Periodo, de: Date, ate: Date): [Date, Date] {
  if (periodo === "mes" || periodo === "mes_passado") {
    const inicio = new Date(de.getFullYear(), de.getMonth() - 1, 1);
    const fimDoMes = new Date(de.getFullYear(), de.getMonth(), 0, 23, 59, 59);
    if (periodo === "mes_passado") return [inicio, fimDoMes];
    const mesmoDia = new Date(inicio.getTime() + (ate.getTime() - de.getTime()));
    return [inicio, mesmoDia < fimDoMes ? mesmoDia : fimDoMes];
  }
  const fim = new Date(de.getTime() - 1);
  return [new Date(fim.getTime() - (ate.getTime() - de.getTime())), fim];
}

function exportarCSV(linhas: RegistroAcao[]) {
  const cab = ["Concluído em", "Tela", "Estoque", "Alerta", "Urgência", "O que foi feito", "Quem", "Tempo de resposta (h)"];
  const corpo = linhas.map((r) => [
    dataHora(r.concluidoEm),
    r.tela === "compras" ? "Assistente de Compras" : "Trade Marketing",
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

  const { usuario } = useSessao();
  const [emitidoEm, setEmitidoEm] = useState(() => new Date());

  const { linhas, anteriores, de, ate } = useMemo(() => {
    const [de, ate] = intervalo(periodo, inicio, fim);
    const [deAntes, ateAntes] = intervaloAnterior(periodo, de, ate);
    const filtrados = historicoCompleto(registros).filter(
      (r) => (tela === "todas" || r.tela === tela) && (estoque === "todos" || estoqueDoRegistro(r) === estoque),
    );
    const entre = (a: Date, b: Date) =>
      filtrados.filter((r) => {
        const d = new Date(r.concluidoEm);
        return d >= a && d <= b;
      });
    return { linhas: entre(de, ate), anteriores: entre(deAntes, ateAntes), de, ate };
  }, [registros, periodo, inicio, fim, tela, estoque]);

  // Vale para o botão e para o Ctrl+P: hora da emissão certa e nome do arquivo já preenchido no PDF.
  const temLinhas = linhas.length > 0;
  useEffect(() => {
    if (!temLinhas) return;
    let tituloOriginal: string | null = null;
    const dia = (d: Date) => d.toLocaleDateString("pt-BR").replace(/\//g, "-");
    const antes = () => {
      flushSync(() => setEmitidoEm(new Date()));
      tituloOriginal ??= document.title;
      document.title = `Relatório BRK ${dia(de)} a ${dia(ate)}`;
    };
    const depois = () => {
      if (tituloOriginal !== null) document.title = tituloOriginal;
      tituloOriginal = null;
    };
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    return () => {
      depois();
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", depois);
    };
  }, [temLinhas, de, ate]);

  const datasInvertidas = periodo === "personalizado" && inicio > fim;
  const BOTAO = "min-h-10 rounded border border-borda-forte px-3 py-2 text-sm text-texto hover:bg-superficie-2 disabled:cursor-not-allowed disabled:opacity-40";

  const urgentes = linhas.filter((r) => r.urgencia === "URGENTE" || r.urgencia === "CRÍTICO");
  const ate24h = linhas.filter((r) => horasResposta(r) <= 24).length;

  return (
    <>
    {temLinhas && (
      <RelatorioImpresso
        linhas={linhas}
        anteriores={anteriores}
        de={de}
        ate={ate}
        tela={tela === "todas" ? "Todas" : tela === "compras" ? "Assistente de Compras" : "Trade Marketing"}
        estoque={estoque === "todos" ? "Todos" : NOMES_ESTOQUE[estoque]}
        emitidoEm={emitidoEm}
        emitidoPor={usuario?.nome}
        comExemplo={modo === "local"}
      />
    )}
    <div className={`mx-auto max-w-6xl ${temLinhas ? "nao-imprimir" : ""}`}>
      <Cabecalho
        titulo="Relatórios"
        subtitulo="O que foi feito com cada alerta e o tempo de resposta (SLA)."
        direita={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => exportarCSV(linhas)} disabled={linhas.length === 0} className={BOTAO}>
              Exportar para Excel
            </button>
            <button onClick={() => window.print()} disabled={linhas.length === 0} className={BOTAO}>
              Imprimir ou salvar PDF
            </button>
          </div>
        }
      />

        <Filtros<Periodo>
          rotulo="Período"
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

      {periodo === "personalizado" && (
        <div className="nao-imprimir mb-4 flex flex-wrap items-center gap-3 text-sm sm:pl-26">
          <label htmlFor="rel-de" className="text-texto-2">De</label>
          <input id="rel-de" type="date" value={inicio} max={fim} onChange={(e) => setInicio(e.target.value)} className="min-h-10 rounded border border-borda-forte bg-superficie px-2 py-1.5" />
          <label htmlFor="rel-ate" className="text-texto-2">Até</label>
          <input id="rel-ate" type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} className="min-h-10 rounded border border-borda-forte bg-superficie px-2 py-1.5" />
          {datasInvertidas && <p role="alert" className="w-full text-critico">A data inicial é depois da final.</p>}
        </div>
      )}

      <Filtros<Tela>
        rotulo="Tela"
        valor={tela}
        onMudar={setTela}
        opcoes={[
          { valor: "todas", rotulo: "Todas as telas" },
          { valor: "compras", rotulo: "Assistente de Compras" },
          { valor: "trade", rotulo: "Trade Marketing" },
        ]}
      />

      <Filtros<FiltroEstoque>
        rotulo="Estoque"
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
          { rotulo: "Nos urgentes", valor: duracao(mediaHoras(urgentes)) },
          { rotulo: "Resolvidos em até 24 h", valor: linhas.length ? `${Math.round((ate24h / linhas.length) * 100)}%` : "—" },
          { rotulo: "Alertas concluídos", valor: inteiro(linhas.length) },
        ]}
      />

      {linhas.length === 0 ? (
        <Vazio>
          {datasInvertidas
            ? "Ajuste as datas: a inicial precisa ser antes da final."
            : "Nenhum alerta concluído nesse período. Cada \"Concluir\" no Compras ou no Trade Marketing aparece aqui."}
        </Vazio>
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
        <p className="mt-3 text-[13px] text-texto-2">
          Inclui um histórico de exemplo até o sistema estar ligado ao banco de dados.
        </p>
      )}
    </div>
    </>
  );
}
