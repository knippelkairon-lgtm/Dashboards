"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelCompras } from "@/lib/dados";
import { duracao, inteiro } from "@/lib/formato";
import { concluirAlerta, idsOcultos, historicoCompleto, marcarVistos, useRegistros } from "@/lib/registro";
import { ROTULO_URGENCIA } from "@/lib/regras";
import { doMesAtual, estoqueDoRegistro, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type AlertaCompra, type RegistroAcao, type TipoEstoque } from "@/lib/tipos";
import { Cabecalho, Vazio, corTom } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { ehCritico, LinhaCompra, TOM_URGENCIA } from "./LinhaCompra";
import { ConcluidosRecentes } from "../ConcluidosRecentes";

/** Quantos itens mostrar por estoque: só os mais urgentes, para a tela ficar legível. */
const MAXIMO_POR_ESTOQUE = 5;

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
      <header className="border-b border-borda px-4 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-medium">{NOMES_ESTOQUE[estoque]}</h2>
          <p className="num text-[13px] text-texto-2">
            {alertas.length === 0 ? (
              "Tudo em dia"
            ) : (
              <>
                {urgentes > 0 && <span className="text-critico">{urgentes} urgente{urgentes > 1 ? "s" : ""}</span>}
                {urgentes > 0 && atencao > 0 && ", "}
                {atencao > 0 && <span className="text-serio">{atencao} atenção</span>}
                {urgentes === 0 && atencao === 0 && `${alertas.length} para acompanhar`}
              </>
            )}
          </p>
        </div>
        {doMes.length > 0 && (
          <p className="num mt-0.5 text-[12px] text-texto-2" title="Tempo médio entre o alerta aparecer e alguém concluir, neste mês">
            No mês: {duracao(mediaHoras(doMes))} de resposta, {inteiro(doMes.length)} {doMes.length === 1 ? "concluído" : "concluídos"}
          </p>
        )}
      </header>

      {alertas.length > 0 ? (
        <>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {alertas.slice(0, MAXIMO_POR_ESTOQUE).map((a) => (
              <LinhaCompra key={a.id} alerta={a} onConcluir={(t) => onConcluir(a, t)} />
            ))}
          </ul>
          {alertas.length > MAXIMO_POR_ESTOQUE && (
            <p className="num shrink-0 border-t border-borda px-4 py-2 text-[12px] text-texto-2">
              Mostrando os {MAXIMO_POR_ESTOQUE} mais urgentes de {inteiro(alertas.length)}.
            </p>
          )}
        </>
      ) : (
        <p className="flex flex-1 items-center justify-center px-4 py-8 text-sm text-texto-2">Nada para comprar agora.</p>
      )}
    </section>
  );
}

/** Leva até o item na tela e faz ele piscar de leve. */
function irPara(id: string) {
  const el = document.getElementById(`alerta-${id}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.remove("alarme-destaque");
  void el.offsetWidth; // reinicia a animação
  el.classList.add("alarme-destaque");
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
  const criticos = useMemo(() => ativos.filter(ehCritico).sort((a, b) => a.diasAteComprar - b.diasAteComprar), [ativos]);
  // "Ciente" apaga a borda vermelha até aparecer um item crítico novo.
  const chaveCriticos = criticos.map((a) => a.id).sort().join(",");
  const [ciente, setCiente] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o "ciente" salvo neste navegador
    setCiente(sessionStorage.getItem("compras-ciente"));
  }, []);
  const alarmeLigado = criticos.length > 0 && ciente !== chaveCriticos;

  // A aba do navegador avisa mesmo quando outra aba está aberta.
  useEffect(() => {
    const base = "Assistente de Compras — BRK";
    document.title = criticos.length ? `(${criticos.length}) Comprar agora — ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [criticos.length]);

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
            <span className="num flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-texto-2">
              {criticos.length > 0 ? (
                <button
                  onClick={() => irPara(criticos[0].id)}
                  title={criticos.map((a) => `${a.item.nome} (${NOMES_ESTOQUE[a.item.estoque]})`).join("\n")}
                  className="flex items-center gap-2 font-medium text-critico hover:underline"
                >
                  <span aria-hidden className={`h-2 w-2 rounded-full bg-critico ${alarmeLigado ? "alarme-ponto" : ""}`} />
                  {criticos.length} {criticos.length === 1 ? "item atrasado" : "itens atrasados"}
                </button>
              ) : (
                <span className={urgentes ? "text-critico" : ""}>{urgentes ? `${urgentes} para comprar hoje` : "Nada urgente hoje"}</span>
              )}
              <span>{ativos.length} em alerta</span>
              {alarmeLigado && (
                <button
                  onClick={() => {
                    sessionStorage.setItem("compras-ciente", chaveCriticos);
                    setCiente(chaveCriticos);
                  }}
                  title="Apaga a borda vermelha até aparecer outro item atrasado"
                  className="min-h-9 rounded border border-borda-forte px-3 text-texto hover:bg-superficie-2"
                >
                  Ciente
                </button>
              )}
            </span>
          ) : undefined
        }
      />

      {alarmeLigado && <div aria-hidden className="alarme-borda" />}

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}

      {dados ? (
        <div className={`grid gap-3 md:grid-cols-2 lg:min-h-[480px] lg:grid-cols-4 2xl:gap-4 lg:h-[calc(100dvh-150px)]`}>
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
