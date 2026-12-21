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
 * Dash Trade para a TV: tela fixa, sem rolagem e sem interação.
 * Uma linha por produto com só o essencial para ler de longe: o quê, a queda e o que fazer.
 * Tamanhos usam o menor entre altura e largura da tela, então nada se sobrepõe em nenhuma TV.
 */
const MAXIMO_NA_TELA = 6;
const COLUNAS = "grid-cols-[minmax(0,4fr)_minmax(0,4fr)_minmax(0,6fr)_minmax(0,1.3fr)]";

const TOM: Record<Gravidade, Tom> = { critico: "critico", alto: "serio", medio: "aviso" };
const NOME: Record<Gravidade, string> = { critico: "Crítico", alto: "Alto", medio: "Médio" };
const TOM_RISCO: Record<AlertaTrade["nivelRisco"], Tom> = { baixo: "ok", medio: "aviso", alto: "critico" };
const NOME_RISCO: Record<AlertaTrade["nivelRisco"], string> = { baixo: "Risco baixo", medio: "Risco médio", alto: "Risco alto" };

// Escala de texto da TV
const T = {
  titulo: "min(4.6vh, 2.8vw)",
  nome: "min(3.2vh, 1.9vw)",
  acao: "min(2.9vh, 1.75vw)",
  apoio: "min(2.1vh, 1.3vw)",
  pequeno: "min(1.8vh, 1.1vw)",
};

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
    <span className="numero-grande" style={{ fontSize: T.titulo }}>
      {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

/**
 * Gráfico de queda: vendas das últimas 8 semanas em barras.
 * Linha tracejada (atrás das barras) = ritmo de antes (média das 4 primeiras semanas).
 * Barras que ficaram bem abaixo desse ritmo aparecem em vermelho.
 */
function GraficoQueda({ semanas }: { semanas: number[] }) {
  const n = semanas.length;
  const antes = semanas.slice(0, Math.min(4, n)).reduce((s, v) => s + v, 0) / Math.max(1, Math.min(4, n));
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
  const semanas = p.vendasSemanais;
  const ultima = semanas[semanas.length - 1] ?? 0;
  return (
    <div className="flex min-w-0 items-center gap-[1.4vw]">
      <div className="shrink-0 text-right">
        <p className="numero-grande text-critico" style={{ fontSize: "min(5.4vh, 3.2vw)" }}>
          {pct <= -100 ? "Zero" : `${pct}%`}
        </p>
        <p className="text-texto-2" style={{ fontSize: T.pequeno }}>
          {pct <= -100 ? "vendas" : p.periodoVariacao === "mes" ? "no mês" : "na semana"}
        </p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-[0.4vh]">
        <div style={{ height: "min(6vh, 3.6vw)" }}>
          <GraficoQueda semanas={semanas} />
        </div>
        <p className="truncate text-texto-2" style={{ fontSize: T.pequeno }}>
          {ultima === 0 ? "Nenhuma venda na última semana" : `${ultima} vendidas na última semana`}
        </p>
      </div>
    </div>
  );
}

function Linha({ alerta }: { alerta: AlertaTrade }) {
  const concluir = (texto: string) =>
    concluirAlerta({
      alertaId: alerta.id,
      tela: "trade",
      titulo: alerta.produto.nome,
      urgencia: ROTULO_GRAVIDADE[alerta.gravidade],
      oQueFoiFeito: texto,
      usuario: "Vendas/MKT",
    });
  const tom = TOM[alerta.gravidade];
  return (
    <li className={`relative grid min-h-0 ${COLUNAS} items-center gap-[3vw] border-t border-borda pl-[1.6vw]`}>
      <span aria-hidden className="absolute top-[18%] bottom-[18%] left-0 w-[5px]" style={{ background: corTom(tom) }} />

      <div className="min-w-0">
        <p className="truncate font-medium leading-tight" style={{ fontSize: T.nome }}>
          {alerta.produto.nome}
        </p>
        <p className="mt-[0.5vh] flex min-w-0 items-center gap-[0.8vw]" style={{ fontSize: T.apoio }}>
          <Tag tom={tom}>
            <span style={{ fontSize: T.apoio }}>{NOME[alerta.gravidade]}</span>
          </Tag>
          <span className="truncate text-texto-2">{moedaCurta(alerta.valorParado)} parados</span>
        </p>
        {alerta.produto.diasSemVenda >= 7 && (
          <p className="truncate text-critico" style={{ fontSize: T.pequeno }}>
            Sem venda há {alerta.produto.diasSemVenda} dias
          </p>
        )}
      </div>

      <Queda alerta={alerta} />

      <div className="min-w-0">
        <p className="line-clamp-2 leading-snug" style={{ fontSize: T.acao }}>
          {alerta.acao}
        </p>
        <p className="mt-[0.5vh]" style={{ fontSize: T.pequeno }}>
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>
            <span style={{ fontSize: T.pequeno }}>{NOME_RISCO[alerta.nivelRisco]}</span>
          </Tag>
        </p>
      </div>

      <div className="flex justify-end pr-[0.2vw]">
        <BotaoConcluir titulo={alerta.produto.nome} onConfirmar={concluir} exemploTexto="Ex.: promoção leve 3 pague 2 lançada na loja hoje" estilo={{ fontSize: T.apoio }} />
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
    <main className="grid h-screen grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden px-[3vw] py-[3.5vh]">
      <header className="flex items-center justify-between gap-[3vw] pb-[3vh]">
        <div className="flex min-w-0 items-center gap-[2.5vw]">
          <Logo altura="min(6.5vh, 3.8vw)" />
          <h1 className="truncate border-l border-borda pl-[2.5vw]" style={{ fontSize: T.titulo }}>
            Dash Trade
          </h1>
        </div>
        <div className="shrink-0 text-right">
          <Relogio />
          <p className="text-texto-2" style={{ fontSize: T.pequeno }}>
            {dados ? `Atualizado às ${hora(dados.atualizadoEm)}` : " "}
          </p>
        </div>
      </header>

      <div
        className={`grid ${COLUNAS} gap-[3vw] pb-[1.2vh] pl-[1.6vw] text-texto-2`}
        style={{ fontSize: T.pequeno }}
      >
        <span>Produto parado ou vendendo menos</span>
        <span>Vendas nas últimas 8 semanas. Tracejado: ritmo de antes</span>
        <span className="text-dourado">O que fazer</span>
        <span />
      </div>

      {erro ? (
        <p className="text-critico" style={{ fontSize: T.apoio }}>
          Não foi possível carregar os dados.
        </p>
      ) : dados && naTela.length === 0 ? (
        <p className="flex items-center justify-center text-texto-2" style={{ fontSize: T.nome }}>
          Nenhum produto parado agora.
        </p>
      ) : (
        <ul className="grid min-h-0 border-b border-borda" style={{ gridTemplateRows: `repeat(${MAXIMO_NA_TELA}, minmax(0, 1fr))` }}>
          {naTela.map((a) => (
            <Linha key={a.id} alerta={a} />
          ))}
        </ul>
      )}

      <footer className="flex justify-between gap-4 pt-[1.5vh] text-texto-2" style={{ fontSize: T.pequeno }}>
        <span className="text-aviso">{dados?.fonte === "exemplo" ? "Dados de exemplo" : ""}</span>
        <span>{fora > 0 ? `Mais ${fora} ${fora === 1 ? "produto" : "produtos"} na tela Dash Trade` : ""}</span>
      </footer>
    </main>
  );
}
