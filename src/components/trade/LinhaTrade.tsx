"use client";
import { moedaCurta, porcentagem } from "@/lib/formato";
import { ROTULO_GRAVIDADE } from "@/lib/regras-trade";
import { NOMES_ESTOQUE, type AlertaTrade, type Gravidade } from "@/lib/tipos";
import { MiniGrafico } from "../MiniGrafico";
import { BotaoConcluir, Tag, corTom, type Tom } from "../ui";

const TOM_GRAVIDADE: Record<Gravidade, Tom> = {
  critico: "critico",
  alto: "serio",
  medio: "aviso",
};

const TOM_RISCO: Record<AlertaTrade["nivelRisco"], Tom> = {
  baixo: "ok",
  medio: "aviso",
  alto: "critico",
};

function Camiseta({ tamanho }: { tamanho: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-lg bg-superficie-2"
      style={{ width: tamanho, height: tamanho }}
      aria-hidden
    >
      <svg width={tamanho * 0.6} height={tamanho * 0.6} viewBox="0 0 24 24" fill="none" stroke="var(--texto-2)" strokeWidth={1.5} strokeLinejoin="round">
        <path d="M8 3 4 5 2 9l3 2 1-1v11h12V10l1 1 3-2-2-4-4-2c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3Z" />
      </svg>
    </div>
  );
}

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
      className={`flex flex-col gap-4 rounded-xl border border-borda bg-superficie lg:flex-row lg:items-center ${grande ? "p-6" : "p-4 md:p-5"}`}
      style={{ borderLeft: `${grande ? 6 : 4}px solid ${corTom(tom)}` }}
    >
      <div className="flex min-w-0 items-center gap-4 lg:w-[30%]">
        <Camiseta tamanho={grande ? 72 : 56} />
        <div className="min-w-0">
          <Tag tom={tom} grande={grande}>
            {ROTULO_GRAVIDADE[alerta.gravidade]}
          </Tag>
          <h2 className={`mt-1.5 font-medium ${grande ? "text-2xl" : "text-base"}`}>{p.nome}</h2>
          <p className={`text-texto-2 ${grande ? "text-base" : "text-sm"}`}>
            {NOMES_ESTOQUE[p.estoque]} · {p.quantidade} un · {moedaCurta(alerta.valorParado)} parados
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4 lg:w-[22%] lg:flex-col lg:items-start lg:gap-2">
        <p className={`font-semibold ${grande ? "text-xl" : "text-sm"}`} style={{ color: corTom("critico") }}>
          ▼ {alerta.problema}
        </p>
        <MiniGrafico valores={p.vendasSemanais} largura={grande ? 180 : 140} altura={grande ? 52 : 40} />
      </div>

      <div className="min-w-0 flex-1 rounded-lg border border-dourado/30 bg-dourado/5 p-3 md:p-4">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className={`font-semibold text-dourado ${grande ? "text-base" : "text-xs"} uppercase tracking-wide`}>
            Ação recomendada
          </span>
          {alerta.origemSugestao === "ia" && <span className="text-[11px] text-texto-2">✨ gerada por IA</span>}
        </div>
        <p className={grande ? "text-xl leading-snug" : "text-sm"}>{alerta.acao}</p>
        <div className={`mt-2 flex items-start gap-2 text-texto-2 ${grande ? "text-base" : "text-xs"}`}>
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>Risco {alerta.nivelRisco === "medio" ? "médio" : alerta.nivelRisco}</Tag>
          <p className="pt-0.5">
            {alerta.risco} <span className="whitespace-nowrap">Margem atual: {porcentagem(alerta.margemAtual)}.</span>
          </p>
        </div>
      </div>

      <div className="flex shrink-0 justify-end">
        <BotaoConcluir grande={grande} onConfirmar={onConcluir} exemploTexto="Ex.: promoção lançada na loja" />
      </div>
    </li>
  );
}
