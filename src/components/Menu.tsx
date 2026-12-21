"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

const ITENS = [
  { href: "/compras", rotulo: "Assistente de Compras" },
  { href: "/trade", rotulo: "Dash Trade" },
  { href: "/relatorios", rotulo: "Relatórios" },
  { href: "/configuracoes", rotulo: "Configurações" },
];

export function Menu() {
  const caminho = usePathname();
  return (
    <aside className="nao-imprimir flex w-full shrink-0 flex-col gap-8 border-b border-borda px-5 py-5 md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0 md:py-8">
      <Link href="/compras" aria-label="Início" className="self-start">
        <Logo altura={26} />
      </Link>
      <nav className="flex gap-5 overflow-x-auto md:flex-col md:gap-0.5">
        {ITENS.map((i) => {
          const ativo = caminho.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={ativo ? "page" : undefined}
              className={`relative whitespace-nowrap py-2 text-[15px] transition-colors md:pl-3 ${
                ativo ? "text-texto" : "text-texto-2 hover:text-texto"
              }`}
            >
              {ativo && <span aria-hidden className="absolute top-2 bottom-2 left-0 hidden w-[2px] bg-dourado md:block" />}
              {i.rotulo}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden flex-col gap-3 md:flex">
        <Link href="/tv" target="_blank" className="text-sm text-texto-2 underline-offset-4 hover:text-dourado hover:underline">
          Abrir Dash Trade na TV
        </Link>
      </div>
    </aside>
  );
}
