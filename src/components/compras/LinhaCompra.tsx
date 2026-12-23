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
export function LinhaCompra({ alerta, onConcluir }: { alerta: AlertaCompra; onConcluir: (texto: string) => void }) {
  const { item, urgencia } = alerta;
  const tom = TOM_URGENCIA[urgencia];
  const minimo = resumoMinimo(alerta);
  const ajustado = alerta.quantidadePedido !== alerta.quantidadeSugerida;
  const detalhe = `${item.fornecedor.nome} · ${quantidade(item.quantidade, item.unidade)} em estoque · entrega ${item.fornecedor.prazoEntregaDias} dias`;

  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-borda py-3 pr-3 pl-4 last:border-b-0">
      <span aria-hidden className="absolute top-3 bottom-3 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 className="truncate text-[15px] font-medium" title={item.nome}>{item.nome}</h3>
          <Tag tom={tom}>{NOME_URGENCIA[urgencia]}</Tag>
        </div>
        <p className="truncate text-[13px] text-texto-2" title={detalhe}>{detalhe}</p>
        {minimo && <p className="truncate text-[13px] text-texto-2" title={minimo}>{minimo}</p>}
        <p className="mt-1 text-sm">
          <span className="num font-medium">Acaba em {alerta.diasAteAcabar} dias</span>
          <span className="text-texto-2"> · </span>
          <span className="font-medium" style={{ color: corTom(tom) }}>{prazoCompra(alerta.diasAteComprar)}</span>
        </p>
      </div>

      <div className="flex flex-col items-end justify-between gap-2">
        <div className="text-right" title={ajustado ? `Necessidade: ${quantidade(alerta.quantidadeSugerida, item.unidade)}` : undefined}>
          {alerta.quantidadePedido > 0 ? (
            <p className="numero-grande num text-xl leading-tight">
              {inteiro(alerta.quantidadePedido)}
              <span className="ml-1 text-[13px] font-normal text-texto-2">{unidade(alerta.quantidadePedido, item.unidade)}</span>
            </p>
          ) : (
            <p className="text-sm text-texto-2" title="O estoque atual já cobre o período; só acompanhar">Ainda não</p>
          )}
          <p className="text-[12px] leading-tight text-texto-2">{ajustado ? `pedir · precisa ${inteiro(alerta.quantidadeSugerida)}` : "pedir"}</p>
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
