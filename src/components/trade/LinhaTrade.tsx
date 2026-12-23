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

/** Um produto dentro da coluna do grupo: situação, vendas, ação sugerida e risco. */
export function LinhaTrade({
  alerta,
  onConcluir,
  sozinho,
  gravidadeGrupo,
}: {
  alerta: AlertaTrade;
  onConcluir: (texto: string) => void;
  /** Único produto do grupo: os números já estão no topo da coluna. */
  sozinho?: boolean;
  /** Só mostra a etiqueta do produto se for diferente da do grupo. */
  gravidadeGrupo?: Gravidade;
}) {
  const p = alerta.produto;
  const tom = TOM_GRAVIDADE[alerta.gravidade];
  const numeros = sozinho
    ? `${NOMES_ESTOQUE[p.estoque]} · ${p.quantidade} un`
    : `${NOMES_ESTOQUE[p.estoque]} · ${p.quantidade} un · ${moedaCurta(alerta.valorParado)} parados · cobertura ${cobertura(alerta.coberturaDias)}`;

  return (
    <li className="relative flex flex-col gap-1 border-b border-borda py-3 pr-3 pl-4 last:border-b-0">
      <span aria-hidden className="absolute top-3 bottom-3 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h3 className="min-w-0 text-[15px] font-medium leading-snug">{p.nome}</h3>
        {alerta.gravidade !== gravidadeGrupo && <Tag tom={tom}>{NOME_GRAVIDADE[alerta.gravidade]}</Tag>}
      </div>
      <p className="num text-[13px] text-texto-2">
        {numeros}
        {!sozinho && (
          <>
            {" "}· custo <span className="text-serio">{moedaCurta(alerta.custoFinanceiro ?? alerta.custoFinanceiroMes)}</span>
          </>
        )}
      </p>
      <div className="flex items-end gap-3">
        <MiniGrafico valores={p.vendasSemanais} largura={110} altura={30} />
        <p className="pb-0.5 text-[13px] font-medium" style={{ color: corTom("critico") }}>
          {alerta.problema}
        </p>
      </div>

      <div className="mt-1.5">
        <p className="text-[12px] text-texto-2">Sugestão do Agente de IA</p>
        <p className="text-[15px] leading-snug">{alerta.acao}</p>
        <p className="mt-1 line-clamp-2 text-[13px] text-texto-2" title={alerta.risco}>
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>{NOME_RISCO[alerta.nivelRisco]}</Tag> {alerta.risco}
        </p>
      </div>

      <div className="mt-1.5 flex justify-end">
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
