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
  if (dias < 0) return `Prazo de compra passou há ${Math.abs(dias)} ${Math.abs(dias) === 1 ? "dia" : "dias"}`;
  if (dias === 0) return "Comprar hoje";
  return `Comprar até ${dataCurta(somarDias(dias))}`;
}

export function LinhaCompra({ alerta, onConcluir }: { alerta: AlertaCompra; onConcluir: (texto: string) => void }) {
  const { item, urgencia } = alerta;
  const tom = TOM_URGENCIA[urgencia];
  const pm = alerta.pedidoMinimo;

  return (
    <li className="relative grid grid-cols-1 gap-4 border-b border-borda py-5 pl-4 sm:pl-5 md:grid-cols-[minmax(0,1fr)_180px] md:items-start">
      <span aria-hidden className="absolute top-5 bottom-5 left-0 w-[3px]" style={{ background: corTom(tom) }} />

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-lg font-medium">{item.nome}</h2>
          <Tag tom={tom}>{NOME_URGENCIA[urgencia]}</Tag>
        </div>
        <p className="text-sm text-texto-2">
          Fornecedor {item.fornecedor.nome}
        </p>

        <dl className="num mt-2 grid max-w-xl grid-cols-3 gap-3 text-sm sm:gap-4">
          <div>
            <dt className="text-[13px] text-texto-2">Acaba em</dt>
            <dd className="text-base font-medium">{alerta.diasAteAcabar} dias</dd>
          </div>
          <div>
            <dt className="text-[13px] text-texto-2">Entrega do fornecedor</dt>
            <dd className="text-base font-medium">{item.fornecedor.prazoEntregaDias} dias</dd>
          </div>
          <div>
            <dt className="text-[13px] text-texto-2">Em estoque</dt>
            <dd className="text-base font-medium">{quantidade(item.quantidade, item.unidade)}</dd>
          </div>
        </dl>

        <p className="mt-1 text-sm font-medium" style={{ color: corTom(tom) }}>
          {prazoCompra(alerta.diasAteComprar)}
        </p>

        {pm && (
          <div className="mt-2 max-w-2xl border-l border-borda pl-4 text-sm">
            <p>
              Pedido mínimo do fornecedor: {quantidade(pm.minimo, item.unidade)}. Faltam {quantidade(alerta.quantidadeSugerida, item.unidade)}.
            </p>
            {pm.fechaMinimo ? (
              <p className="mt-0.5 text-texto-2">
                Para fechar o mínimo, peça {quantidade(alerta.quantidadePedido, item.unidade)} e junte no mesmo pedido:{" "}
                {pm.agrupar.map((g, i) => (
                  <span key={g.codigo} className="text-texto">
                    {i > 0 && "; "}
                    {inteiro(g.quantidade)} de {g.nome}
                    {g.estoque !== item.estoque && ` (estoque de ${NOMES_ESTOQUE[g.estoque]})`}, que acaba em {g.diasAteAcabar} dias
                  </span>
                ))}
                .
              </p>
            ) : (
              <p className="mt-0.5 text-texto-2">
                Nada deste fornecedor para juntar. Comprando o mínimo, sobram{" "}
                <span className="text-texto">{quantidade(pm.sobraUnidades, item.unidade)}</span>{" "}
                ({inteiro(pm.diasCobertura)} dias de estoque) e{" "}
                <span className="text-texto">{moeda(pm.valorParado)}</span> ficam parados.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 md:flex-col md:items-stretch md:text-right">
        <div>
          <p className="text-[13px] text-texto-2">Pedir</p>
          <p className="numero-grande text-3xl">
            {inteiro(alerta.quantidadePedido)}
            <span className="ml-1 text-base font-normal text-texto-2">{unidade(alerta.quantidadePedido, item.unidade)}</span>
          </p>
          {alerta.quantidadePedido !== alerta.quantidadeSugerida && (
            <p className="mt-1 text-[13px] text-texto-2">Necessidade: {quantidade(alerta.quantidadeSugerida, item.unidade)}</p>
          )}
          {pm?.fechaMinimo && <p className="mt-1 text-[13px] text-texto-2">Juntar no pedido do fornecedor</p>}
        </div>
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
