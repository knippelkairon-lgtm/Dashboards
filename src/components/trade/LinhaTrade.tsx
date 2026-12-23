"use client";
import { cobertura, moedaCurta } from "@/lib/formato";
import { NOMES_ESTOQUE, type AlertaTrade, type Gravidade } from "@/lib/tipos";
import { MiniGrafico } from "../MiniGrafico";
import { BotaoConcluir, Tag, corTom, type Tom } from "../ui";

export const TOM_GRAVIDADE: Record<Gravidade, Tom> = {
  critico: "critico",
  alto: "serio",
  medio: "aviso",
};

export const NOME_GRAVIDADE: Record<Gravidade, string> = {
  critico: "Urgente",
  alto: "Atenção",
  medio: "Monitorar",
};

const TOM_RISCO: Record<AlertaTrade["nivelRisco"], Tom> = {
  baixo: "ok",
  medio: "aviso",
  alto: "critico",
};

const NOME_RISCO: Record<AlertaTrade["nivelRisco"], string> = {
  baixo: "Risco baixo",
  medio: "Risco médio",
  alto: "Risco alto",
};

/** Um produto da categoria em uma linha: quem é, como vende, o que fazer. */
export function LinhaTrade({
  alerta,
  onConcluir,
  gravidadeGrupo,
}: {
  alerta: AlertaTrade;
  onConcluir: (texto: string) => void;
  /** Só mostra a etiqueta do produto se for diferente da categoria. */
  gravidadeGrupo?: Gravidade;
}) {
  const p = alerta.produto;
  const tom = TOM_GRAVIDADE[alerta.gravidade];

  return (
    <li className="relative grid gap-x-6 gap-y-3 border-b border-borda py-4 pr-4 pl-5 last:border-b-0 md:grid-cols-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,1.6fr)_auto] xl:items-start">
      <span aria-hidden className="absolute top-4 bottom-4 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 className="text-base font-medium leading-snug">{p.nome}</h3>
          {alerta.gravidade !== gravidadeGrupo && <Tag tom={tom}>{NOME_GRAVIDADE[alerta.gravidade]}</Tag>}
        </div>
        <p className="num mt-0.5 text-[13px] text-texto-2">
          {NOMES_ESTOQUE[p.estoque]}, {p.quantidade} un, {moedaCurta(alerta.valorParado)} parados
        </p>
        <p className="num text-[13px] text-texto-2">
          Cobertura {cobertura(alerta.coberturaDias)}, custo{" "}
          <span className="text-serio">{moedaCurta(alerta.custoFinanceiro ?? alerta.custoFinanceiroMes)}</span>
        </p>
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <MiniGrafico valores={p.vendasSemanais} largura={150} altura={34} />
        <p className="text-sm font-medium" style={{ color: corTom("critico") }}>
          {alerta.problema}
        </p>
      </div>

      <div className="min-w-0 md:col-span-2 xl:col-span-1">
        <p className="text-[15px] leading-snug">{alerta.acao}</p>
        <p className="mt-1 line-clamp-2 text-[13px] text-texto-2" title={alerta.risco}>
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>{NOME_RISCO[alerta.nivelRisco]}</Tag> {alerta.risco}
        </p>
      </div>

      <div className="flex md:col-span-2 md:justify-end xl:col-span-1">
        <BotaoConcluir
          titulo={p.nome}
          compacto
          primario={alerta.gravidade === "critico"}
          onConfirmar={onConcluir}
          exemploTexto="Ex.: promoção lançada na loja"
        />
      </div>
    </li>
  );
}
