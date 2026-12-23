"use client";
import { useId, useState } from "react";
import { cobertura, inteiro, moeda, moedaCurta, porcentagem } from "@/lib/formato";
import { REGRAS_PADRAO } from "@/lib/regras";
import { BASE_VENDA_MINIMA } from "@/lib/regras-trade";
import { NOMES_ESTOQUE, type AlertaTrade, type Gravidade, type RegrasNegocio } from "@/lib/tipos";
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

/** Colunas da linha do produto (o cabeçalho da lista usa as mesmas). */
export const COLUNAS_TRADE = "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]";

/*
 * Escala única da linha (3 tamanhos):
 *   T1  text-xl   — primeira linha de cada coluna e os números
 *   T2  text-base — texto de apoio
 *   T3  text-sm   — rótulos
 * As três colunas começam com uma linha T1, então ficam alinhadas pelo topo.
 */
const T1 = "text-lg leading-tight font-medium";
const T2 = "text-[15px] leading-snug text-texto-2";
const T3 = "text-[13px] text-texto-2";

const soma = (v: number[]) => v.reduce((s, x) => s + x, 0);

/** Até quanto dá para descontar sem furar a margem mínima nem o desconto máximo. */
function limiteDesconto(a: AlertaTrade, regras: RegrasNegocio) {
  const { custoUnitario: custo, precoVenda: preco } = a.produto;
  const pelaMargem = preco > 0 ? 1 - custo / (1 - regras.margemMinima) / preco : 0;
  const desconto = Math.max(0, Math.min(regras.descontoMaximo, pelaMargem));
  return { desconto, precoMinimo: preco * (1 - desconto) };
}

/**
 * Vendas das últimas 8 semanas em linha fina com área suave. Vermelho quando o produto é urgente
 * ou as vendas caíram; neutro caso contrário. Passe o mouse para ver cada semana.
 */
