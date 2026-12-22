import { AvisoRegistros } from "@/components/AvisoRegistros";
import { Sessao } from "@/components/Sessao";
import { TelaTradeTV } from "@/components/trade/TelaTradeTV";

export const metadata = { title: "Trade Marketing (TV) — BRK" };

/** Versão para a TV da sala de Vendas/MKT: tela única fixa, sem rolagem. Login fica salvo na TV. */
export default function PaginaTV() {
  return (
    <Sessao>
      <TelaTradeTV />
      <AvisoRegistros />
    </Sessao>
  );
}
