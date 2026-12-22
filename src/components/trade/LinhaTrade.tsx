"use client";
import { cobertura, moeda, moedaCurta, porcentagem } from "@/lib/formato";
import { NOMES_ESTOQUE, type AlertaTrade, type Gravidade } from "@/lib/tipos";
import { MiniGrafico } from "../MiniGrafico";
import { BotaoConcluir, Tag, corTom, type Tom } from "../ui";

const TOM_GRAVIDADE: Record<Gravidade, Tom> = {
  critico: "critico",
  alto: "serio",
  medio: "aviso",
};

const NOME_GRAVIDADE: Record<Gravidade, string> = {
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

export function LinhaTrade({
  alerta,
  onConcluir,
  grande,
}: {
  alerta: AlertaTrade;
  onConcluir: (texto: string) => void;
  grande?: boolean;
}) {
  const p = alerta.produto;
  const tom = TOM_GRAVIDADE[alerta.gravidade];

  return (
    <li
      className={`relative grid grid-cols-1 gap-x-10 gap-y-5 border-b border-borda pl-4 sm:pl-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)_auto] lg:items-start ${
        grande ? "py-8" : "py-5"
      }`}
    >
      <span aria-hidden className="absolute top-6 bottom-6 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="flex min-w-0 flex-col gap-1.5">
        <Tag tom={tom} grande={grande}>
          {NOME_GRAVIDADE[alerta.gravidade]}
        </Tag>
        <h3 className={`font-medium ${grande ? "text-3xl" : "text-lg"}`}>{p.nome}</h3>
        <p className={`text-texto-2 ${grande ? "text-base" : "text-sm"}`}>
          {NOMES_ESTOQUE[p.estoque]}, {p.quantidade} un, {moedaCurta(alerta.valorParado)} parados
        </p>
        <dl className={`num mt-1 grid max-w-md grid-cols-2 gap-3 ${grande ? "text-base" : "text-sm"}`}>
          <div>
            <dt className="text-[13px] text-texto-2">Cobertura de estoque</dt>
            <dd className="font-medium">{cobertura(alerta.coberturaDias)}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-texto-2">{alerta.coberturaDias === null ? "Custo financeiro a cada 30 dias" : "Custo financeiro na cobertura"}</dt>
            <dd className="font-medium text-serio">{moeda(alerta.custoFinanceiro ?? alerta.custoFinanceiroMes)}</dd>
          </div>
        </dl>
        <div className="mt-3 flex items-end gap-4">
          <MiniGrafico valores={p.vendasSemanais} largura={grande ? 200 : 150} altura={grande ? 52 : 40} />
          <p className={`pb-0.5 font-medium ${grande ? "text-lg" : "text-sm"}`} style={{ color: corTom("critico") }}>
            {alerta.problema}
          </p>
        </div>
      </div>

      <div className="min-w-0">
        <p className={`text-texto-2 ${grande ? "text-base" : "text-[13px]"}`}>
          Ação recomendada{alerta.origemSugestao === "ia" ? ", sugerida pela IA" : ""}
        </p>
        <p className={`mt-1 ${grande ? "text-2xl leading-snug" : "text-[17px] leading-snug"}`}>{alerta.acao}</p>
        <div className={`mt-3 flex flex-col gap-1 text-texto-2 ${grande ? "text-base" : "text-sm"}`}>
          <Tag tom={TOM_RISCO[alerta.nivelRisco]} grande={grande}>
            {NOME_RISCO[alerta.nivelRisco]}
          </Tag>
          <p className="max-w-[68ch]">
            {alerta.risco} Margem atual de {porcentagem(alerta.margemAtual)}.
          </p>
        </div>
      </div>

      <div className="flex lg:justify-end">
        <BotaoConcluir titulo={p.nome} grande={grande} primario={alerta.gravidade === "critico"} onConfirmar={onConcluir} exemploTexto="Ex.: promoção lançada na loja" />
      </div>
    </li>
  );
}