function LinhaVendas({ valores, alerta }: { valores: number[]; alerta: boolean }) {
  const [foco, setFoco] = useState<number | null>(null);
  const idArea = `area-${useId().replace(/:/g, "")}`;
  const n = valores.length;
  const maior = Math.max(1, ...valores);
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => 92 - (v / maior) * 80; // 12% de folga em cima, 8% embaixo
  const pontos = valores.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const cor = alerta ? "var(--critico)" : "var(--texto-2)";
  const semana = (i: number) => {
    const atras = n - 1 - i;
    return atras === 0 ? "Esta semana" : atras === 1 ? "Semana passada" : `Há ${atras} semanas`;
  };
  const ativo = foco ?? n - 1;

  return (
    <figure className="m-0">
      <div className="relative h-12" onMouseLeave={() => setFoco(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={idArea} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={cor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={cor} stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,100 ${pontos} 100,100`} fill={`url(#${idArea})`} />
          <polyline points={pontos} fill="none" stroke={cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>

        {/* guia vertical da semana em foco */}
        {foco !== null && (
          <span aria-hidden className="absolute top-0 bottom-0 w-px bg-borda-forte" style={{ left: `${x(foco)}%` }} />
        )}
        {/* ponto da semana em foco (ou da atual) */}
        <span
          aria-hidden
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-superficie"
          style={{ left: `${x(ativo)}%`, top: `${y(valores[ativo])}%`, background: cor }}
        />
        {/* dica */}
        {foco !== null && (
          <span
            className="pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded border border-borda-forte bg-fundo px-2 py-1 text-sm shadow-lg"
            style={{ left: `${Math.min(85, Math.max(15, x(foco)))}%` }}
          >
            <span className="text-texto-2">{semana(foco)}: </span>
            <span className="num font-medium">{inteiro(valores[foco])} un</span>
          </span>
        )}
        {/* áreas de toque, uma por semana */}
        <div className="absolute inset-0 flex">
          {valores.map((v, i) => (
            <span key={i} className="h-full flex-1" onMouseEnter={() => setFoco(i)} />
          ))}
        </div>
      </div>
      <figcaption className={`mt-1.5 flex justify-between ${T3}`}>
        <span>
          8 semanas atrás <span className="num text-texto">{inteiro(valores[0])}</span>
        </span>
        <span>
          esta semana{" "}
          <span className="num font-medium" style={{ color: alerta ? "var(--critico)" : "var(--texto)" }}>
            {inteiro(valores[n - 1])}
          </span>
        </span>
      </figcaption>
      <span className="sr-only">Vendas por semana, da mais antiga para a atual: {valores.join(", ")} unidades.</span>
    </figure>
  );
}

function Numero({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="min-w-0">
      <dt className={T3}>{rotulo}</dt>
      <dd className={`num truncate ${T1}`} style={{ color: cor }}>
        {valor}
      </dd>
    </div>
  );
}

/** Um produto da categoria: quem é e quanto custa parado, como está vendendo, o que fazer. */
export function LinhaTrade({
  alerta,
  onConcluir,
  gravidadeGrupo,
  regras = REGRAS_PADRAO,
}: {
  alerta: AlertaTrade;
  /** Regras de cálculo em vigor (margem mínima e desconto máximo). */
  regras?: RegrasNegocio;
  onConcluir: (texto: string) => void;
  /** Só mostra a etiqueta do produto se for diferente da categoria. */
  gravidadeGrupo?: Gravidade;
}) {
  const p = alerta.produto;
  const tom = TOM_GRAVIDADE[alerta.gravidade];
  const v = p.vendasSemanais;
  const antes = soma(v.slice(0, 4));
  const agora = soma(v.slice(-4));
  const variacao = antes > 0 ? agora / antes - 1 : null;
  const limite = limiteDesconto(alerta, regras);
  const coberturaTexto =
    alerta.coberturaDias !== null && alerta.coberturaDias >= 365
      ? `${(alerta.coberturaDias / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos`
      : cobertura(alerta.coberturaDias);

  return (
    <li className={`relative grid scroll-mt-16 items-start gap-x-10 gap-y-4 border-b border-borda py-4 pr-5 pl-6 last:border-b-0 md:grid-cols-2 ${COLUNAS_TRADE}`}>
      <span aria-hidden className="absolute top-4 bottom-4 left-0 w-1" style={{ background: corTom(tom) }} />

      {/* 1. Produto e dinheiro parado */}
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className={`line-clamp-2 ${T1}`} title={p.nome}>
          {p.nome}
        </h3>
        <p className={T2}>
          {NOMES_ESTOQUE[p.estoque]}, {inteiro(p.quantidade)} un
          {alerta.gravidade !== gravidadeGrupo && (
            <>
              {" "}
              <Tag tom={tom}>{NOME_GRAVIDADE[alerta.gravidade]}</Tag>
            </>
          )}
        </p>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5">
          <Numero rotulo="Valor parado" valor={moedaCurta(alerta.valorParado)} />
          <Numero rotulo="Cobertura" valor={coberturaTexto} />
          <Numero
            rotulo={alerta.custoFinanceiro === null ? "Custo financeiro / mês" : "Custo financeiro"}
            valor={moedaCurta(alerta.custoFinanceiro ?? alerta.custoFinanceiroMes)}
            cor="var(--serio)"
          />
          <Numero
            rotulo="Margem"
            valor={porcentagem(alerta.margemAtual)}
            cor={alerta.margemAtual < regras.margemMinima ? "var(--critico)" : undefined}
          />
        </dl>
      </div>

      {/* 2. Como está vendendo */}
      <div className="flex min-w-0 flex-col gap-1">
        <p className={T1} style={{ color: "var(--critico)" }}>
          {alerta.problema}
        </p>
        <p className={`num ${T2}`}>
          {inteiro(agora)} un nas últimas 4 semanas
          {variacao !== null &&
            (antes < BASE_VENDA_MINIMA
              ? `, contra ${inteiro(antes)} antes (venda fraca)`
              : `, contra ${inteiro(antes)} antes (${variacao > 0 ? "+" : ""}${porcentagem(variacao)})`)}
        </p>
        <div className="mt-3">
          <LinhaVendas valores={v} alerta={alerta.gravidade === "critico" || (variacao !== null && variacao < 0)} />
        </div>
      </div>

      {/* 3. O que fazer */}
      <div className="flex min-w-0 flex-col gap-1 md:col-span-2 xl:col-span-1">
        <p className={T1}>{alerta.acao}</p>
        <p className={`line-clamp-2 ${T2}`} title={alerta.risco}>
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>{NOME_RISCO[alerta.nivelRisco]}</Tag> {alerta.risco}
        </p>
        <p className={`num mt-3 ${T2}`}>
          {limite.desconto > 0 ? (
            <>
              Desconto até <span className="text-texto">{porcentagem(limite.desconto)}</span>, preço mínimo{" "}
              <span className="text-texto">{moeda(limite.precoMinimo)}</span>
            </>
          ) : (
            <span style={{ color: "var(--critico)" }}>Sem espaço para desconto</span>
          )}
        </p>
      </div>

      <div className="flex md:col-span-2 md:justify-end xl:col-span-1">
        <BotaoConcluir
          titulo={p.nome}
          compacto
          onConfirmar={onConcluir}
          exemploTexto="Ex.: promoção lançada na loja"
        />
      </div>
    </li>
  );
}
