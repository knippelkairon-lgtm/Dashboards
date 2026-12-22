"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { cobertura, inteiro, moeda, moedaCurta } from "@/lib/formato";
import { concluirAlerta, idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import { REGRAS_PADRAO } from "@/lib/regras";
import { agruparPorGrupo, ROTULO_GRAVIDADE, type GrupoTrade } from "@/lib/regras-trade";
import { ESTOQUES_TRADE, NOMES_ESTOQUE, type AlertaTrade, type Gravidade, type TipoEstoque } from "@/lib/tipos";
import { ConcluidosRecentes } from "../ConcluidosRecentes";
import { Logo } from "../Logo";
import { Cabecalho, corTom, Filtros, Indicadores, Tag, Vazio, type Tom } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { LinhaTrade } from "./LinhaTrade";

type Filtro = "todos" | TipoEstoque;

const TOM: Record<Gravidade, Tom> = { critico: "critico", alto: "serio", medio: "aviso" };
const NOME: Record<Gravidade, string> = { critico: "Urgente", alto: "Atenção", medio: "Monitorar" };
const SELIC = `Selic ${(REGRAS_PADRAO.taxaSelicAnual * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% a.a.`;

/** Grupo de produto (ex.: Calça jeans): resumo da categoria e, ao abrir, cada produto. */
function BlocoGrupo({
  g,
  aberto,
  onAlternar,
  grande,
  renderProduto,
  acaoGrupo,
}: {
  g: GrupoTrade;
  acaoGrupo?: string;
  aberto: boolean;
  onAlternar: () => void;
  grande?: boolean;
  renderProduto: (a: AlertaTrade, g: GrupoTrade) => React.ReactNode;
}) {
  const tom = TOM[g.gravidade];
  const custo = g.custoFinanceiro ?? g.custoFinanceiroMes;
  return (
    <li className="border-b border-borda">
      <button
        onClick={onAlternar}
        aria-expanded={aberto}
        className="relative grid w-full grid-cols-2 items-center gap-x-6 gap-y-3 py-4 pl-4 pr-2 text-left hover:bg-superficie sm:pl-5 lg:grid-cols-[minmax(0,1fr)_140px_170px_190px_24px]"
      >
        <span aria-hidden className="absolute top-4 bottom-4 left-0 w-[3px]" style={{ background: corTom(tom) }} />
        <span className="col-span-2 flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1 lg:col-span-1">
          <span className={`font-medium ${grande ? "text-3xl" : "text-xl"}`}>{g.grupo}</span>
          <Tag tom={tom}>{NOME[g.gravidade]}</Tag>
          <span className="text-sm text-texto-2">
            {g.alertas.length} {g.alertas.length === 1 ? "produto" : "produtos"}, {inteiro(g.quantidade)} un
          </span>
        </span>
        <Valor rotulo="Valor parado" valor={moedaCurta(g.valorParado)} />
        <Valor rotulo="Cobertura de estoque" valor={cobertura(g.coberturaDias)} />
        <Valor
          rotulo={g.coberturaDias === null ? "Custo financeiro / 30 dias" : "Custo financeiro na cobertura"}
          valor={moeda(custo)}
          destaque
        />
        <span aria-hidden className={`hidden text-texto-2 transition-transform lg:block ${aberto ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>
      {aberto && acaoGrupo && (
        <div className="border-t border-borda bg-superficie/40 py-3 pr-2 pl-4 sm:pl-6">
          <p className="text-[13px] text-texto-2">Sugestão do Agente de IA para o grupo</p>
          <p className="mt-0.5 text-base font-medium">{acaoGrupo}</p>
        </div>
      )}
      {aberto && <ul className="border-t border-borda bg-superficie/40 pl-3 sm:pl-6">{g.alertas.map((a) => renderProduto(a, g))}</ul>}
    </li>
  );
}

function Valor({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <span className="flex flex-col">
      <span className="text-[13px] text-texto-2">{rotulo}</span>
      <span className={`num text-base font-medium ${destaque ? "text-serio" : ""}`}>{valor}</span>
    </span>
  );
}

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
    <span className="num numero-grande text-4xl text-texto-2">
      {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

export function TelaTrade({ modoTV = false }: { modoTV?: boolean }) {
  const { dados, erro, carregando, atualizar } = usePainel<PainelTrade>("/api/trade");
  const registros = useRegistros();
  const { usuario } = useSessao();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  // Grupos abertos. null = ainda não mexeu: abre só o primeiro (o mais grave).
  const [abertos, setAbertos] = useState<Set<string> | null>(null);

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const visiveis = filtro === "todos" ? ativos : ativos.filter((a) => a.produto.estoque === filtro);

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  const grupos = useMemo(() => agruparPorGrupo(visiveis), [visiveis]);
  const abertosAgora = abertos ?? new Set(grupos.slice(0, 1).map((g) => g.grupo));
  const alternar = (nome: string) => {
    const novo = new Set(abertosAgora);
    if (novo.has(nome)) novo.delete(nome);
    else novo.add(nome);
    setAbertos(novo);
  };

  const valorTotal = visiveis.reduce((s, a) => s + a.valorParado, 0);
  const custoTotal = visiveis.reduce((s, a) => s + (a.custoFinanceiro ?? a.custoFinanceiroMes), 0);
  const criticos = visiveis.filter((a) => a.gravidade === "critico").length;

  const opcoesFiltro = [
    { valor: "todos" as Filtro, rotulo: "Todos", quantidade: ativos.length },
    ...ESTOQUES_TRADE.map((e) => ({
      valor: e as Filtro,
      rotulo: NOMES_ESTOQUE[e],
      quantidade: ativos.filter((a) => a.produto.estoque === e).length,
    })),
  ];

  return (
    <div className={modoTV ? "mx-auto max-w-[1800px]" : "mx-auto max-w-7xl 2xl:max-w-[1440px]"}>
      <Cabecalho
        titulo="Trade Marketing"
        subtitulo="Produtos parados ou vendendo menos, com a ação recomendada para cada um."
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={modoTV ? undefined : atualizar}
        grande={modoTV}
        extra={modoTV ? <Logo altura={44} /> : undefined}
        direita={modoTV ? <Relogio /> : undefined}
      />

      <Indicadores
        grande={modoTV}
        itens={[
          { rotulo: "Em estoque parado", valor: moedaCurta(valorTotal), detalhe: "Custo × quantidade" },
          { rotulo: "Custo financeiro", valor: moedaCurta(custoTotal), detalhe: `Na cobertura, ${SELIC}`, tom: "serio" },
          { rotulo: "Produtos em alerta", valor: inteiro(visiveis.length), detalhe: `Em ${grupos.length} ${grupos.length === 1 ? "grupo" : "grupos"}` },
          { rotulo: "Urgentes", valor: inteiro(criticos), tom: criticos > 0 ? "critico" : undefined },
        ]}
      />

      {!modoTV && <Filtros opcoes={opcoesFiltro} valor={filtro} onMudar={setFiltro} />}

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && visiveis.length === 0 && <Vazio>Nenhum produto em alerta agora.</Vazio>}

      <ul className="border-t border-borda">
        {grupos.map((g) => (
          <BlocoGrupo
            key={g.grupo}
            g={g}
            acaoGrupo={dados?.acoesGrupo?.[g.grupo]}
            grande={modoTV}
            aberto={abertosAgora.has(g.grupo)}
            onAlternar={() => alternar(g.grupo)}
            renderProduto={(a, grupo) => (
          <LinhaTrade
            key={a.id}
            alerta={a}
            sozinho={grupo.alertas.length === 1}
            gravidadeGrupo={grupo.gravidade}
            grande={modoTV}
            onConcluir={(texto) =>
              concluirAlerta({
                alertaId: a.id,
                tela: "trade",
                titulo: a.produto.nome,
                urgencia: ROTULO_GRAVIDADE[a.gravidade],
                oQueFoiFeito: texto,
                usuario: usuario?.nome ?? "Vendas/MKT",
              })
            }
          />
            )}
          />
        ))}
      </ul>

      <ConcluidosRecentes tela="trade" registros={registros} grande={modoTV} />
    </div>
  );
}
