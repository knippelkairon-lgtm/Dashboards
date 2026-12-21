"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

const ITENS = [
  { href: "/compras", rotulo: "Assistente de Compras", icone: "🛒" },
  { href: "/trade", rotulo: "Dash Trade", icone: "📈" },
  { href: "/relatorios", rotulo: "Relatórios", icone: "📋" },
  { href: "/configuracoes", rotulo: "Configurações", icone: "⚙️" },
];

export function Menu() {
  const caminho = usePathname();
  return (
    <aside className="nao-imprimir flex w-full shrink-0 flex-col gap-6 border-b border-borda bg-superficie p-4 md:h-screen md:w-64 md:border-r md:border-b-0 md:sticky md:top-0">
      <div className="flex items-center gap-3 px-2 pt-2">
        <Logo altura={30} />
      </div>
      <nav className="flex gap-1 overflow-x-auto md:flex-col">
        {ITENS.map((i) => {
          const ativo = caminho.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              className={`flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm transition-colors ${
                ativo
                  ? "bg-dourado/15 font-medium text-dourado"
                  : "text-texto-2 hover:bg-superficie-2 hover:text-texto"
              }`}
            >
              <span aria-hidden>{i.icone}</span>
              {i.rotulo}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden flex-col gap-2 md:flex">
        <Link
          href="/tv"
          target="_blank"
          className="rounded-lg border border-dourado/40 px-3 py-2.5 text-center text-sm text-dourado hover:bg-dourado/10"
        >
          📺 Abrir Dash Trade no modo TV
        </Link>
        <p className="px-2 text-xs text-texto-2">BRK · Sistema interno</p>
      </div>
    </aside>
  );
}
