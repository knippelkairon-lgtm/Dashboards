import { AvisoRegistros } from "@/components/AvisoRegistros";
import { TelaTradeTV } from "@/components/trade/TelaTradeTV";

export const metadata = { title: "Dash Trade (TV) — BRK" };

/** Versão para a TV da sala de Vendas/MKT: tela única fixa, sem rolagem. */
export default function PaginaTV() {
  return (
    <>
      <TelaTradeTV />
      <AvisoRegistros />
    </>
  );
}
