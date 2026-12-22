"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelCompras } from "@/lib/dados";
import { duracao, inteiro } from "@/lib/formato";
import { concluirAlerta, idsOcultos, historicoCompleto, marcarVistos, useRegistros } from "@/lib/registro";
import { ROTULO_URGENCIA } from "@/lib/regras";
import { doMesAtual, estoqueDoRegistro, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type AlertaCompra, type TipoEstoque } from "@/lib/tipos";
import { Cabecalho, Tag, Vazio } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { COLUNAS_COMPRA, LinhaCompra } from "./LinhaCompra";
import { ConcluidosRecentes } from "../ConcluidosRecentes";

/** Estoque com mais itens urgentes (desempate: mais alertas). É onde a tela abre. */
function maisUrgente(alertas: AlertaCompra[]): TipoEstoque {
  const peso = (e: TipoEstoque) => {
    const doEstoque = alertas.filter((a) => a.item.estoque === e);
    return doEstoque.filter((a) => a.urgencia === "urgente").length * 1000 + doEstoque.length;
  };
  return [...ESTOQUES_COMPRAS].sort((a, b) => peso(b) - peso(a))[0];
}

/** Seletor de ambiente: um estoque por vez, cada um com seus próprios alertas e urgências. */
function SeletorEstoque({
  valor,
  onMudar,
  alertas,
}: {
  valor: TipoEstoque;
  onMudar: (e: TipoEstoque) => void;
  alertas: AlertaCompra[];
}) {
  const urgentesTotal = alertas.filter((a) => a.urgencia === "urgente").length;
  return (
    <nav aria-label="Estoque" className="nao-imprimir mb-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-[13px] text-texto-2">Estoque</span>
        {urgentesTotal > 0 && (
          <span className="num text-[13px] text-critico">
            {urgentesTotal} para comprar hoje, somando os 4 estoques
          </span>
        )}
      </div>
      <div role="tablist" className="grid grid-cols-2 border border-borda sm:grid-cols-4">
        {ESTOQUES_COMPRAS.map((e, i) => {
          const ativo = e === valor;
          const doEstoque = alertas.filter((a) => a.item.estoque === e);
          const urgentes = doEstoque.filter((a) => a.urgencia === "urgente").length;
          return (
            <button
              key={e}
              role="tab"
              aria-selected={ativo}
              onClick={() => onMudar(e)}
              className={`relative flex min-h-16 flex-col items-start justify-center gap-0.5 px-4 py-2.5 text-left transition-colors sm:px-5 ${
                i % 2 === 1 ? "border-l border-borda" : ""
              } ${i >= 2 ? "border-t border-borda sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""} ${
                ativo ? "bg-superficie-2" : "hover:bg-superficie"
              }`}
            >
              <span aria-hidden className={`absolute inset-x-0 top-0 h-[2px] ${ativo ? "bg-dourado" : "bg-transparent"}`} />
              <span className={`text-base font-medium ${ativo ? "text-texto" : "text-texto-2"}`}>{NOMES_ESTOQUE[e]}</span>
              <span className="num flex min-h-5 flex-wrap items-center gap-x-3 text-[13px] text-texto-2">
                {urgentes > 0 ? <Tag tom="critico">{urgentes} urgente{urgentes > 1 ? "s" : ""}</Tag> : null}
                <span>{doEstoque.length === 0 ? "Sem alertas" : `${doEstoque.length} ${doEstoque.length === 1 ? "alerta" : "alertas"}`}</span>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function TelaCompras() {
  const { dados, erro, carregando, atualizar } = usePainel<PainelCompras>("/api/compras");
  const registros = useRegistros();
  const { usuario } = useSessao();
  // null = ainda não escolhido: a tela abre no estoque mais urgente.
  const [escolhido, setEscolhido] = useState<TipoEstoque | null>(null);

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const estoque = escolhido ?? maisUrgente(ativos);

  // Fixa a escolha assim que os dados chegam (a tela não pula de estoque ao concluir um item).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- escolha inicial depende dos dados
    if (dados && !escolhido) setEscolhido(maisUrgente(ativos));
  }, [dados, escolhido, ativos]);
  const visiveis = useMemo(() => ativos.filter((a) => a.item.estoque === estoque), [ativos, estoque]);

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  const kpis = useMemo(() => {
    const historico = historicoCompleto(registros).filter((r) => r.tela === "compras" && estoqueDoRegistro(r) === estoque);
    const doMes = doMesAtual(historico);
    return {
      urgentes: visiveis.filter((a) => a.urgencia === "urgente").length,
      total: visiveis.length,
      tempoMedio: mediaHoras(doMes),
      concluidosMes: doMes.length,
    };
  }, [visiveis, registros, estoque]);

  return (
    <div className="mx-auto max-w-6xl 2xl:max-w-[1440px]">
      <Cabecalho
        titulo="Assistente de Compras"
        subtitulo="O que precisa ser comprado antes de acabar, do mais urgente para o menos urgente."
        compacto
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={atualizar}
      />

      {dados ? <SeletorEstoque valor={estoque} onMudar={setEscolhido} alertas={ativos} /> : <div className="h-[100px]" aria-hidden />}

      {dados && (
      <>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-[13px] text-texto-2">
        <p>
          <span className="text-texto">{NOMES_ESTOQUE[estoque]}</span>: {kpis.total} {kpis.total === 1 ? "item" : "itens"} em alerta
          {kpis.urgentes > 0 && <span className="text-critico">, {kpis.urgentes} para comprar hoje</span>}
        </p>
        <p className="num">
          No mês: resposta média {duracao(kpis.tempoMedio)}, {inteiro(kpis.concluidosMes)} {kpis.concluidosMes === 1 ? "concluído" : "concluídos"}
        </p>
      </div>

      <div className={`hidden gap-x-4 border-b border-borda py-2 pl-5 text-[13px] text-texto-2 lg:grid ${COLUNAS_COMPRA}`}>
        <span>Item e fornecedor</span>
        <span>Acaba em</span>
        <span>Entrega</span>
        <span>Em estoque</span>
        <span>Prazo</span>
        <span className="text-right">Pedir</span>
        <span />
      </div>
      </>
      )}

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && visiveis.length === 0 && <Vazio>Nada para comprar agora no estoque de {NOMES_ESTOQUE[estoque]}.</Vazio>}

      <ul className="border-t border-borda lg:border-t-0">
        {visiveis.map((a) => (
          <LinhaCompra
            key={a.id}
            alerta={a}
            onConcluir={(texto) =>
              concluirAlerta({
                alertaId: a.id,
                tela: "compras",
                titulo: a.item.nome,
                urgencia: ROTULO_URGENCIA[a.urgencia],
                oQueFoiFeito: texto,
                usuario: usuario?.nome ?? "Rogers",
              })
            }
          />
        ))}
      </ul>

      <ConcluidosRecentes tela="compras" registros={registros} />
    </div>
  );
}
