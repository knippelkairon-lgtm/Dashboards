"use client";
import { useEffect, useMemo } from "react";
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

/** Cobertura curta para caber no topo da coluna: "302 dias" ou "6,6 anos". */
function coberturaCurta(dias: number | null): string {
  if (dias !== null && dias >= 365) return `${(dias / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos`;
  return cobertura(dias);
}

const SELIC = `Selic ${(REGRAS_PADRAO.taxaSelicAnual * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% a.a.`;

/** Coluna de um grupo de produto (ex.: Calça jeans): números da categoria no topo e cada produto abaixo. */
function ColunaGrupo({
  g,
  acaoGrupo,
  onConcluir,
}: {
  g: GrupoTrade;
  acaoGrupo?: string;
  onConcluir: (a: AlertaTrade, texto: string) => void;
}) {
  const tom = TOM_GRAVIDADE[g.gravidade];
  const custo = g.custoFinanceiro ?? g.custoFinanceiroMes;
  return (
    <section
      aria-label={`Grupo ${g.grupo}`}
      className="flex min-h-0 flex-col border border-borda bg-superficie/30 lg:max-h-[calc(100dvh-170px)]"
    >
      <span aria-hidden className="h-[2px] shrink-0" style={{ background: corTom(tom) }} />
      <header className="flex shrink-0 flex-col gap-2 border-b border-borda px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-xl font-medium">{g.grupo}</h2>
          <Tag tom={tom}>{NOME_GRAVIDADE[g.gravidade]}</Tag>
          <span className="text-[13px] text-texto-2">
            {g.alertas.length} {g.alertas.length === 1 ? "produto" : "produtos"}, {inteiro(g.quantidade)} un
          </span>
        </div>
        <dl className="grid grid-cols-3 gap-2">
          <Valor rotulo="Parado" valor={moedaCurta(g.valorParado)} />
          <Valor rotulo="Cobertura" valor={coberturaCurta(g.coberturaDias)} />
          <Valor
            rotulo={g.coberturaDias === null ? "Custo / 30 dias" : "Custo financeiro"}
            valor={moeda(custo)}
            destaque
          />
        </dl>
        {acaoGrupo && (
          <div className="border-t border-borda pt-2">
            <p className="text-[12px] text-texto-2">Sugestão do Agente de IA para o grupo</p>
            <p className="text-[15px] font-medium leading-snug">{acaoGrupo}</p>
          </div>
        )}
      </header>
      <ul className="min-h-0 flex-1 overflow-y-auto">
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
      <dt className="text-[12px] text-texto-2">{rotulo}</dt>
      <dd className={`num truncate text-[15px] font-medium ${destaque ? "text-serio" : ""}`}>{valor}</dd>
    </div>
  );
}

export function TelaTrade() {
  const { dados, erro, carregando, atualizar } = usePainel<PainelTrade>("/api/trade");
  const registros = useRegistros();
  const { usuario } = useSessao();

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const grupos = useMemo(() => agruparPorGrupo(ativos), [ativos]);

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
            <span className="num text-sm text-texto-2">
              <span className="text-texto">{moedaCurta(valorTotal)}</span> parados ·{" "}
              <span className="text-serio" title={`Na cobertura, ${SELIC}`}>{moedaCurta(custoTotal)} de custo financeiro</span> ·{" "}
              {ativos.length} produtos em {grupos.length} grupos
              {urgentes > 0 && <span className="text-critico"> · {urgentes} urgentes</span>}
            </span>
          ) : undefined
        }
      />

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && ativos.length === 0 && <Vazio>Nenhum produto em alerta agora.</Vazio>}

      {dados ? (
        <div className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 2xl:gap-4">
          {grupos.map((g) => (
            <ColunaGrupo key={g.grupo} g={g} acaoGrupo={dados.acoesGrupo?.[g.grupo]} onConcluir={concluir} />
          ))}
        </div>
      ) : (
        !erro && <div className="h-[60vh]" aria-hidden />
      )}

      <ConcluidosRecentes tela="trade" registros={registros} />
    </div>
  );
}
