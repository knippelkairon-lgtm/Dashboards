import { AvisoRegistros } from "@/components/AvisoRegistros";
import { Menu } from "@/components/Menu";
import { Sessao } from "@/components/Sessao";

export default function LayoutPainel({ children }: { children: React.ReactNode }) {
  return (
    <Sessao>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Menu />
        <main className="min-w-0 flex-1 px-4 pt-5 pb-24 sm:px-6 md:px-12 md:py-10">{children}</main>
        <AvisoRegistros />
      </div>
    </Sessao>
  );
}
