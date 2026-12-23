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
  return `Até ${dataCurta(somarDias(dias))}`;
}

/** Colunas da lista dentro de cada quadro (cabeçalho e linhas usam as mesmas). */
export const COLUNAS_COMPRA = "sm:grid-cols-[minmax(0,1fr)_72px_124px_88px_auto]";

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

/** Uma linha compacta dentro do quadro do estoque. */
export function LinhaCompra({ alerta, onConcluir }: { alerta: AlertaCompra; onConcluir: (texto: string) => void }) {
  const { item, urgencia } = alerta;
  const tom = TOM_URGENCIA[urgencia];
  const minimo = resumoMinimo(alerta);
  const ajustado = alerta.quantidadePedido !== alerta.quantidadeSugerida;
  const detalhe = [
    item.fornecedor.nome,
    `${quantidade(item.quantidade, item.unidade)} em estoque`,
    `entrega ${item.fornecedor.prazoEntregaDias} dias`,
  ].join(" · ");

  return (
    <li className={`relative grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b sm:gap-y-0 border-borda py-2 pr-3 pl-4 last:border-b-0 ${COLUNAS_COMPRA}`}>
      <span aria-hidden className="absolute top-2.5 bottom-2.5 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="col-span-2 min-w-0 sm:col-span-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 className="truncate text-[15px] font-medium" title={item.nome}>{item.nome}</h3>
          <Tag tom={tom}>{NOME_URGENCIA[urgencia]}</Tag>
        </div>
        <p className="truncate text-[13px] text-texto-2" title={minimo ? `${detalhe}\n${minimo}` : detalhe}>
          {detalhe}
        </p>
        {minimo && (
          <p className="truncate text-[13px] text-texto-2" title={minimo}>
            {minimo}
          </p>
        )}
      </div>

      <p className="num text-sm font-medium"><span className="text-texto-2 font-normal sm:hidden">Acaba em </span>{alerta.diasAteAcabar} dias</p>
      <p className="whitespace-nowrap text-sm font-medium leading-tight" style={{ color: corTom(tom) }}>
        {prazoCompra(alerta.diasAteComprar)}
      </p>
      <div className="sm:text-right" title={ajustado ? `Necessidade: ${quantidade(alerta.quantidadeSugerida, item.unidade)}` : undefined}>
        {alerta.quantidadePedido > 0 ? (
          <p className="numero-grande num text-xl leading-tight">
            {inteiro(alerta.quantidadePedido)}
            <span className="ml-1 text-[13px] font-normal text-texto-2">{unidade(alerta.quantidadePedido, item.unidade)}</span>
          </p>
        ) : (
          <p className="text-sm text-texto-2" title="O estoque atual já cobre o período; só acompanhar">Ainda não</p>
        )}
        {ajustado && <p className="text-[13px] leading-tight text-texto-2">precisa {inteiro(alerta.quantidadeSugerida)}</p>}
      </div>
      <div className="flex justify-end">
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
