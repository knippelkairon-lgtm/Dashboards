import { TelaTrade } from "@/components/trade/TelaTrade";

export const metadata = { title: "Dash Trade (TV) — BRK" };

/** Versão para a TV da sala de Vendas/MKT: sem menu, letras maiores, atualização automática. */
export default function PaginaTV() {
  return (
    <main className="min-h-screen p-6 lg:p-10">
      <TelaTrade modoTV />
    </main>
  );
}
