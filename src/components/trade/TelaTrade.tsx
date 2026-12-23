"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { PainelTrade } from "@/lib/dados";
import { cobertura, inteiro, moeda, moedaCurta } from "@/lib/formato";
import { concluirAlerta, idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import { REGRAS_PADRAO } from "@/lib/regras";
import { agruparPorGrupo, ROTULO_GRAVIDADE, type GrupoTrade } from "@/lib/regras-trade";
import type { AlertaTrade, RegrasNegocio } from "@/lib/tipos";
import { ConcluidosRecentes } from "../ConcluidosRecentes";
import { Cabecalho, corTom, Tag, Vazio } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { COLUNAS_TRADE, LinhaTrade, NOME_GRAVIDADE, TOM_GRAVIDADE } from "./LinhaTrade";

/** Cobertura curta: "302 dias" ou "6,6 anos". */
function coberturaCurta(dias: number | null): string {
  if (dias !== null && dias >= 365) return `${(dias / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos`;
  return cobertura(dias);
}

const custoDe = (g: GrupoTrade) => g.custoFinanceiro ?? g.custoFinanceiroMes;
const textoSelic = (taxa: number) => `Selic ${(taxa * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% a.a.`;

/** A lista rola por dentro (tela larga) ou a página inteira rola (tela estreita). */
const rolaPorDentro = (lista: HTMLElement) => lista.scrollHeight > lista.clientHeight + 1;

/** Altura do menu fixo no topo (igual ao scroll-mt-16 da linha), quando quem rola é a página. */
const TOPO_FIXO = 64;

/** Leva o produto para o topo da lista. */
function levarAoTopo(lista: HTMLElement, linha: Element) {
  if (rolaPorDentro(lista)) lista.scrollTop += linha.getBoundingClientRect().top - lista.getBoundingClientRect().top;
  else linha.scrollIntoView({ block: "start" });
}

/** Anda um produto para baixo (1) ou para cima (-1). */
function andarProduto(lista: HTMLElement, passo: 1 | -1) {
  const topo = rolaPorDentro(lista) ? lista.getBoundingClientRect().top : TOPO_FIXO;
  const linhas = Array.from(lista.children);
  const alvo =
    passo === 1
      ? linhas.find((l) => l.getBoundingClientRect().top > topo + 4)
      : linhas.findLast((l) => l.getBoundingClientRect().top < topo - 4);
  if (alvo) levarAoTopo(lista, alvo);
}

/** Passa uma tela de produtos, sem pular nenhum. */
function passarTela(lista: HTMLElement, passo: 1 | -1) {
  const area = lista.getBoundingClientRect();
  const linhas = Array.from(lista.children);
  const alvo =
    passo === 1
      ? linhas.find((l) => l.getBoundingClientRect().top > area.top + 4 && l.getBoundingClientRect().bottom > area.bottom + 4)
      : linhas.find((l) => l.getBoundingClientRect().top >= area.top - area.height);
  if (alvo) levarAoTopo(lista, alvo);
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
      <p className="border-t border-borda px-4 py-2 text-[12px] text-texto-2">↑ ↓ categorias, → produtos</p>
    </aside>
  );
}

