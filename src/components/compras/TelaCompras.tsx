"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelCompras } from "@/lib/dados";
import { duracao, inteiro } from "@/lib/formato";
import { concluirAlerta, idsOcultos, historicoCompleto, marcarVistos, useRegistros } from "@/lib/registro";
import { ROTULO_URGENCIA } from "@/lib/regras";
import { doMesAtual, estoqueDoRegistro, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type AlertaCompra, type RegistroAcao, type TipoEstoque } from "@/lib/tipos";
import { Cabecalho, Tag, Vazio, corTom } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { ehCritico, LinhaCompra, TOM_URGENCIA } from "./LinhaCompra";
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
  const temCritico = alertas.some(ehCritico);

  return (
    <section
      aria-label={`Estoque de ${NOMES_ESTOQUE[estoque]}`}
      className={`flex min-h-0 flex-col border ${temCritico ? "border-critico/50 bg-critico/[0.04]" : "border-borda bg-superficie/30"}`}
    >
      <span aria-hidden className="h-[2px]" style={{ background: pior ? corTom(TOM_URGENCIA[pior]) : "var(--borda)" }} />
      <header className="flex flex-col gap-1 border-b border-borda px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-xl font-medium">{NOMES_ESTOQUE[estoque]}</h2>
          {urgentes > 0 && <Tag tom="critico">{urgentes} urgente{urgentes > 1 ? "s" : ""}</Tag>}
          {atencao > 0 && <Tag tom="serio">{atencao} atenção</Tag>}
          {alertas.length === 0 && <Tag tom="ok">Tudo em dia</Tag>}
        </div>
        <p className="num text-[12px] text-texto-2" title="Tempo médio entre o alerta aparecer e alguém concluir, neste mês">
          No mês: {duracao(mediaHoras(doMes))} de resposta, {inteiro(doMes.length)} {doMes.length === 1 ? "concluído" : "concluídos"}
        </p>
      </header>

      {alertas.length > 0 ? (
        <>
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

/** Faixa vermelha com os itens que já passaram do dia de comprar. Clicar no nome leva até o item. */
function FaixaAlarme({ criticos, ligado, onCiente }: { criticos: AlertaCompra[]; ligado: boolean; onCiente: () => void }) {
  const irPara = (id: string) => {
    const el = document.getElementById(`alerta-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("alarme-destaque");
    void el.offsetWidth; // reinicia a animação
    el.classList.add("alarme-destaque");
  };
  const n = criticos.length;
  return (
    <div role="alert" className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 border border-critico/60 bg-critico/10 px-4 py-2.5">
      <span className="flex items-center gap-2.5 text-[15px] font-medium text-critico">
        <span aria-hidden className={`h-2.5 w-2.5 rounded-full bg-critico ${ligado ? "alarme-ponto" : ""}`} />
        {n === 1 ? "1 item já passou do dia de comprar" : `${n} itens já passaram do dia de comprar`}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">
        {criticos.slice(0, 4).map((a) => (
          <button key={a.id} onClick={() => irPara(a.id)} className="text-left text-texto underline decoration-critico/50 underline-offset-4 hover:decoration-critico">
            {a.item.nome}
            <span className="text-texto-2">
              {" "}({a.diasAteComprar < 0 ? `${Math.abs(a.diasAteComprar)} dias de atraso` : "comprar hoje"}, {NOMES_ESTOQUE[a.item.estoque]})
            </span>
          </button>
        ))}
        {n > 4 && <span className="text-texto-2">e mais {n - 4}</span>}
      </span>
      {ligado && (
        <button onClick={onCiente} className="min-h-9 rounded border border-critico/60 px-3 text-sm text-critico hover:bg-critico/10">
          Ciente
        </button>
      )}
    </div>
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
            <span className={`num text-sm ${urgentes ? "text-critico" : "text-texto-2"}`}>
              {urgentes ? `${urgentes} para comprar hoje` : "Nada urgente hoje"} · {ativos.length} em alerta nos 4 estoques
            </span>
          ) : undefined
        }
      />

      {alarmeLigado && <div aria-hidden className="alarme-borda" />}
      {criticos.length > 0 && (
        <FaixaAlarme
          criticos={criticos}
          ligado={alarmeLigado}
          onCiente={() => {
            sessionStorage.setItem("compras-ciente", chaveCriticos);
            setCiente(chaveCriticos);
          }}
        />
      )}

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}

      {dados ? (
        <div className={`grid gap-3 md:grid-cols-2 lg:min-h-[480px] lg:grid-cols-4 2xl:gap-4 ${criticos.length ? "lg:h-[calc(100dvh-245px)]" : "lg:h-[calc(100dvh-190px)]"}`}>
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
