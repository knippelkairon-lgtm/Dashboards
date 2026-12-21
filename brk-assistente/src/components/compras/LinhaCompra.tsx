"use client";
import { dataCurta, inteiro, moeda, somarDias } from "@/lib/formato";
import { ROTULO_URGENCIA } from "@/lib/regras";
import { NOMES_ESTOQUE, type AlertaCompra, type Urgencia } from "@/lib/tipos";
import { BotaoConcluir, Tag, corTom, type Tom } from "../ui";

const TOM_URGENCIA: Record<Urgencia, Tom> = {
  urgente: "critico",
  atencao: "serio",
  monitorar: "aviso",
};

function prazoCompra(dias: number): string {
  if (dias < 0) return `Atrasado ${Math.abs(dias)} ${Math.abs(dias) === 1 ? "dia" : "dias"} — comprar hoje`;
  if (dias === 0) return "Comprar hoje";
  return `Comprar até ${dataCurta(somarDias(dias))} (em ${dias} ${dias === 1 ? "dia" : "dias"})`;
}

export function LinhaCompra({ alerta, onConcluir }: { alerta: AlertaCompra; onConcluir: (texto: string) => void }) {
  const { item, urgencia } = alerta;
  const tom = TOM_URGENCIA[urgencia];
  const pm = alerta.pedidoMinimo;

  return (
    <li
      className="flex flex-col gap-4 rounded-xl border border-borda bg-superficie p-4 md:flex-row md:items-center md:p-5"
      style={{ borderLeft: `4px solid ${corTom(tom)}` }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Tag tom={tom}>{ROTULO_URGENCIA[urgencia]}</Tag>
          <h2 className="font-medium">{item.nome}</h2>
        </div>
        <p className="text-sm text-texto-2">
          {NOMES_ESTOQUE[item.estoque]} · {item.fornecedor.nome}
        </p>
        <div className="num flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <span>
            <span className="text-texto-2">Acaba em </span>
            <strong>{alerta.diasAteAcabar} dias</strong>
          </span>
          <span>
            <span className="text-texto-2">Fornecedor entrega em </span>
            <strong>{item.fornecedor.prazoEntregaDias} dias</strong>
          </span>
          <span>
            <span className="text-texto-2">Estoque: </span>
            {inteiro(item.quantidade)} {item.unidade}
          </span>
        </div>
        <p className="text-sm font-medium" style={{ color: corTom(tom) }}>
          {prazoCompra(alerta.diasAteComprar)}
        </p>

        {pm && (
          <div className="mt-1 rounded-lg border border-borda bg-superficie-2 p-3 text-sm">
            <p className="font-medium">
              ⚠ Pedido mínimo do fornecedor: {inteiro(pm.minimo)} {item.unidade}
            </p>
            {pm.fechaMinimo ? (
              <p className="mt-1 text-texto-2">
                Junte no mesmo pedido:{" "}
                {pm.agrupar.map((g, i) => (
                  <span key={g.codigo} className="text-texto">
                    {i > 0 && ", "}
                    {inteiro(g.quantidade)} {g.nome} (acaba em {g.diasAteAcabar} dias)
                  </span>
                ))}
                .
              </p>
            ) : (
              <p className="mt-1 text-texto-2">
                Nada deste fornecedor para juntar. Se comprar o mínimo, sobram{" "}
                <span className="text-texto">
                  {inteiro(pm.sobraUnidades)} {item.unidade}
                </span>{" "}
                (dá para {inteiro(pm.diasCobertura)} dias) e ficam{" "}
                <span className="text-texto">{moeda(pm.valorParado)}</span> parados.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-row items-center justify-between gap-4 md:flex-col md:items-end">
        <div className="text-right">
          <p className="text-xs text-texto-2">Sugestão de compra</p>
          <p className="num text-xl font-semibold">
            {inteiro(alerta.quantidadeSugerida)} <span className="text-sm font-normal text-texto-2">{item.unidade}</span>
          </p>
        </div>
        <BotaoConcluir onConfirmar={onConcluir} exemploTexto={`Ex.: pedido de ${inteiro(alerta.quantidadeSugerida)} ${item.unidade}`} />
      </div>
    </li>
  );
}
