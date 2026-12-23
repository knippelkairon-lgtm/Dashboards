"use client";
import { dataCurta, inteiro, moeda, quantidade, somarDias, unidade } from "@/lib/formato";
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
  const detalhe = `${item.fornecedor.nome} · entrega em ${item.fornecedor.prazoEntregaDias} dias`;
  const dica = `${NOME_URGENCIA[urgencia]}. ${quantidade(item.quantidade, item.unidade)} em estoque.`;

  return (
    <li
      id={`alerta-${alerta.id}`}
      title={dica}
      className="relative flex scroll-mt-24 flex-col gap-0.5 border-b border-borda py-3 pr-3 pl-4 last:border-b-0"
    >
      <span aria-hidden className="absolute top-3 bottom-3 left-0 w-[3px]" style={{ background: corTom(tom) }} />
      <span className="sr-only">{NOME_URGENCIA[urgencia]}.</span>

      <h3 className="truncate text-[15px] font-medium" title={item.nome}>{item.nome}</h3>
      <p className="truncate text-[13px] text-texto-2">{detalhe}</p>
      {minimo && <p className="truncate text-[13px] text-texto-2" title={minimo}>{minimo}</p>}

      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm">
            <span className="font-medium" style={{ color: critico || urgencia !== "monitorar" ? corTom(tom) : undefined }}>
              {prazoCompra(alerta.diasAteComprar)}
            </span>
            <span className="num text-texto-2">, acaba em {alerta.diasAteAcabar} dias</span>
          </p>
          <p className="num leading-tight" title={ajustado ? `Necessidade: ${quantidade(alerta.quantidadeSugerida, item.unidade)}; o fornecedor tem pedido mínimo` : undefined}>
            {alerta.quantidadePedido > 0 ? (
              <>
                <span className="text-[13px] text-texto-2">Pedir </span>
                <span className="numero-grande text-xl">{inteiro(alerta.quantidadePedido)}</span>
                <span className="ml-1 text-[13px] text-texto-2">{unidade(alerta.quantidadePedido, item.unidade)}</span>
                {ajustado && <span className="text-[12px] text-texto-2"> (precisa {inteiro(alerta.quantidadeSugerida)})</span>}
              </>
            ) : (
              <span className="text-sm text-texto-2">Ainda não precisa pedir</span>
            )}
          </p>
        </div>
        <BotaoConcluir
          titulo={item.nome}
          compacto
          onConfirmar={onConcluir}
          exemploTexto={`Ex.: pedido de ${quantidade(alerta.quantidadePedido, item.unidade)} feito na ${item.fornecedor.nome}`}
        />
      </div>
    </li>
  );
}
