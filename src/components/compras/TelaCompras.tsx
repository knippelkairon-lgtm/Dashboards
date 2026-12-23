"use client";
import { useEffect, useMemo } from "react";
import type { PainelCompras } from "@/lib/dados";
import { duracao, inteiro } from "@/lib/formato";
import { concluirAlerta, idsOcultos, historicoCompleto, marcarVistos, useRegistros } from "@/lib/registro";
import { ROTULO_URGENCIA } from "@/lib/regras";
import { doMesAtual, estoqueDoRegistro, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type AlertaCompra, type RegistroAcao, type TipoEstoque } from "@/lib/tipos";
import { Cabecalho, Tag, Vazio, corTom } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { COLUNAS_COMPRA, LinhaCompra, TOM_URGENCIA } from "./LinhaCompra";
import { ConcluidosRecentes } from "../ConcluidosRecentes";

/** Um quadro por estoque, com as próprias urgências (do mais urgente para o menos urgente). */
function QuadroEstoque({
  estoque,
  alertas,
  registros,
  onConcluir,
}: {
  estoque: TipoEstoque;
  alertas: AlertaCompra[];
  registros: RegistroAcao[];
  onConcluir: (a: AlertaCompra, texto: string) => void;
}) {
  const urgentes = alertas.filter((a) => a.urgencia === "urgente").length;
  const atencao = alertas.filter((a) => a.urgencia === "atencao").length;
  const doMes = useMemo(
    () => doMesAtual(historicoCompleto(registros).filter((r) => r.tela === "compras" && estoqueDoRegistro(r) === estoque)),
    [registros, estoque],
  );
  const pior = alertas[0]?.urgencia;

  return (
    <section
      aria-label={`Estoque de ${NOMES_ESTOQUE[estoque]}`}
      className="flex min-h-0 flex-col border border-borda bg-superficie/30"
    >
      <span aria-hidden className="h-[2px]" style={{ background: pior ? corTom(TOM_URGENCIA[pior]) : "var(--borda)" }} />
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-borda px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-lg font-medium">{NOMES_ESTOQUE[estoque]}</h2>
          {urgentes > 0 && <Tag tom="critico">{urgentes} urgente{urgentes > 1 ? "s" : ""}</Tag>}
          {atencao > 0 && <Tag tom="serio">{atencao} atenção</Tag>}
          {alertas.length === 0 && <Tag tom="ok">Tudo em dia</Tag>}
        </div>
        <p className="num text-[13px] text-texto-2" title="Tempo médio entre o alerta aparecer e alguém concluir, neste mês">
          No mês: {duracao(mediaHoras(doMes))} de resposta, {inteiro(doMes.length)} {doMes.length === 1 ? "concluído" : "concluídos"}
        </p>
      </header>

      {alertas.length > 0 ? (
        <>
          <div className={`hidden gap-x-3 border-b border-borda py-1.5 pr-3 pl-4 text-[12px] text-texto-2 sm:grid ${COLUNAS_COMPRA}`}>
            <span>Item e fornecedor</span>
            <span>Acaba em</span>
            <span>Prazo</span>
            <span className="text-right">Pedir</span>
            <span className="w-[88px]" />
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {alertas.map((a) => (
              <LinhaCompra key={a.id} alerta={a} onConcluir={(t) => onConcluir(a, t)} />
            ))}
          </ul>
        </>
      ) : (
        <p className="flex flex-1 items-center justify-center px-4 py-8 text-sm text-texto-2">Nada para comprar agora.</p>
      )}
    </section>
  );
}

export function TelaCompras() {
  const { dados, erro, carregando, atualizar } = usePainel<PainelCompras>("/api/compras");
  const registros = useRegistros();
  const { usuario } = useSessao();

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const porEstoque = useMemo(() => {
    const m = new Map<TipoEstoque, AlertaCompra[]>(ESTOQUES_COMPRAS.map((e) => [e, []]));
    for (const a of ativos) m.get(a.item.estoque)?.push(a);
    return m;
  }, [ativos]);

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  const urgentes = ativos.filter((a) => a.urgencia === "urgente").length;

  function concluir(a: AlertaCompra, texto: string) {
    concluirAlerta({
      alertaId: a.id,
      tela: "compras",
      titulo: a.item.nome,
      urgencia: ROTULO_URGENCIA[a.urgencia],
      oQueFoiFeito: texto,
      usuario: usuario?.nome ?? "Rogers",
    });
  }

  return (
    <div className="mx-auto max-w-[1920px]">
      <Cabecalho
        titulo="Assistente de Compras"
        compacto
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={atualizar}
        direita={
          dados ? (
            <span className={`num text-sm ${urgentes ? "text-critico" : "text-texto-2"}`}>
              {urgentes ? `${urgentes} para comprar hoje` : "Nada urgente hoje"} · {ativos.length} em alerta nos 4 estoques
            </span>
          ) : undefined
        }
      />

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}

      {dados ? (
        <div className="grid gap-4 xl:h-[calc(100dvh-210px)] xl:min-h-[560px] xl:grid-cols-2 xl:grid-rows-2">
          {ESTOQUES_COMPRAS.map((e) => (
            <QuadroEstoque key={e} estoque={e} alertas={porEstoque.get(e) ?? []} registros={registros} onConcluir={concluir} />
          ))}
        </div>
      ) : (
        !erro && <div className="h-[60vh]" aria-hidden />
      )}

      <ConcluidosRecentes tela="compras" registros={registros} />
    </div>
  );
}
