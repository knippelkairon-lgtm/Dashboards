"use client";
import { cobertura, inteiro, moeda, moedaCurta, numero, porcentagem } from "@/lib/formato";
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
export const COLUNAS_TRADE = "xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1.35fr)_auto]";

const soma = (v: number[]) => v.reduce((s, x) => s + x, 0);

/** Até quanto dá para descontar sem furar a margem mínima nem o desconto máximo. */
function limiteDesconto(a: AlertaTrade) {
  const { custoUnitario: custo, precoVenda: preco } = a.produto;
  const precoMinimoMargem = custo / (1 - REGRAS_PADRAO.margemMinima);
  const pelaMargem = preco > 0 ? 1 - precoMinimoMargem / preco : 0;
  const desconto = Math.max(0, Math.min(REGRAS_PADRAO.descontoMaximo, pelaMargem));
  return { desconto, precoMinimo: preco * (1 - desconto), travadoPelaMargem: pelaMargem < REGRAS_PADRAO.descontoMaximo };
}

/** Vendas das últimas 8 semanas em barras, com o número de cada semana. */
function BarrasVendas({ valores }: { valores: number[] }) {
  const maior = Math.max(1, ...valores);
  return (
    <div className="flex h-[96px] items-end gap-1" role="img" aria-label={`Vendas por semana: ${valores.join(", ")}`}>
      {valores.map((v, i) => {
        const recente = i >= valores.length - 4;
        const ultima = i === valores.length - 1;
        return (
          <div key={i} className="flex flex-1 flex-col items-center justify-end gap-0.5">
            <span className={`num text-[13px] 2xl:text-sm ${ultima ? "font-medium text-texto" : "text-texto-2"}`}>{inteiro(v)}</span>
            <span
              className="block w-full max-w-8"
              style={{
                height: `${Math.max(2, (v / maior) * 66)}px`,
                background: ultima ? "var(--critico)" : recente ? "var(--texto-2)" : "var(--borda-forte)",
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

function Numero({ rotulo, valor, tom }: { rotulo: string; valor: string; tom?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-texto-2 2xl:text-sm">{rotulo}</dt>
      <dd className={`num numero-grande truncate text-lg 2xl:text-xl ${tom ?? ""}`}>{valor}</dd>
    </div>
  );
}

/** Um produto da categoria: números do problema, vendas semana a semana e o que fazer. */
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
  const margemBaixa = alerta.margemAtual < REGRAS_PADRAO.margemMinima;

  return (
    <li className={`relative grid gap-x-8 gap-y-4 border-b border-borda py-6 pr-5 pl-6 last:border-b-0 md:grid-cols-2 xl:items-start ${COLUNAS_TRADE}`}>
      <span aria-hidden className="absolute top-6 bottom-6 left-0 w-1" style={{ background: corTom(tom) }} />

      {/* Produto e números do problema */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 className="text-xl font-medium leading-snug 2xl:text-2xl">{p.nome}</h3>
          {alerta.gravidade !== gravidadeGrupo && <Tag tom={tom}>{NOME_GRAVIDADE[alerta.gravidade]}</Tag>}
        </div>
        <p className="num mt-0.5 text-[15px] text-texto-2">
          {NOMES_ESTOQUE[p.estoque]}, custo {moeda(p.custoUnitario)}, preço {moeda(p.precoVenda)}
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-x-5 gap-y-3">
          <Numero rotulo="Em estoque" valor={`${inteiro(p.quantidade)} un`} />
          <Numero rotulo="Valor parado" valor={moedaCurta(alerta.valorParado)} />
          <Numero rotulo="Vale na venda" valor={moedaCurta(p.quantidade * p.precoVenda)} />
          <Numero
            rotulo="Cobertura"
            valor={
              alerta.coberturaDias !== null && alerta.coberturaDias >= 365
                ? `${(alerta.coberturaDias / 365).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} anos`
                : cobertura(alerta.coberturaDias)
            }
          />
          <Numero
            rotulo={alerta.custoFinanceiro === null ? "Custo / 30 dias" : "Custo financeiro"}
            valor={moedaCurta(alerta.custoFinanceiro ?? alerta.custoFinanceiroMes)}
            tom="text-serio"
          />
          <Numero rotulo="Margem atual" valor={porcentagem(alerta.margemAtual)} tom={margemBaixa ? "text-critico" : undefined} />
        </dl>
      </div>

      {/* Vendas semana a semana */}
      <div className="min-w-0">
        <BarrasVendas valores={v} />
        <div className="mt-1 flex justify-between text-[13px] text-texto-2">
          <span>8 semanas atrás</span>
          <span>esta semana</span>
        </div>
        <p className="mt-2 text-lg font-medium 2xl:text-xl" style={{ color: corTom("critico") }}>
          {alerta.problema}
        </p>
        <p className="num text-[15px] text-texto-2">
          Últimas 4 semanas: {inteiro(agora)} un{variacao !== null && `, antes ${inteiro(antes)} un (${variacao > 0 ? "+" : ""}${porcentagem(variacao)})`}
        </p>
        <p className="num text-[15px] text-texto-2">
          {alerta.vendaDiaria > 0 ? `Vende ${numero(alerta.vendaDiaria)} por dia` : "Sem venda nas últimas 4 semanas"}
          {p.diasSemVenda > 0 && `, ${p.diasSemVenda} dias sem vender`}
        </p>
      </div>

      {/* O que fazer */}
      <div className="min-w-0 md:col-span-2 xl:col-span-1">
        <p className="text-lg font-medium leading-snug 2xl:text-xl">{alerta.acao}</p>
        <p className="mt-2 text-[15px] text-texto-2">
          <Tag tom={TOM_RISCO[alerta.nivelRisco]}>{NOME_RISCO[alerta.nivelRisco]}</Tag> {alerta.risco}
        </p>
        <p className="num mt-2.5 border-t border-borda pt-2.5 text-[15px] text-texto-2">
          {limite.desconto > 0 ? (
            <>
              Desconto possível: até <span className="text-texto">{porcentagem(limite.desconto)}</span> (preço mínimo{" "}
              <span className="text-texto">{moeda(limite.precoMinimo)}</span>
              {limite.travadoPelaMargem ? ", limitado pela margem mínima" : ""})
            </>
          ) : (
            <span className="text-critico">Sem espaço para desconto: a margem já está no mínimo</span>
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
