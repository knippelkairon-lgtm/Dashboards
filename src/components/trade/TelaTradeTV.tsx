"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { hora, moeda, moedaCurta } from "@/lib/formato";
import { agruparPorGrupo, baseVendaFraca, type GrupoTrade } from "@/lib/regras-trade";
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
const CAPACIDADE = 8;
const ALTURA_GRUPO = 0.55;
// TV não tem mouse: sem coluna de "Concluir".
const COLUNAS = "lg:grid-cols-[minmax(0,4.4fr)_minmax(0,1.6fr)_minmax(0,8fr)]";

const TOM: Record<Gravidade, Tom> = { critico: "critico", alto: "serio", medio: "aviso" };
const NOME: Record<Gravidade, string> = { critico: "Urgente", alto: "Atenção", medio: "Monitorar" };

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

function Queda({ alerta }: { alerta: AlertaTrade }) {
  const p = alerta.produto;
  const pct = Math.round(p.variacaoVendas * 100);
  // Base de venda ridícula (ex.: 1 peça): o % engana, mostra "Venda fraca" em vez de "-100%".
  if (baseVendaFraca(p)) {
    return (
      <div className="flex min-w-0 items-baseline gap-3 lg:block">
        <p className="numero-grande tv-queda text-texto-2">Fraca</p>
        <p className="tv-pequeno text-texto-2">venda baixa</p>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 items-baseline gap-3 lg:block">
      <p className="numero-grande tv-queda text-critico">{pct <= -100 ? "Zero" : `${pct}%`}</p>
      <p className="tv-pequeno text-texto-2">
        {pct <= -100 ? "vendas" : p.periodoVariacao === "mes" ? "no mês" : "na semana"}
      </p>
    </div>
  );
}

function Linha({ alerta, grupo }: { alerta: AlertaTrade; grupo: GrupoTrade }) {
  const sozinho = grupo.alertas.length === 1;
  const tom = TOM[alerta.gravidade];

  const p = alerta.produto;
  return (
    <li
      className={`tv-linha relative grid min-h-0 grid-cols-1 gap-4 border-t border-borda py-5 pl-4 lg:items-center lg:gap-[2.2vw] lg:py-0 lg:pl-[1.4vw] ${COLUNAS}`}
    >
      <span aria-hidden className="absolute top-5 bottom-5 left-0 w-[4px] lg:top-[14%] lg:bottom-[14%] lg:w-[5px]" style={{ background: corTom(tom) }} />

      <div className="flex min-w-0 flex-col gap-[0.4em] lg:gap-[3cqh]">
        <p className="tv-nome truncate leading-tight font-medium" title={p.nome}>{p.nome}</p>
        {alerta.gravidade !== grupo.gravidade && (
          <Tag tom={tom}>
            <span className="tv-apoio">{NOME[alerta.gravidade]}</span>
          </Tag>
        )}
        {!sozinho && (
          <p className="tv-apoio num truncate text-texto-2">
            Custo financeiro <span className="font-semibold text-serio">{moedaCurta(alerta.custoFinanceiro ?? alerta.custoFinanceiroMes)}</span>
          </p>
        )}
      </div>

      <Queda alerta={alerta} />

      <div className="flex min-w-0 flex-col gap-[0.4em] lg:gap-[3cqh]">
        <p className="tv-pequeno text-dourado lg:hidden">Sugestão do Agente de IA</p>
        <p className="tv-acao font-medium lg:line-clamp-2" title={alerta.acao}>
          {alerta.acao}
        </p>
      </div>
    </li>
  );
}

type Entrada = { tipo: "grupo"; g: GrupoTrade; continua: boolean } | { tipo: "produto"; a: AlertaTrade; g: GrupoTrade };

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
      atual.push({ tipo: "produto", a, g });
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
  // Na TV só o que pede ação: Urgente e Atenção ("Monitorar" fica na tela do computador).
  const naTV = useMemo(() => ativos.filter((a) => a.gravidade !== "medio"), [ativos]);
  const todasPaginas = useMemo(() => paginar(agruparPorGrupo(naTV)), [naTV]);
  // Tela fixa, sem trocar: só os principais (os mais graves) que cabem.
  const naTela = todasPaginas[0] ?? [];
  const mostrados = naTela.filter((e) => e.tipo === "produto").length;
  const fora = ativos.length - mostrados;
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
        <span>Grupo e produto</span>
        <span>Vendas</span>
        <span className="text-dourado">Sugestão do Agente de IA</span>
      </div>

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
              <Linha key={e.a.id} alerta={e.a} grupo={e.g} />
            ),
          )}
          <li aria-hidden className="hidden border-t border-borda lg:block" />
        </ul>
      )}

      <footer className="tv-pequeno flex flex-wrap justify-between gap-2 pt-3 text-texto-2 lg:pt-[1vh]">
        <span className="font-semibold text-aviso">{dados?.fonte === "exemplo" ? "Dados de exemplo (fictícios)" : ""}</span>
        <span className="num">{fora > 0 ? `Mais ${fora} ${fora === 1 ? "produto" : "produtos"} na tela Trade Marketing` : ""}</span>
      </footer>
    </main>
  );
}
