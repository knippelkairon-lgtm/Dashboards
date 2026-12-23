"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { cobertura, inteiro, moeda, moedaCurta } from "@/lib/formato";
import { concluirAlerta, idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import { REGRAS_PADRAO } from "@/lib/regras";
import { agruparPorGrupo, ROTULO_GRAVIDADE, type GrupoTrade } from "@/lib/regras-trade";
import type { AlertaTrade } from "@/lib/tipos";
import { ConcluidosRecentes } from "../ConcluidosRecentes";
import { Cabecalho, corTom, Tag, Vazio } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { LinhaTrade, NOME_GRAVIDADE, TOM_GRAVIDADE } from "./LinhaTrade";

/** Cobertura curta: "302 dias" ou "6,6 anos". */
function coberturaCurta(dias: number | null): string {
  if (dias !== null && dias >= 365) return `${(dias / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos`;
  return cobertura(dias);
}

const SELIC = `Selic ${(REGRAS_PADRAO.taxaSelicAnual * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% a.a.`;

/** Barra de categorias: um botão por grupo, do mais grave para o menos grave, com setas para passar. */
function SeletorGrupo({
  grupos,
  atual,
  onMudar,
}: {
  grupos: GrupoTrade[];
  atual: number;
  onMudar: (i: number) => void;
}) {
  const seta = "flex min-h-11 w-11 shrink-0 items-center justify-center border border-borda-forte text-xl text-texto hover:bg-superficie-2 disabled:opacity-30";
  return (
    <nav aria-label="Categorias" className="mb-4 flex items-stretch gap-2">
      <button className={seta} onClick={() => onMudar(atual - 1)} disabled={atual === 0} aria-label="Categoria anterior">
        ‹
      </button>
      <div role="tablist" className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
        {grupos.map((g, i) => {
          const ativo = i === atual;
          return (
            <button
              key={g.grupo}
              role="tab"
              aria-selected={ativo}
              onClick={() => onMudar(i)}
              className={`relative flex min-h-11 shrink-0 flex-col items-start justify-center border px-4 py-1.5 text-left transition-colors ${
                ativo ? "border-dourado bg-superficie-2" : "border-borda hover:bg-superficie"
              }`}
            >
              <span className="flex items-center gap-2">
                <span aria-hidden className="h-2 w-2" style={{ background: corTom(TOM_GRAVIDADE[g.gravidade]) }} />
                <span className={`whitespace-nowrap text-[15px] font-medium ${ativo ? "text-texto" : "text-texto-2"}`}>{g.grupo}</span>
              </span>
              <span className="num whitespace-nowrap text-[12px] text-texto-2">
                {g.alertas.length} {g.alertas.length === 1 ? "produto" : "produtos"} · {moedaCurta(g.custoFinanceiro ?? g.custoFinanceiroMes)}
              </span>
            </button>
          );
        })}
      </div>
      <button
        className={seta}
        onClick={() => onMudar(atual + 1)}
        disabled={atual === grupos.length - 1}
        aria-label="Próxima categoria"
      >
        ›
      </button>
    </nav>
  );
}

/** A categoria escolhida ocupando a tela: números do grupo no topo e os produtos lado a lado. */
function PainelGrupo({
  g,
  posicao,
  total,
  acaoGrupo,
  onConcluir,
}: {
  g: GrupoTrade;
  posicao: number;
  total: number;
  acaoGrupo?: string;
  onConcluir: (a: AlertaTrade, texto: string) => void;
}) {
  const tom = TOM_GRAVIDADE[g.gravidade];
  const custo = g.custoFinanceiro ?? g.custoFinanceiroMes;
  return (
    <section aria-label={`Categoria ${g.grupo}`} className="border border-borda bg-superficie/30">
      <span aria-hidden className="block h-[3px]" style={{ background: corTom(tom) }} />
      <header className="grid gap-x-8 gap-y-4 border-b border-borda px-5 py-4 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="text-[13px] text-texto-2">
            Categoria {posicao} de {total}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2 className="text-3xl font-medium">{g.grupo}</h2>
            <Tag tom={tom}>{NOME_GRAVIDADE[g.gravidade]}</Tag>
            <span className="text-sm text-texto-2">
              {g.alertas.length} {g.alertas.length === 1 ? "produto" : "produtos"}, {inteiro(g.quantidade)} un
            </span>
          </div>
          {acaoGrupo && (
            <p className="mt-2 text-base">
              <span className="text-texto-2">Sugestão do Agente de IA para a categoria: </span>
              <span className="font-medium">{acaoGrupo}</span>
            </p>
          )}
        </div>
        <dl className="grid grid-cols-3 gap-x-8 gap-y-1 self-end">
          <Valor rotulo="Valor parado" valor={moedaCurta(g.valorParado)} />
          <Valor rotulo="Cobertura de estoque" valor={coberturaCurta(g.coberturaDias)} />
          <Valor
            rotulo={g.coberturaDias === null ? "Custo financeiro / 30 dias" : "Custo financeiro"}
            valor={moeda(custo)}
            destaque
          />
        </dl>
      </header>
      <ul className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
        {g.alertas.map((a) => (
          <LinhaTrade
            key={a.id}
            alerta={a}
            sozinho={g.alertas.length === 1}
            gravidadeGrupo={g.gravidade}
            onConcluir={(t) => onConcluir(a, t)}
          />
        ))}
      </ul>
    </section>
  );
}

function Valor({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-texto-2">{rotulo}</dt>
      <dd className={`num numero-grande text-2xl ${destaque ? "text-serio" : ""}`}>{valor}</dd>
    </div>
  );
}

export function TelaTrade() {
  const { dados, erro, carregando, atualizar } = usePainel<PainelTrade>("/api/trade");
  const registros = useRegistros();
  const { usuario } = useSessao();
  const [escolhido, setEscolhido] = useState<string | null>(null);

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const grupos = useMemo(() => agruparPorGrupo(ativos), [ativos]);
  // Fica na categoria escolhida (mesmo se a ordem mudar); se ela sumir, volta para a mais grave.
  const atual = Math.max(0, grupos.findIndex((g) => g.grupo === escolhido));
  const grupo = grupos[atual];
  const mudar = (i: number) => {
    const g = grupos[Math.min(Math.max(i, 0), grupos.length - 1)];
    if (g) setEscolhido(g.grupo);
  };

  // Setas do teclado também passam as categorias (fora de campos de texto e janelas abertas).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest("input, textarea, [role=dialog]")) return;
      if (e.key === "ArrowRight") mudar(atual + 1);
      if (e.key === "ArrowLeft") mudar(atual - 1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  const valorTotal = ativos.reduce((s, a) => s + a.valorParado, 0);
  const custoTotal = ativos.reduce((s, a) => s + (a.custoFinanceiro ?? a.custoFinanceiroMes), 0);
  const urgentes = ativos.filter((a) => a.gravidade === "critico").length;

  function concluir(a: AlertaTrade, texto: string) {
    concluirAlerta({
      alertaId: a.id,
      tela: "trade",
      titulo: a.produto.nome,
      urgencia: ROTULO_GRAVIDADE[a.gravidade],
      oQueFoiFeito: texto,
      usuario: usuario?.nome ?? "Vendas/MKT",
    });
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      <Cabecalho
        titulo="Trade Marketing"
        compacto
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={atualizar}
        direita={
          dados ? (
            <span className="num text-sm text-texto-2">
              <span className="text-texto">{moedaCurta(valorTotal)}</span> parados ·{" "}
              <span className="text-serio" title={`Na cobertura, ${SELIC}`}>{moedaCurta(custoTotal)} de custo financeiro</span> ·{" "}
              {ativos.length} produtos em {grupos.length} categorias
              {urgentes > 0 && <span className="text-critico"> · {urgentes} urgentes</span>}
            </span>
          ) : undefined
        }
      />

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && ativos.length === 0 && <Vazio>Nenhum produto em alerta agora.</Vazio>}

      {dados && grupo ? (
        <>
          <SeletorGrupo grupos={grupos} atual={atual} onMudar={mudar} />
          <PainelGrupo
            g={grupo}
            posicao={atual + 1}
            total={grupos.length}
            acaoGrupo={dados.acoesGrupo?.[grupo.grupo]}
            onConcluir={concluir}
          />
        </>
      ) : (
        !erro && !dados && <div className="h-[60vh]" aria-hidden />
      )}

      <ConcluidosRecentes tela="trade" registros={registros} />
    </div>
  );
}
