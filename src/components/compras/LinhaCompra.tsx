"use client";
import { inteiro, moeda, quantidade, unidade } from "@/lib/formato";
import { NOMES_ESTOQUE, type AlertaCompra, type Urgencia } from "@/lib/tipos";
import { BotaoConcluir, corTom, type Tom } from "../ui";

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

/** Quão perto da ruptura, numa frase curta. */
function statusEstoque(alerta: AlertaCompra): string {
  if (alerta.item.quantidade <= 0) return "Sem estoque";
  const d = alerta.diasAteAcabar;
  return `Acaba em ${d} ${d === 1 ? "dia" : "dias"}`;
}

/** Só quando o pedido mínimo obriga a juntar com outros itens (aí vale avisar). */
function juntarMinimo(alerta: AlertaCompra): string | null {
  const pm = alerta.pedidoMinimo;
  if (!pm || !pm.fechaMinimo) return null;
  const juntar = pm.agrupar
    .map((g) => `${inteiro(g.quantidade)} ${g.nome}${g.estoque !== alerta.item.estoque ? ` (${NOMES_ESTOQUE[g.estoque]})` : ""}`)
    .join("; ");
  return `Mínimo ${quantidade(pm.minimo, alerta.item.unidade)}: juntar ${juntar}`;
}

/** Muito urgente: já passou do dia de comprar (vai faltar antes da entrega chegar). */
export function ehCritico(a: AlertaCompra): boolean {
  return a.urgencia === "urgente" && a.diasAteComprar <= 0;
}

/**
 * Um item na coluna do estoque. Duas linhas alinhadas:
 *   nome .......... quando acaba
 *   fornecedor .... quanto pedir + Concluir
 */
export function LinhaCompra({ alerta, onConcluir }: { alerta: AlertaCompra; onConcluir: (texto: string) => void }) {
  const { item, urgencia } = alerta;
  const tom = TOM_URGENCIA[urgencia];
  const juntar = juntarMinimo(alerta);
  const ajustado = alerta.quantidadePedido !== alerta.quantidadeSugerida;
  const valorParado = item.quantidade * item.custoUnitario;
  const dica = `${NOME_URGENCIA[urgencia]}. ${quantidade(item.quantidade, item.unidade)} em estoque${valorParado > 0 ? `, ${moeda(valorParado)} parados` : ""}.`;

  return (
    <li
      id={`alerta-${alerta.id}`}
      title={dica}
      className="relative flex scroll-mt-24 items-center gap-3 border-b border-borda py-2.5 pr-3 pl-4 last:border-b-0"
    >
      <span aria-hidden className="absolute top-2.5 bottom-2.5 left-0 w-[3px]" style={{ background: corTom(tom) }} />
      <span className="sr-only">{NOME_URGENCIA[urgencia]}.</span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="truncate text-[15px] font-medium" title={item.nome}>{item.nome}</h3>
          <span
            className="num shrink-0 text-[13px] font-medium"
            style={{ color: urgencia === "monitorar" ? "var(--texto-2)" : corTom(tom) }}
          >
            {statusEstoque(alerta)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3 text-[13px]">
          <span className="truncate text-texto-2" title={item.fornecedor.nome}>{item.fornecedor.nome}</span>
          {alerta.quantidadePedido > 0 ? (
            <span
              className="num shrink-0 text-texto-2"
              title={ajustado ? `Necessidade: ${quantidade(alerta.quantidadeSugerida, item.unidade)}; o fornecedor tem pedido mínimo` : undefined}
            >
              Pedir <span className="text-[15px] font-semibold text-texto">{inteiro(alerta.quantidadePedido)}</span>{" "}
              {unidade(alerta.quantidadePedido, item.unidade)}
              {ajustado && <span className="text-[12px]"> (precisa {inteiro(alerta.quantidadeSugerida)})</span>}
            </span>
          ) : (
            <span className="shrink-0 text-texto-2">Ainda não precisa</span>
          )}
        </div>
        {juntar && <p className="truncate text-[12px] text-texto-2" title={juntar}>{juntar}</p>}
      </div>

      <BotaoConcluir
        titulo={item.nome}
        compacto
        onConfirmar={onConcluir}
        exemploTexto={`Ex.: pedido de ${quantidade(alerta.quantidadePedido, item.unidade)} feito na ${item.fornecedor.nome}`}
      />
    </li>
  );
}
