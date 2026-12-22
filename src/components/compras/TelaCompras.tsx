"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelCompras } from "@/lib/dados";
import { duracao, inteiro } from "@/lib/formato";
import { concluirAlerta, idsOcultos, historicoCompleto, marcarVistos, useRegistros } from "@/lib/registro";
import { ROTULO_URGENCIA } from "@/lib/regras";
import { doMesAtual, estoqueDoRegistro, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type AlertaCompra, type TipoEstoque } from "@/lib/tipos";
import { Cabecalho, Indicadores, Tag, Vazio } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { LinhaCompra } from "./LinhaCompra";
import { ConcluidosRecentes } from "../ConcluidosRecentes";

const CHAVE_ESTOQUE = "brk:compras:estoque";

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
  return (
    <nav aria-label="Estoque" className="nao-imprimir mb-10">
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
              className={`relative flex flex-col items-start gap-1 px-4 py-3.5 text-left transition-colors sm:px-5 ${
                i % 2 === 1 ? "border-l border-borda" : ""
              } ${i >= 2 ? "border-t border-borda sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""} ${
                ativo ? "bg-superficie-2" : "hover:bg-superficie"
              }`}
            >
              <span aria-hidden className={`absolute inset-x-0 top-0 h-[2px] ${ativo ? "bg-dourado" : "bg-transparent"}`} />
              <span className="text-[12px] text-texto-2">Estoque de</span>
              <span className={`text-base font-medium sm:text-lg ${ativo ? "text-texto" : "text-texto-2"}`}>{NOMES_ESTOQUE[e]}</span>
              <span className="num flex min-h-5 items-center gap-3 text-[13px] text-texto-2">
                {urgentes > 0 ? <Tag tom="critico">{urgentes} urgente{urgentes > 1 ? "s" : ""}</Tag> : null}
                <span>
                  {doEstoque.length} {doEstoque.length === 1 ? "alerta" : "alertas"}
                </span>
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
  const [estoque, setEstoque] = useState<TipoEstoque>(ESTOQUES_COMPRAS[0]);

  // Lembra o último estoque escolhido neste navegador.
  useEffect(() => {
    const salvo = localStorage.getItem(CHAVE_ESTOQUE) as TipoEstoque | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restaura a escolha salva
    if (salvo && ESTOQUES_COMPRAS.includes(salvo)) setEstoque(salvo);
  }, []);
  const escolherEstoque = (e: TipoEstoque) => {
    setEstoque(e);
    localStorage.setItem(CHAVE_ESTOQUE, e);
  };

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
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
    <div className="mx-auto max-w-6xl">
      <Cabecalho
        titulo="Assistente de Compras"
        subtitulo="O que precisa ser comprado antes de acabar, do mais urgente para o menos urgente."
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={atualizar}
      />

      <SeletorEstoque valor={estoque} onMudar={escolherEstoque} alertas={ativos} />

      <Indicadores
        itens={[
          { rotulo: "Comprar hoje", valor: inteiro(kpis.urgentes), tom: kpis.urgentes > 0 ? "critico" : undefined },
          { rotulo: "Itens em alerta", valor: inteiro(kpis.total) },
          { rotulo: "Tempo médio de resposta", valor: duracao(kpis.tempoMedio), detalhe: "No mês" },
          { rotulo: "Concluídos no mês", valor: inteiro(kpis.concluidosMes) },
        ]}
      />

      <h2 className="mb-3 text-sm text-texto-2">
        Estoque de {NOMES_ESTOQUE[estoque]}, do mais urgente para o menos urgente
      </h2>

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && visiveis.length === 0 && <Vazio>Nada para comprar agora no estoque de {NOMES_ESTOQUE[estoque]}.</Vazio>}

      <ul className="border-t border-borda">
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
