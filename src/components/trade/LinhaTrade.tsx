"use client";
import { cobertura, inteiro, moeda, moedaCurta, porcentagem } from "@/lib/formato";
import { REGRAS_PADRAO } from "@/lib/regras";
import { NOMES_ESTOQUE, type AlertaTrade, type Gravidade } from "@/lib/tipos";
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
const T1 = "text-xl leading-tight font-medium";
const T2 = "text-base leading-snug text-texto-2";
const T3 = "text-sm text-texto-2";

const soma = (v: number[]) => v.reduce((s, x) => s + x, 0);

/** Até quanto dá para descontar sem furar a margem mínima nem o desconto máximo. */
function limiteDesconto(a: AlertaTrade) {
  const { custoUnitario: custo, precoVenda: preco } = a.produto;
  const pelaMargem = preco > 0 ? 1 - custo / (1 - REGRAS_PADRAO.margemMinima) / preco : 0;
  const desconto = Math.max(0, Math.min(REGRAS_PADRAO.descontoMaximo, pelaMargem));
  return { desconto, precoMinimo: preco * (1 - desconto) };
}

/**
 * Vendas das últimas 8 semanas: barras com cantos arredondados presas na base, as 4 semanas
 * anteriores em tom apagado e as 4 últimas mais fortes (a atual em vermelho), com duas linhas de
 * referência: média das 4 anteriores (tracejada) e média das 4 últimas (contínua). Passe o mouse
 * numa barra para ver a semana e o número.
 */
function BarrasVendas({ valores }: { valores: number[] }) {
  const n = valores.length;
  const metade = Math.floor(n / 2);
  const mediaAntes = soma(valores.slice(0, metade)) / Math.max(1, metade);
  const mediaAgora = soma(valores.slice(metade)) / Math.max(1, n - metade);
  const maior = Math.max(1, ...valores, mediaAntes) * 1.08;
  const alt = (v: number) => `${(v / maior) * 100}%`;
  const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const semana = (i: number) => {
    const atras = n - 1 - i;
    return atras === 0 ? "Esta semana" : atras === 1 ? "Semana passada" : `Há ${atras} semanas`;
  };

  return (
    <figure className="m-0">
      <div className="relative h-20" role="img" aria-label={`Vendas por semana, da mais antiga para a atual: ${valores.join(", ")} unidades`}>
        {/* grade recessiva: só a base */}
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-borda-forte" />
        {/* separação antes / últimas 4 */}
        <span aria-hidden className="absolute top-0 bottom-0 w-px bg-borda" style={{ left: `${(metade / n) * 100}%` }} />

        <div className="absolute inset-0 grid items-end gap-[2px]" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {valores.map((v, i) => {
            const atual = i === n - 1;
            const recente = i >= metade;
            return (
              <div key={i} className="group relative flex h-full items-end justify-center">
                <span
                  className="block w-full max-w-7 rounded-t-[4px] transition-opacity group-hover:opacity-80"
                  style={{
                    height: v > 0 ? alt(v) : "2px",
                    background: atual ? "var(--critico)" : recente ? "var(--texto-2)" : "var(--borda-forte)",
                  }}
                />
                {/* dica ao passar o mouse */}
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded border border-borda-forte bg-fundo px-2 py-1 text-sm shadow-lg group-hover:block">
                  <span className="text-texto-2">{semana(i)}: </span>
                  <span className="num font-medium">{inteiro(v)} un</span>
                </span>
              </div>
            );
          })}
        </div>

        {/* média das 4 semanas anteriores (tracejada, atravessa tudo) */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-texto-2/70"
          style={{ bottom: alt(mediaAntes) }}
        />
        {/* média das 4 últimas (contínua, só sobre elas) */}
        <span
          aria-hidden
          className="pointer-events-none absolute right-0 border-t-2 border-texto"
          style={{ bottom: alt(mediaAgora), left: `${(metade / n) * 100}%` }}
        />
      </div>

      <div className={`mt-1 grid grid-cols-2 ${T3}`}>
        <span>4 semanas antes</span>
        <span className="pl-2">Últimas 4</span>
      </div>
      <figcaption className={`mt-1 flex flex-wrap gap-x-4 gap-y-0.5 ${T3}`}>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-2 border-dashed border-texto-2/70" />
          média antes <span className="num text-texto">{fmt(mediaAntes)}</span>/sem
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-2 border-texto" />
          agora <span className="num text-texto">{fmt(mediaAgora)}</span>/sem
        </span>
      </figcaption>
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
}: {
  alerta: AlertaTrade;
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
  const limite = limiteDesconto(alerta);
  const coberturaTexto =
    alerta.coberturaDias !== null && alerta.coberturaDias >= 365
      ? `${(alerta.coberturaDias / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos`
      : cobertura(alerta.coberturaDias);

  return (
    <li className={`relative grid items-start gap-x-10 gap-y-5 border-b border-borda py-6 pr-5 pl-6 last:border-b-0 md:grid-cols-2 ${COLUNAS_TRADE}`}>
      <span aria-hidden className="absolute top-6 bottom-6 left-0 w-1" style={{ background: corTom(tom) }} />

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
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">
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
            cor={alerta.margemAtual < REGRAS_PADRAO.margemMinima ? "var(--critico)" : undefined}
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
          {variacao !== null && `, contra ${inteiro(antes)} antes (${variacao > 0 ? "+" : ""}${porcentagem(variacao)})`}
        </p>
        <div className="mt-3">
          <BarrasVendas valores={v} />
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
