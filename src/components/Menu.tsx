"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { podeVer, rotuloPapel } from "@/lib/papeis";
import { Logo } from "./Logo";
import { useSessao } from "./Sessao";

const ITENS = [
  { href: "/compras", rotulo: "Assistente de Compras" },
  { href: "/trade", rotulo: "Dash Trade" },
  { href: "/relatorios", rotulo: "Relatórios" },
  { href: "/configuracoes", rotulo: "Configurações" },
];

export function Menu() {
  const caminho = usePathname();
  const { usuario, sair, abrirTrocaSenha } = useSessao();
  // Sem login (PC sem banco) mostra tudo; com login, só o que o perfil pode ver.
  const itens = usuario ? ITENS.filter((i) => podeVer(usuario.papel, i.href)) : ITENS;
  const veTV = !usuario || podeVer(usuario.papel, "/tv");

  return (
    <aside className="nao-imprimir flex w-full shrink-0 flex-col gap-4 border-b border-borda px-4 pt-4 md:gap-8 md:px-5 md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0 md:py-8 [--logo:30px] md:[--logo:52px]">
      <div className="flex items-center justify-between gap-3">
        <Link href={itens[0]?.href ?? "/"} aria-label="Início" className="block">
          <Logo altura="var(--logo)" />
        </Link>
        {usuario && (
          <button onClick={sair} className="shrink-0 py-2 text-sm text-texto-2 hover:text-texto md:hidden">
            Sair
          </button>
        )}
      </div>
      <nav className="-mx-4 flex gap-5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-col md:gap-0.5 md:px-0">
        {itens.map((i) => {
          const ativo = caminho.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={ativo ? "page" : undefined}
              className={`relative shrink-0 whitespace-nowrap border-b-2 py-2.5 text-[15px] transition-colors md:border-b-0 md:pl-3 ${
                ativo ? "border-dourado text-texto" : "border-transparent text-texto-2 hover:text-texto"
              }`}
            >
              {ativo && <span aria-hidden className="absolute top-2 bottom-2 left-0 hidden w-[2px] bg-dourado md:block" />}
              {i.rotulo}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden flex-col gap-4 md:flex">
        {veTV && (
          <Link href="/tv" target="_blank" className="text-sm text-texto-2 underline-offset-4 hover:text-dourado hover:underline">
            Abrir Dash Trade na TV
          </Link>
        )}
        {usuario && (
          <div className="flex flex-col gap-1 border-t border-borda pt-4 text-sm">
            <span className="truncate font-medium" title={usuario.email}>{usuario.nome}</span>
            <span className="text-texto-2">{rotuloPapel(usuario.papel)}</span>
            <div className="mt-2 flex gap-4">
              <button onClick={abrirTrocaSenha} className="text-texto-2 hover:text-texto">Trocar senha</button>
              <button onClick={sair} className="text-texto-2 hover:text-texto">Sair</button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
