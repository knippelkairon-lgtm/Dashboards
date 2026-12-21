"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { hora, moedaCurta } from "@/lib/formato";
import { concluirAlerta, idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import { ROTULO_GRAVIDADE } from "@/lib/regras-trade";
import type { AlertaTrade, Gravidade } from "@/lib/tipos";
import { Logo } from "../Logo";
import { BotaoConcluir, corTom, Tag, type Tom } from "../ui";
import { usePainel } from "../usePainel";

/**
 * Dash Trade para a TV.
 * A partir de 1024px: tela fixa, sem rolagem, uma linha por produto em 4 colunas.
 * Abaixo disso (celular, tablet em pé): um cartão por produto, empilhados, com rolagem.
 */
const MAXIMO_NA_TELA = 6;
const COLUNAS = "lg:grid-cols-[minmax(0,4fr)_minmax(0,4fr)_minmax(0,6fr)_minmax(0,1.3fr)]";

const TOM: Record<Gravidade, Tom> = { critico: "critico", alto: "serio", medio: "aviso" };
const NOME: Record<Gravidade, string> = { critico: "Crítico", alto: "Alto", medio: "Médio" };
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
  const concluir = (texto: string) =>
    concluirAlerta({
      alertaId: alerta.id,
      tela: "trade",
      titulo: alerta.produto.nome,
      urgencia: ROTULO_GRAVIDADE[alerta.gravidade],
      oQueFoiFeito: texto,
      usuario: "Vendas/MKT",
    });

  return (
    <li
      className={`relative grid min-h-0 grid-cols-1 gap-4 border-t border-borda py-5 pl-4 lg:items-center lg:gap-[3vw] lg:py-0 lg:pl-[1.6vw] ${COLUNAS}`}
    >
      <span aria-hidden className="absolute top-5 bottom-5 left-0 w-[4px] lg:top-[18%] lg:bottom-[18%] lg:w-[5px]" style={{ background: corTom(tom) }} />

      <div className="min-w-0">
        <p className="tv-nome line-clamp-2 leading-tight font-medium">{alerta.produto.nome}</p>
        <div className="tv-apoio mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Tag tom={tom}>
            <span className="tv-apoio">{NOME[alerta.gravidade]}</span>
          </Tag>
          <span className="text-texto-2">{moedaCurta(alerta.valorParado)} parados</span>
        </div>
        {alerta.produto.diasSemVenda >= 7 && (
          <p className="tv-pequeno truncate text-critico">Sem venda há {alerta.produto.diasSemVenda} dias</p>
        )}
      </div>

      <Queda alerta={alerta} />

      <div className="min-w-0">
        <p className="tv-pequeno text-dourado lg:hidden">O que fazer</p>
        <p className="tv-acao line-clamp-3 leading-snug lg:line-clamp-2">{alerta.acao}</p>
        <p className="tv-pequeno mt-1">
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>
            <span className="tv-pequeno">{NOME_RISCO[alerta.nivelRisco]}</span>
          </Tag>
        </p>
      </div>

      <div className="flex lg:justify-end lg:pr-[0.2vw]">
        <span className="tv-apoio">
          <BotaoConcluir
            titulo={alerta.produto.nome}
            onConfirmar={concluir}
            exemploTexto="Ex.: promoção leve 3 pague 2 lançada na loja hoje"
            estilo={{ fontSize: "inherit" }}
          />
        </span>
      </div>
    </li>
  );
}

export function TelaTradeTV() {
  const { dados, erro } = usePainel<PainelTrade>("/api/trade");
  const registros = useRegistros();
  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const naTela = ativos.slice(0, MAXIMO_NA_TELA);
  const fora = ativos.length - naTela.length;

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  return (
    <main className="flex min-h-screen flex-col px-4 py-5 sm:px-6 lg:grid lg:h-screen lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] lg:overflow-hidden lg:px-[3vw] lg:py-[3.5vh]">
      <header className="flex items-center justify-between gap-4 pb-5 lg:gap-[3vw] lg:pb-[3vh]">
        <div className="flex min-w-0 items-center gap-4 lg:gap-[2.5vw]">
          <span className="tv-logo flex">
            <Logo altura="100%" />
          </span>
          <h1 className="tv-titulo border-l border-borda pl-4 whitespace-nowrap lg:pl-[2.5vw]">Dash Trade</h1>
        </div>
        <div className="shrink-0 text-right">
          <Relogio />
          <p className="tv-pequeno hidden text-texto-2 sm:block">{dados ? `Atualizado às ${hora(dados.atualizadoEm)}` : " "}</p>
        </div>
      </header>

      <div className={`tv-pequeno hidden gap-[3vw] pb-[1.2vh] pl-[1.6vw] text-texto-2 lg:grid ${COLUNAS}`}>
        <span>Produto parado ou vendendo menos</span>
        <span>Vendas nas últimas 8 semanas. Tracejado: ritmo de antes</span>
        <span className="text-dourado">O que fazer</span>
        <span />
      </div>
      <p className="tv-pequeno pb-3 text-texto-2 lg:hidden">
        Barras: vendas nas últimas 8 semanas. Tracejado: ritmo de antes.
      </p>

      {erro ? (
        <p className="tv-apoio text-critico">Não foi possível carregar os dados.</p>
      ) : dados && naTela.length === 0 ? (
        <p className="tv-nome flex items-center justify-center py-16 text-texto-2">Nenhum produto parado agora.</p>
      ) : (
        <ul className="flex min-h-0 flex-col border-b border-borda lg:grid lg:grid-rows-6">
          {naTela.map((a) => (
            <Linha key={a.id} alerta={a} />
          ))}
        </ul>
      )}

      <footer className="tv-pequeno flex flex-wrap justify-between gap-2 pt-3 text-texto-2 lg:pt-[1.5vh]">
        <span className="text-aviso">{dados?.fonte === "exemplo" ? "Dados de exemplo" : ""}</span>
        <span>{fora > 0 ? `Mais ${fora} ${fora === 1 ? "produto" : "produtos"} na tela Dash Trade` : ""}</span>
      </footer>
    </main>
  );
}
