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

/** Vendas das últimas 8 semanas: barras simples, a semana atual em vermelho. */
function BarrasVendas({ valores }: { valores: number[] }) {
  const maior = Math.max(1, ...valores);
  return (
    <div>
      <div className="flex h-12 items-end gap-1" role="img" aria-label={`Vendas por semana: ${valores.join(", ")}`}>
        {valores.map((v, i) => (
          <span
            key={i}
            title={`${inteiro(v)} un`}
            className="block flex-1"
            style={{
              height: `${Math.max(3, (v / maior) * 100)}%`,
              background: i === valores.length - 1 ? "var(--critico)" : "var(--borda-forte)",
            }}
          />
        ))}
      </div>
      <div className={`mt-1 flex justify-between ${T3}`}>
        <span>8 semanas atrás</span>
        <span>esta semana</span>
      </div>
    </div>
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
    <li className={`relative grid gap-x-10 gap-y-5 border-b border-borda py-6 pr-5 pl-6 last:border-b-0 md:grid-cols-2 ${COLUNAS_TRADE}`}>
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
          primario={alerta.gravidade === "critico"}
          onConfirmar={onConcluir}
          exemploTexto="Ex.: promoção lançada na loja"
        />
      </div>
    </li>
  );
}
