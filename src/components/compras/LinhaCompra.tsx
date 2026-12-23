"use client";
import { dataCurta, inteiro, moeda, quantidade, somarDias, unidade } from "@/lib/formato";
import { NOMES_ESTOQUE, type AlertaCompra, type Urgencia } from "@/lib/tipos";
import { BotaoConcluir, Tag, corTom, type Tom } from "../ui";

export const TOM_URGENCIA: Record<Urgencia, Tom> = {
  urgente: "critico",
  atencao: "serio",
  monitorar: "aviso",
};

const NOME_URGENCIA: Record<Urgencia, string> = {
  urgente: "Urgente",
  atencao: "Atenção",
  monitorar: "Monitorar",
};

function prazoCompra(dias: number): string {
  if (dias < 0) return `Atrasado ${Math.abs(dias)} ${Math.abs(dias) === 1 ? "dia" : "dias"}`;
  if (dias === 0) return "Comprar hoje";
  return `Comprar até ${dataCurta(somarDias(dias))}`;
}

/** Resumo do pedido mínimo em uma linha. */
function resumoMinimo(alerta: AlertaCompra): string | null {
  const pm = alerta.pedidoMinimo;
  if (!pm) return null;
  const un = alerta.item.unidade;
  if (pm.fechaMinimo) {
    const juntar = pm.agrupar
      .map((g) => `${inteiro(g.quantidade)} ${g.nome}${g.estoque !== alerta.item.estoque ? ` (${NOMES_ESTOQUE[g.estoque]})` : ""}`)
      .join("; ");
    return `Mínimo ${quantidade(pm.minimo, un)}: juntar ${juntar}`;
  }
  return `Mínimo ${quantidade(pm.minimo, un)}: sobram ${quantidade(pm.sobraUnidades, un)} (${inteiro(pm.diasCobertura)} dias, ${moeda(pm.valorParado)} parados)`;
}

/** Um item dentro da coluna do estoque: informações à esquerda, quanto pedir e o botão à direita. */
/** Muito urgente: já passou do dia de comprar (vai faltar antes da entrega chegar). */
export function ehCritico(a: AlertaCompra): boolean {
  return a.urgencia === "urgente" && a.diasAteComprar <= 0;
}

export function LinhaCompra({ alerta, onConcluir }: { alerta: AlertaCompra; onConcluir: (texto: string) => void }) {
  const critico = ehCritico(alerta);
  const { item, urgencia } = alerta;
  const tom = TOM_URGENCIA[urgencia];
  const minimo = resumoMinimo(alerta);
  const ajustado = alerta.quantidadePedido !== alerta.quantidadeSugerida;
  const detalhe = `${item.fornecedor.nome} · ${quantidade(item.quantidade, item.unidade)} em estoque · entrega ${item.fornecedor.prazoEntregaDias} dias`;

  return (
    <li
      id={`alerta-${alerta.id}`}
      className={`relative flex scroll-mt-24 flex-col gap-0.5 border-b border-borda py-3 pr-3 pl-4 last:border-b-0 ${critico ? "bg-critico/[0.07]" : ""}`}
    >
      <span aria-hidden className="absolute top-3 bottom-3 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h3 className="min-w-0 truncate text-[15px] font-medium" title={item.nome}>{item.nome}</h3>
        <Tag tom={tom}>{NOME_URGENCIA[urgencia]}</Tag>
      </div>
      <p className="truncate text-[13px] text-texto-2" title={detalhe}>{detalhe}</p>
      {minimo && <p className="truncate text-[13px] text-texto-2" title={minimo}>{minimo}</p>}
      <p className="text-sm">
        <span className="num font-medium">Acaba em {alerta.diasAteAcabar} dias</span>
        <span className="text-texto-2"> · </span>
        <span className="font-medium" style={{ color: corTom(tom) }}>{prazoCompra(alerta.diasAteComprar)}</span>
      </p>

      <div className="mt-1.5 flex items-center justify-between gap-3">
        <div className="min-w-0" title={ajustado ? `Necessidade: ${quantidade(alerta.quantidadeSugerida, item.unidade)}` : undefined}>
          {alerta.quantidadePedido > 0 ? (
            <p className="num leading-tight">
              <span className="text-[13px] text-texto-2">Pedir </span>
              <span className="numero-grande text-xl">{inteiro(alerta.quantidadePedido)}</span>
              <span className="ml-1 text-[13px] text-texto-2">{unidade(alerta.quantidadePedido, item.unidade)}</span>
            </p>
          ) : (
            <p className="text-sm text-texto-2" title="O estoque atual já cobre o período; só acompanhar">Ainda não precisa pedir</p>
          )}
          {ajustado && <p className="text-[12px] leading-tight text-texto-2">precisa {inteiro(alerta.quantidadeSugerida)}, mínimo do fornecedor</p>}
        </div>
        <BotaoConcluir
          titulo={item.nome}
          primario={urgencia === "urgente"}
          compacto
          onConfirmar={onConcluir}
          exemploTexto={`Ex.: pedido de ${quantidade(alerta.quantidadePedido, item.unidade)} feito na ${item.fornecedor.nome}`}
        />
      </div>
    </li>
  );
}
