"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { cobertura, hora, inteiro, moeda, moedaCurta } from "@/lib/formato";
import { agruparPorGrupo, type GrupoTrade } from "@/lib/regras-trade";
import { idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import type { AlertaTrade, Gravidade } from "@/lib/tipos";
import { Logo } from "../Logo";
import { corTom, Tag, type Tom } from "../ui";
import { usePainel } from "../usePainel";

/**
 * Trade Marketing para a TV.
 * A partir de 1024px: tela fixa, sem rolagem, uma linha por produto em 4 colunas.
 * Abaixo disso (celular, tablet em pé): um cartão por produto, empilhados, com rolagem.
 */
/** Altura disponível por página, em "linhas de produto". A faixa do grupo vale ALTURA_GRUPO. */
const CAPACIDADE = 5.6;
const ALTURA_GRUPO = 0.55;
/** Com mais produtos do que cabem, a TV passa para a próxima página sozinha. */
const ROTACAO_MS = 15_000;
// TV não tem mouse: sem coluna de "Concluir".
const COLUNAS = "lg:grid-cols-[minmax(0,3.6fr)_minmax(0,3.2fr)_minmax(0,8fr)]";

const TOM: Record<Gravidade, Tom> = { critico: "critico", alto: "serio", medio: "aviso" };
const NOME: Record<Gravidade, string> = { critico: "Urgente", alto: "Atenção", medio: "Monitorar" };
const TOM_RISCO: Record<AlertaTrade["nivelRisco"], Tom> = { baixo: "ok", medio: "aviso", alto: "critico" };
const NOME_RISCO: Record<AlertaTrade["nivelRisco"], string> = { baixo: "Risco baixo", medio: "Risco médio", alto: "Risco alto" };

function Relogio() {
  const [agora, setAgora] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- relógio só no navegador
    setAgora(new Date());
    const t = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!agora) return null;
  return (
    <span className="numero-grande tv-titulo">
      {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

/**
 * Vendas das últimas 8 semanas em barras.
 * Linha tracejada (atrás das barras) = ritmo de antes (média das 4 primeiras semanas).
 * Semanas bem abaixo desse ritmo ficam em vermelho.
 */
function GraficoQueda({ semanas }: { semanas: number[] }) {
  const n = semanas.length;
  const base = Math.max(1, Math.min(4, n));
  const antes = semanas.slice(0, base).reduce((s, v) => s + v, 0) / base;
  const max = Math.max(1, antes, ...semanas);
  const L = 100;
  const A = 40;
  const passo = L / n;
  const larg = passo * 0.62;
  const yAntes = A - (antes / max) * A;
  return (
    <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" className="block h-full w-full" aria-hidden>
      <line x1={0} x2={L} y1={yAntes} y2={yAntes} stroke="var(--texto-2)" strokeOpacity={0.55} strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      {semanas.map((v, i) => {
        const h = Math.max(0.8, (v / max) * A);
        const caiu = v < antes * 0.8;
        return (
          <rect
            key={i}
            x={i * passo + (passo - larg) / 2}
            y={A - h}
            width={larg}
            height={h}
            fill={caiu ? "var(--critico)" : "var(--texto-2)"}
            opacity={caiu ? 1 : 0.45}
          />
        );
      })}
    </svg>
  );
}

function Queda({ alerta }: { alerta: AlertaTrade }) {
  const p = alerta.produto;
  const pct = Math.round(p.variacaoVendas * 100);
  const ultima = p.vendasSemanais[p.vendasSemanais.length - 1] ?? 0;
  return (
    <div className="flex min-w-0 items-center gap-4 lg:gap-[1.4vw]">
      <div className="w-[5.2em] shrink-0 text-right lg:w-auto">
        <p className="numero-grande tv-queda text-critico">{pct <= -100 ? "Zero" : `${pct}%`}</p>
        <p className="tv-pequeno text-texto-2">
          {pct <= -100 ? "vendas" : p.periodoVariacao === "mes" ? "no mês" : "na semana"}
        </p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="tv-grafico">
          <GraficoQueda semanas={p.vendasSemanais} />
        </div>
        <p className="tv-pequeno truncate text-texto-2">
          Última semana: {ultima === 0 ? "0 vendas" : `${ultima} vendidas`}
        </p>
      </div>
    </div>
  );
}

function Linha({ alerta }: { alerta: AlertaTrade }) {
  const tom = TOM[alerta.gravidade];

  const p = alerta.produto;
  return (
    <li
      className={`tv-linha relative grid min-h-0 grid-cols-1 gap-4 border-t border-borda py-5 pl-4 lg:items-center lg:gap-[2.2vw] lg:py-0 lg:pl-[1.4vw] ${COLUNAS}`}
    >
      <span aria-hidden className="absolute top-5 bottom-5 left-0 w-[4px] lg:top-[14%] lg:bottom-[14%] lg:w-[5px]" style={{ background: corTom(tom) }} />

      <div className="flex min-w-0 flex-col gap-[0.4em] lg:gap-[3cqh]">
        <p className="tv-nome truncate leading-tight font-medium" title={p.nome}>{p.nome}</p>
        <div className="tv-apoio flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Tag tom={tom}>
            <span className="tv-apoio">{NOME[alerta.gravidade]}</span>
          </Tag>
          <span className="text-texto-2">{moedaCurta(alerta.valorParado)} parados</span>
        </div>
        <p className="tv-pequeno truncate text-texto-2">
          {inteiro(p.quantidade)} un · {alerta.coberturaDias === null ? "sem venda" : `${inteiro(alerta.coberturaDias)} dias`} · custo{" "}
          {moedaCurta(alerta.custoFinanceiro ?? alerta.custoFinanceiroMes)}
        </p>
        <p className="tv-pequeno truncate text-critico">{alerta.problema}</p>
      </div>

      <Queda alerta={alerta} />

      <div className="flex min-w-0 flex-col gap-[0.4em] lg:gap-[3cqh]">
        <p className="tv-pequeno text-dourado lg:hidden">O que fazer</p>
        <p className="tv-acao leading-snug font-medium lg:line-clamp-2">{alerta.acao}</p>
        <p className="tv-risco leading-snug text-texto-2 lg:line-clamp-2">
          <span className="mr-[0.6em] inline-flex align-baseline">
            <Tag tom={TOM_RISCO[alerta.nivelRisco]}>
              <span className="tv-risco">{NOME_RISCO[alerta.nivelRisco]}</span>
            </Tag>
          </span>
          {alerta.risco}
        </p>
      </div>
    </li>
  );
}

type Entrada = { tipo: "grupo"; g: GrupoTrade; continua: boolean } | { tipo: "produto"; a: AlertaTrade };

/** Monta as páginas da TV: cada grupo aparece com a sua faixa e, logo abaixo, os seus produtos. */
function paginar(grupos: GrupoTrade[]): Entrada[][] {
  const paginas: Entrada[][] = [];
  let atual: Entrada[] = [];
  let usado = 0;
  for (const g of grupos) {
    let precisaFaixa = true;
    let jaComecou = false;
    for (const a of g.alertas) {
      const precisa = 1 + (precisaFaixa ? ALTURA_GRUPO : 0);
      if (usado + precisa > CAPACIDADE && atual.length) {
        paginas.push(atual);
        atual = [];
        usado = 0;
        precisaFaixa = true;
      }
      if (precisaFaixa) {
        atual.push({ tipo: "grupo", g, continua: jaComecou });
        usado += ALTURA_GRUPO;
        precisaFaixa = false;
      }
      atual.push({ tipo: "produto", a });
      usado += 1;
      jaComecou = true;
    }
  }
  if (atual.length) paginas.push(atual);
  return paginas;
}

/** Faixa do grupo de produto: resumo da categoria, sem precisar clicar. */
function FaixaGrupo({ g, continua }: { g: GrupoTrade; continua: boolean }) {
  const tom = TOM[g.gravidade];
  const custo = g.custoFinanceiro ?? g.custoFinanceiroMes;
  return (
    <li className="tv-grupo relative mt-4 flex min-h-0 flex-wrap items-center gap-x-[2.2vw] gap-y-1 border-t-2 border-borda-forte bg-superficie py-3 pl-4 lg:mt-0 lg:flex-nowrap lg:py-0 lg:pl-[1.4vw]">
      <div className="flex min-w-0 flex-1 items-baseline gap-x-3 lg:gap-x-[1.2vw]">
        <p className="tv-g-nome truncate font-semibold">
          {g.grupo}
          {continua && <span className="font-normal text-texto-2"> (continuação)</span>}
        </p>
        <Tag tom={tom}>
          <span className="tv-g-apoio">{NOME[g.gravidade]}</span>
        </Tag>
        <span className="tv-g-apoio whitespace-nowrap text-texto-2">
          {g.alertas.length} {g.alertas.length === 1 ? "produto" : "produtos"}
        </span>
      </div>
      <Numero rotulo="Valor parado" valor={moedaCurta(g.valorParado)} />
      <Numero rotulo="Cobertura" valor={cobertura(g.coberturaDias)} />
      <Numero rotulo={g.coberturaDias === null ? "Custo financeiro / 30 dias" : "Custo financeiro"} valor={moeda(custo)} destaque />
    </li>
  );
}

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <p className="tv-g-apoio num shrink-0 whitespace-nowrap pr-[1.4vw]">
      <span className="text-texto-2">{rotulo} </span>
      <span className={`font-semibold ${destaque ? "text-serio" : "text-texto"}`}>{valor}</span>
    </p>
  );
}

export function TelaTradeTV() {
  const { dados, erro } = usePainel<PainelTrade>("/api/trade");
  const registros = useRegistros();
  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const todasPaginas = useMemo(() => paginar(agruparPorGrupo(ativos)), [ativos]);
  const paginas = Math.max(1, todasPaginas.length);
  const [pagina, setPagina] = useState(0);
  useEffect(() => {
    if (paginas <= 1) return;
    const t = setInterval(() => setPagina((p) => (p + 1) % paginas), ROTACAO_MS);
    return () => clearInterval(t);
  }, [paginas]);
  const atual = pagina % paginas;
  const naTela = todasPaginas[atual] ?? [];
  // Altura de cada linha (faixa de grupo é mais baixa); a sobra fica no fim, sem esticar as linhas.
  const usado = naTela.reduce((s, e) => s + (e.tipo === "grupo" ? ALTURA_GRUPO : 1), 0);
  const linhasGrade = [
    ...naTela.map((e) => `minmax(0, ${e.tipo === "grupo" ? ALTURA_GRUPO : 1}fr)`),
    `minmax(0, ${Math.max(0, CAPACIDADE - usado)}fr)`,
  ].join(" ");

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  return (
    <main className="flex min-h-screen flex-col px-4 py-5 sm:px-6 lg:grid lg:h-screen lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] lg:overflow-hidden lg:px-[1.8vw] lg:py-[2vh]">
      <header className="flex items-center justify-between gap-4 pb-5 lg:gap-[3vw] lg:pb-[1.6vh]">
        <div className="flex min-w-0 items-center gap-4 lg:gap-[2.5vw]">
          <span className="tv-logo flex">
            <Logo altura="100%" />
          </span>
          <h1 className="tv-titulo border-l border-borda pl-4 whitespace-nowrap lg:pl-[2.5vw]">Trade Marketing</h1>
        </div>
        <div className="shrink-0 text-right">
          <Relogio />
          <p className="tv-pequeno hidden text-texto-2 sm:block">{dados ? `Atualizado às ${hora(dados.atualizadoEm)}` : " "}</p>
        </div>
      </header>

      <div className={`tv-pequeno hidden gap-[2.2vw] pb-[0.8vh] pl-[1.4vw] text-texto-2 lg:grid ${COLUNAS}`}>
        <span>Grupo e produto parado ou vendendo menos</span>
        <span>Vendas nas últimas 8 semanas. Tracejado: ritmo de antes</span>
        <span className="text-dourado">O que fazer e o risco</span>
      </div>
      <p className="tv-pequeno pb-3 text-texto-2 lg:hidden">
        Barras: vendas nas últimas 8 semanas. Tracejado: ritmo de antes.
      </p>

      {erro ? (
        <p className="tv-apoio text-critico">Não foi possível carregar os dados.</p>
      ) : dados && naTela.length === 0 ? (
        <p className="tv-nome flex items-center justify-center py-16 text-texto-2">Nenhum produto parado agora.</p>
      ) : (
        <ul
          className="flex min-h-0 flex-col lg:grid"
          style={{ gridTemplateRows: linhasGrade }}
        >
          {naTela.map((e) =>
            e.tipo === "grupo" ? (
              <FaixaGrupo key={`g-${e.g.grupo}`} g={e.g} continua={e.continua} />
            ) : (
              <Linha key={e.a.id} alerta={e.a} />
            ),
          )}
          <li aria-hidden className="hidden border-t border-borda lg:block" />
        </ul>
      )}

      <footer className="tv-pequeno flex flex-wrap justify-between gap-2 pt-3 text-texto-2 lg:pt-[1vh]">
        <span className="font-semibold text-aviso">{dados?.fonte === "exemplo" ? "Dados de exemplo (fictícios)" : ""}</span>
        <span className="num">{paginas > 1 ? `Página ${atual + 1} de ${paginas}, ${ativos.length} produtos em alerta` : ""}</span>
      </footer>
    </main>
  );
}
