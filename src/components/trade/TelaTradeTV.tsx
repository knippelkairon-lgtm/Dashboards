"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { hora, inteiro, moedaCurta, porcentagem } from "@/lib/formato";
import { ROTULO_GRAVIDADE } from "@/lib/regras-trade";
import { concluirAlerta, idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import { NOMES_ESTOQUE, type AlertaTrade, type Gravidade } from "@/lib/tipos";
import { Logo } from "../Logo";
import { MiniGrafico } from "../MiniGrafico";
import { BotaoConcluir, Tag, corTom, type Tom } from "../ui";
import { usePainel } from "../usePainel";

/**
 * Dash Trade para a TV: uma tela fixa, sem rolagem.
 * Mostra os 6 produtos mais graves numa grade 2×3 que ocupa a altura toda da tela.
 * Tamanhos em vh para caber igual em qualquer TV.
 */
const MAXIMO_NA_TELA = 6;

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
    <span className="numero-grande text-[5vh] text-texto">
      {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

function Cartao({ alerta, onConcluir }: { alerta: AlertaTrade; onConcluir: (t: string) => void }) {
  const p = alerta.produto;
  const tom = TOM[alerta.gravidade];
  return (
    <li className="relative flex min-h-0 flex-col gap-[1.1vh] overflow-hidden border-t border-borda py-[2vh] pr-[1vw] pl-[1.2vw]">
      <span aria-hidden className="absolute top-[2vh] bottom-[2vh] left-0 w-[4px]" style={{ background: corTom(tom) }} />

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <span className="text-[1.7vh]">
            <Tag tom={tom}>
              <span className="text-[1.7vh]">{NOME[alerta.gravidade]}</span>
            </Tag>
          </span>
          <h2 className="mt-[0.4vh] truncate text-[2.9vh] leading-tight font-medium">{p.nome}</h2>
          <p className="text-[1.6vh] text-texto-2">
            {NOMES_ESTOQUE[p.estoque]}, {p.quantidade} un, {moedaCurta(alerta.valorParado)} parados
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-[0.6vh]">
          <MiniGrafico valores={p.vendasSemanais} largura={150} altura={38} />
          <p className="text-[1.7vh] font-medium" style={{ color: corTom("critico") }}>
            {alerta.problema}
          </p>
        </div>
      </div>

      <div className="min-h-0">
        <p className="text-[1.6vh] text-dourado">Ação recomendada</p>
        <p className="line-clamp-2 text-[2.3vh] leading-snug">{alerta.acao}</p>
      </div>

      <div className="mt-auto flex items-end justify-between gap-4">
        <div className="min-w-0 text-[1.55vh] text-texto-2">
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>
            <span className="text-[1.6vh]">{NOME_RISCO[alerta.nivelRisco]}</span>
          </Tag>
          <p className="line-clamp-2">
            {alerta.risco} Margem atual de {porcentagem(alerta.margemAtual)}.
          </p>
        </div>
        <BotaoConcluir onConfirmar={onConcluir} exemploTexto="Ex.: promoção lançada" />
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

  const valorTotal = ativos.reduce((s, a) => s + a.valorParado, 0);
  const criticos = ativos.filter((a) => a.gravidade === "critico").length;

  const indicadores = [
    { rotulo: "em estoque parado", valor: moedaCurta(valorTotal) },
    { rotulo: "produtos parados", valor: inteiro(ativos.length) },
    { rotulo: "críticos", valor: inteiro(criticos), tom: criticos > 0 ? ("critico" as Tom) : undefined },
  ];

  return (
    <main className="flex h-screen flex-col overflow-hidden px-[2.5vw] py-[3vh]">
      <header className="flex shrink-0 items-center justify-between gap-[3vw] pb-[2.5vh]">
        <div className="flex items-center gap-[2vw]">
          <Logo altura={56} />
          <div>
            <h1 className="text-[5.2vh]">Dash Trade</h1>
            <p className="text-[1.7vh] text-texto-2">
              Produtos parados ou vendendo menos, com a ação recomendada para cada um
              {dados?.fonte === "exemplo" && <span className="text-aviso">. Dados de exemplo</span>}
            </p>
          </div>
        </div>

        <dl className="flex items-end gap-[2.8vw]">
          {indicadores.map((k) => (
            <div key={k.rotulo} className="text-right">
              <dd className="numero-grande text-[5vh]" style={k.tom ? { color: corTom(k.tom) } : undefined}>
                {k.valor}
              </dd>
              <dt className="text-[1.6vh] text-texto-2">{k.rotulo}</dt>
            </div>
          ))}
          <div className="border-l border-borda pl-[2.8vw] text-right">
            <Relogio />
            <p className="text-[1.6vh] text-texto-2">{dados ? `atualizado às ${hora(dados.atualizadoEm)}` : " "}</p>
          </div>
        </dl>
      </header>

      {erro && <p className="text-[2vh] text-critico">Não foi possível carregar os dados ({erro}).</p>}
      {!erro && dados && naTela.length === 0 && (
        <p className="flex flex-1 items-center justify-center text-[3vh] text-texto-2">Nenhum produto parado agora.</p>
      )}

      <ul className="grid min-h-0 flex-1 grid-cols-2 grid-rows-3 gap-x-[2.5vw]">
        {naTela.map((a) => (
          <Cartao
            key={a.id}
            alerta={a}
            onConcluir={(texto) =>
              concluirAlerta({
                alertaId: a.id,
                tela: "trade",
                titulo: a.produto.nome,
                urgencia: ROTULO_GRAVIDADE[a.gravidade],
                oQueFoiFeito: texto,
                usuario: "Vendas/MKT",
              })
            }
          />
        ))}
      </ul>

      {fora > 0 && (
        <p className="shrink-0 pt-[1vh] text-right text-[1.6vh] text-texto-2">
          Mais {fora} {fora === 1 ? "produto" : "produtos"} na lista completa do Dash Trade
        </p>
      )}
    </main>
  );
}
