"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { cobertura, inteiro, moeda, moedaCurta } from "@/lib/formato";
import { concluirAlerta, idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import { REGRAS_PADRAO } from "@/lib/regras";
import { agruparPorGrupo, ORDEM_GRAVIDADE, ROTULO_GRAVIDADE, type GrupoTrade } from "@/lib/regras-trade";
import type { AlertaTrade, RegrasNegocio } from "@/lib/tipos";
import { ConcluidosRecentes } from "../ConcluidosRecentes";
import { Cabecalho, corTom, Tag, Vazio } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { COLUNAS_TRADE, LinhaTrade, NOME_GRAVIDADE, TOM_GRAVIDADE } from "./LinhaTrade";

/** Quantos produtos mostrar por categoria: só os mais urgentes, sem rolagem. */
const MAXIMO_PRODUTOS = 3;

/** Cobertura curta: "302 dias" ou "6,6 anos". */
function coberturaCurta(dias: number | null): string {
  if (dias !== null && dias >= 365) return `${(dias / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos`;
  return cobertura(dias);
}

const custoDe = (g: GrupoTrade) => g.custoFinanceiro ?? g.custoFinanceiroMes;
const custoAlerta = (a: AlertaTrade) => a.custoFinanceiro ?? a.custoFinanceiroMes;
const textoSelic = (taxa: number) => `Selic ${(taxa * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% a.a.`;

/** Os mais urgentes do grupo primeiro (gravidade e, dentro dela, maior custo parado). */
function maisUrgentes(alertas: AlertaTrade[]): AlertaTrade[] {
  return [...alertas].sort(
    (a, b) => ORDEM_GRAVIDADE[a.gravidade] - ORDEM_GRAVIDADE[b.gravidade] || custoAlerta(b) - custoAlerta(a),
  );
}

/** Lista de categorias (feita para dezenas delas): busca, gravidade e uma barra do tamanho do custo financeiro. */
function ListaCategorias({
  grupos,
  atual,
  onEscolher,
}: {
  grupos: GrupoTrade[];
  atual: string | undefined;
  onEscolher: (nome: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const maior = Math.max(1, ...grupos.map(custoDe));
  const termo = busca.trim().toLowerCase();
  const filtrados = termo ? grupos.filter((g) => g.grupo.toLowerCase().includes(termo)) : grupos;
  const ativoRef = useRef<HTMLButtonElement>(null);

  // Mantém a categoria escolhida visível rolando só a lista (a página não se mexe).
  useEffect(() => {
    const el = ativoRef.current;
    const lista = el?.closest("ul");
    if (!el || !lista) return;
    const topo = el.offsetTop - lista.offsetTop;
    if (topo < lista.scrollTop) lista.scrollTop = topo;
    else if (topo + el.offsetHeight > lista.scrollTop + lista.clientHeight) lista.scrollTop = topo + el.offsetHeight - lista.clientHeight;
  }, [atual]);

  return (
    <aside aria-label="Categorias" className="flex min-h-0 flex-col border border-borda bg-superficie/30">
      <div className="border-b border-borda p-3">
        <label htmlFor="busca-categoria" className="sr-only">Buscar categoria</label>
        <input
          id="busca-categoria"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={`Buscar entre ${grupos.length} categorias`}
          className="min-h-10 w-full rounded border border-borda-forte bg-fundo px-3 text-sm placeholder:text-texto-2 focus:border-dourado focus:outline-none"
        />
      </div>
      <ul role="listbox" aria-label="Categorias" className="min-h-0 flex-1 overflow-y-auto">
        {filtrados.map((g) => {
          const ativo = g.grupo === atual;
          const custo = custoDe(g);
          const tom = TOM_GRAVIDADE[g.gravidade];
          return (
            <li key={g.grupo}>
              <button
                ref={ativo ? ativoRef : undefined}
                role="option"
                aria-selected={ativo}
                onClick={() => onEscolher(g.grupo)}
                className={`relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 border-b border-borda px-4 py-3 text-left transition-colors ${
                  ativo ? "bg-superficie-2" : "hover:bg-superficie"
                }`}
              >
                {ativo && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-dourado" />}
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    title={NOME_GRAVIDADE[g.gravidade]}
                    className="size-[7px] shrink-0 rounded-full"
                    style={{ background: corTom(tom), boxShadow: `0 0 0 3px color-mix(in srgb, ${corTom(tom)} 18%, transparent)` }}
                  />
                  <span className="sr-only">{NOME_GRAVIDADE[g.gravidade]}:</span>
                  <span className={`truncate text-lg font-medium ${ativo ? "text-texto" : "text-texto-2"}`}>{g.grupo}</span>
                </span>
                <span className="num text-base font-medium text-serio">{moedaCurta(custo)}</span>
                <span className="col-span-2 flex items-center gap-3">
                  <span className="h-1.5 flex-1 bg-borda" aria-hidden>
                    <span className="block h-full" style={{ width: `${Math.max(3, (custo / maior) * 100)}%`, background: "var(--serio)" }} />
                  </span>
                  <span className="num shrink-0 text-[13px] text-texto-2">
                    {g.alertas.length} {g.alertas.length === 1 ? "produto" : "produtos"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {filtrados.length === 0 && <li className="px-4 py-6 text-sm text-texto-2">Nenhuma categoria com “{busca}”.</li>}
      </ul>
      <p className="border-t border-borda px-4 py-2 text-[12px] text-texto-2">Use ↑ ↓ para passar as categorias</p>
    </aside>
  );
}

/** A categoria escolhida: números da categoria no topo e só os produtos mais urgentes. */
function DetalheCategoria({
  g,
  acaoGrupo,
  onConcluir,
  regras,
}: {
  g: GrupoTrade;
  acaoGrupo?: string;
  regras: RegrasNegocio;
  onConcluir: (a: AlertaTrade, texto: string) => void;
}) {
  const tom = TOM_GRAVIDADE[g.gravidade];
  const total = g.alertas.length;
  const mostrados = maisUrgentes(g.alertas).slice(0, MAXIMO_PRODUTOS);

  return (
    <section aria-label={`Categoria ${g.grupo}`} className="flex min-h-0 flex-col border border-borda bg-superficie/30">
      <span aria-hidden className="block h-[3px] shrink-0" style={{ background: corTom(tom) }} />
      <header className="shrink-0 border-b border-borda px-5 py-3">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <h2 className="text-4xl font-medium 2xl:text-5xl">{g.grupo}</h2>
              <Tag tom={tom}>{NOME_GRAVIDADE[g.gravidade]}</Tag>
            </div>
            <p className="mt-1 text-base text-texto-2">
              {g.alertas.length} {g.alertas.length === 1 ? "produto em alerta" : "produtos em alerta"}, {inteiro(g.quantidade)} unidades
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-10 gap-y-2">
            <Valor rotulo="Valor parado" valor={moedaCurta(g.valorParado)} />
            <Valor rotulo="Cobertura de estoque" valor={coberturaCurta(g.coberturaDias)} />
            <Valor rotulo={g.coberturaDias === null ? "Custo financeiro / 30 dias" : "Custo financeiro"} valor={moeda(custoDe(g))} destaque />
          </dl>
        </div>
        {acaoGrupo && (
          <p className="mt-3 max-w-[90ch] border-l-2 border-dourado pl-3 text-lg">
            <span className="text-texto-2">Sugestão do Agente de IA para a categoria: </span>
            {acaoGrupo}
          </p>
        )}
      </header>
      <div className={`hidden shrink-0 gap-x-10 border-b border-borda py-1.5 pr-5 pl-6 text-sm text-texto-2 xl:grid ${COLUNAS_TRADE}`}>
        <span>Produto</span>
        <span>Vendas</span>
        <span>Sugestão do Agente de IA</span>
        <span className="w-[88px]" />
      </div>
      <ul className="min-h-0 flex-1 overflow-hidden">
        {mostrados.map((a) => (
          <LinhaTrade key={a.id} alerta={a} gravidadeGrupo={g.gravidade} regras={regras} onConcluir={(t) => onConcluir(a, t)} />
        ))}
      </ul>
      {total > mostrados.length && (
        <p className="num shrink-0 border-t border-borda px-6 py-2 text-[13px] text-texto-2">
          Mostrando os {mostrados.length} mais urgentes de {total}.
        </p>
      )}
    </section>
  );
}

function Valor({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-texto-2">{rotulo}</dt>
      <dd className={`num numero-grande text-3xl 2xl:text-4xl ${destaque ? "text-serio" : ""}`}>{valor}</dd>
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
  // Fica na categoria escolhida; se ela sumir (tudo concluído), vai para a mais grave.
  const atual = Math.max(0, grupos.findIndex((g) => g.grupo === escolhido));
  const grupo = grupos[atual];

  // ↑ ↓ passam as categorias (fora de campos de texto e janelas abertas).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, [role=dialog]")) return;
      const passo = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (!passo) return;
      const g = grupos[Math.min(Math.max(atual + passo, 0), grupos.length - 1)];
      if (g) {
        e.preventDefault();
        setEscolhido(g.grupo);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [grupos, atual]);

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
    <div className="mx-auto max-w-[1920px]">
      <Cabecalho
        titulo="Trade Marketing"
        compacto
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={atualizar}
        direita={
          dados ? (
            <span className="num text-base text-texto-2">
              <span className="text-texto">{moedaCurta(valorTotal)}</span> parados, custando{" "}
              <span className="text-serio" title={`Na cobertura, ${textoSelic((dados.regras ?? REGRAS_PADRAO).taxaSelicAnual)}`}>{moedaCurta(custoTotal)}</span> em {grupos.length} categorias
              {urgentes > 0 && <span className="text-critico">, {urgentes} produtos urgentes</span>}
            </span>
          ) : undefined
        }
      />

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && ativos.length === 0 && <Vazio>Nenhum produto em alerta agora.</Vazio>}

      {dados && grupo ? (
        <div className="grid gap-3 lg:h-[calc(100dvh-150px)] lg:min-h-[520px] lg:grid-cols-[300px_minmax(0,1fr)] 2xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="flex max-h-[50vh] min-h-0 flex-col lg:max-h-none">
            <ListaCategorias grupos={grupos} atual={grupo.grupo} onEscolher={setEscolhido} />
          </div>
          <DetalheCategoria
            key={grupo.grupo}
            g={grupo}
            acaoGrupo={dados.acoesGrupo?.[grupo.grupo]}
            regras={dados.regras ?? REGRAS_PADRAO}
            onConcluir={concluir}
          />
        </div>
      ) : (
        !erro && !dados && <div className="h-[60vh]" aria-hidden />
      )}

      <ConcluidosRecentes tela="trade" registros={registros} />
    </div>
  );
}