/** A categoria escolhida: números da categoria no topo e os produtos em linhas. */
function DetalheCategoria({
  g,
  acaoGrupo,
  onConcluir,
  regras,
  listaRef,
  navegando,
}: {
  g: GrupoTrade;
  listaRef: RefObject<HTMLUListElement | null>;
  /** As setas do controle estão rolando os produtos. */
  navegando: boolean;
  acaoGrupo?: string;
  regras: RegrasNegocio;
  onConcluir: (a: AlertaTrade, texto: string) => void;
}) {
  const tom = TOM_GRAVIDADE[g.gravidade];
  const total = g.alertas.length;
  const [vista, setVista] = useState({ de: 1, ate: total, rola: false, inicio: true, fim: false });

  // Quais produtos estão na tela agora (para "1 a 3 de 8" e os botões).
  const medir = useCallback(() => {
    const lista = listaRef.current;
    if (!lista) return;
    const area = lista.getBoundingClientRect();
    const visiveis = Array.from(lista.children).flatMap((l, i) => {
      const c = l.getBoundingClientRect();
      const meio = (c.top + c.bottom) / 2;
      return meio > area.top && meio < area.bottom ? [i + 1] : [];
    });
    const nova = {
      de: visiveis[0] ?? 1,
      ate: visiveis.at(-1) ?? 1,
      rola: rolaPorDentro(lista),
      inicio: lista.scrollTop <= 1,
      fim: lista.scrollTop + lista.clientHeight >= lista.scrollHeight - 2,
    };
    setVista((v) => (JSON.stringify(v) === JSON.stringify(nova) ? v : nova));
  }, [listaRef]);

  useEffect(() => {
    const lista = listaRef.current;
    if (!lista) return;
    const obs = new ResizeObserver(medir);
    obs.observe(lista);
    for (const l of lista.children) obs.observe(l);
    return () => obs.disconnect();
  }, [listaRef, medir, total]);

  const passar = (passo: 1 | -1) => listaRef.current && passarTela(listaRef.current, passo);
  const botao = "min-h-11 rounded border border-borda-forte px-4 text-sm font-medium hover:bg-superficie-2 disabled:opacity-35";

  return (
    <section
      aria-label={`Categoria ${g.grupo}`}
      className={`flex min-h-0 flex-col border bg-superficie/30 ${navegando ? "border-dourado" : "border-borda"}`}
    >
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
      <ul ref={listaRef} onScroll={medir} className="min-h-0 flex-1 overflow-y-auto">
        {g.alertas.map((a) => (
          <LinhaTrade key={a.id} alerta={a} gravidadeGrupo={g.gravidade} regras={regras} onConcluir={(t) => onConcluir(a, t)} />
        ))}
      </ul>
      {vista.rola && (
        <div className="flex shrink-0 items-center justify-between gap-4 border-t border-borda py-1.5 pr-5 pl-6">
          <p className="num text-sm text-texto-2">
            {vista.de === vista.ate ? `Produto ${vista.de}` : `Produtos ${vista.de} a ${vista.ate}`} de {total}
          </p>
          <div className="flex gap-2">
            <button type="button" className={botao} disabled={vista.inicio} onClick={() => passar(-1)}>
              ↑ Anteriores
            </button>
            <button type="button" className={botao} disabled={vista.fim} onClick={() => passar(1)}>
              ↓ Próximos
            </button>
          </div>
        </div>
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
  const [navegando, setNavegando] = useState(false);
  const listaRef = useRef<HTMLUListElement>(null);

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const grupos = useMemo(() => agruparPorGrupo(ativos), [ativos]);
  // Fica na categoria escolhida; se ela sumir (tudo concluído), vai para a mais grave.
  const atual = Math.max(0, grupos.findIndex((g) => g.grupo === escolhido));
  const grupo = grupos[atual];

  // ↑ ↓ passam as categorias; → entra nos produtos (↑ ↓ rolam) e ← volta (fora de campos de texto e janelas abertas).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, [role=dialog]")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        setNavegando(e.key === "ArrowRight");
        // Tela estreita: a lista de categorias fica em cima, então volta para ela.
        if (e.key === "ArrowLeft" && listaRef.current && !rolaPorDentro(listaRef.current)) window.scrollTo(0, 0);
        return;
      }
      const passo = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (!passo) return;
      if (navegando) {
        e.preventDefault();
        if (listaRef.current) andarProduto(listaRef.current, passo);
        return;
      }
      const g = grupos[Math.min(Math.max(atual + passo, 0), grupos.length - 1)];
      if (g) {
        e.preventDefault();
        setEscolhido(g.grupo);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [grupos, atual, navegando]);

  const escolher = (nome: string) => {
    setEscolhido(nome);
    setNavegando(false);
  };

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
            <ListaCategorias grupos={grupos} atual={grupo.grupo} onEscolher={escolher} />
          </div>
          <DetalheCategoria
            key={grupo.grupo}
            g={grupo}
            listaRef={listaRef}
            navegando={navegando}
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
