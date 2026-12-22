"use client";
import { dataCurta, inteiro, moeda, quantidade, somarDias, unidade } from "@/lib/formato";
import { NOMES_ESTOQUE, type AlertaCompra, type Urgencia } from "@/lib/tipos";
import { BotaoConcluir, Tag, corTom, type Tom } from "../ui";

const TOM_URGENCIA: Record<Urgencia, Tom> = {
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

/** Colunas da lista (cabeçalho e linhas usam as mesmas). */
export const COLUNAS_COMPRA =
  "lg:grid-cols-[minmax(0,1fr)_88px_88px_112px_148px_124px_112px]";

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

export function LinhaCompra({ alerta, onConcluir }: { alerta: AlertaCompra; onConcluir: (texto: string) => void }) {
  const { item, urgencia } = alerta;
  const tom = TOM_URGENCIA[urgencia];
  const minimo = resumoMinimo(alerta);
  const ajustado = alerta.quantidadePedido !== alerta.quantidadeSugerida;

  return (
    <li className={`relative grid grid-cols-2 items-center gap-x-4 gap-y-3 border-b border-borda py-4 pl-4 sm:grid-cols-3 lg:gap-y-0 lg:py-3 lg:pl-5 ${COLUNAS_COMPRA}`}>
      <span aria-hidden className="absolute top-3 bottom-3 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="col-span-2 flex min-w-0 flex-col gap-0.5 sm:col-span-3 lg:col-span-1">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="truncate text-base font-medium" title={item.nome}>{item.nome}</h2>
          <Tag tom={tom}>{NOME_URGENCIA[urgencia]}</Tag>
        </div>
        <p className="truncate text-[13px] text-texto-2" title={minimo ?? undefined}>
          {item.fornecedor.nome}
          {minimo && <span className="text-texto-2"> · {minimo}</span>}
        </p>
      </div>

      <Dado rotulo="Acaba em" valor={`${alerta.diasAteAcabar} dias`} />
      <Dado rotulo="Entrega" valor={`${item.fornecedor.prazoEntregaDias} dias`} />
      <Dado rotulo="Em estoque" valor={quantidade(item.quantidade, item.unidade)} />
      <div className="lg:text-left">
        <p className="text-[13px] text-texto-2 lg:hidden">Prazo</p>
        <p className="text-sm font-medium leading-tight" style={{ color: corTom(tom) }}>
          {prazoCompra(alerta.diasAteComprar)}
        </p>
      </div>
      <div className="lg:text-right" title={ajustado ? `Necessidade: ${quantidade(alerta.quantidadeSugerida, item.unidade)}` : undefined}>
        <p className="text-[13px] text-texto-2 lg:hidden">Pedir</p>
        {alerta.quantidadePedido > 0 ? (
          <p className="numero-grande num text-2xl">
            {inteiro(alerta.quantidadePedido)}
            <span className="ml-1 text-sm font-normal text-texto-2">{unidade(alerta.quantidadePedido, item.unidade)}</span>
          </p>
        ) : (
          <p className="text-sm text-texto-2" title="O estoque atual já cobre o período; só acompanhar">Ainda não</p>
        )}
        {ajustado && <p className="text-[13px] leading-tight text-texto-2">precisa {inteiro(alerta.quantidadeSugerida)}</p>}
      </div>
      <div className="col-span-2 flex sm:col-span-1 lg:justify-end">
        <BotaoConcluir
          titulo={item.nome}
          primario={urgencia === "urgente"}
          onConfirmar={onConcluir}
          exemploTexto={`Ex.: pedido de ${quantidade(alerta.quantidadePedido, item.unidade)} feito na ${item.fornecedor.nome}`}
        />
      </div>
    </li>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <p className="text-[13px] text-texto-2 lg:hidden">{rotulo}</p>
      <p className="num text-sm font-medium">{valor}</p>
    </div>
  );
}
