"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { podeVer, rotuloPapel } from "@/lib/papeis";
import { Logo } from "./Logo";
import { useSessao } from "./Sessao";

const ITENS = [
  { href: "/compras", rotulo: "Assistente de Compras", curto: "Compras" },
  { href: "/trade", rotulo: "Trade Marketing", curto: "Trade" },
  { href: "/relatorios", rotulo: "Relatórios", curto: "Relatórios" },
  { href: "/configuracoes", rotulo: "Configurações", curto: "Ajustes" },
];

export function Menu() {
  const caminho = usePathname();
  const { usuario, sair, abrirTrocaSenha } = useSessao();
  // Sem login (PC sem banco) mostra tudo; com login, só o que o perfil pode ver.
  const itens = usuario ? ITENS.filter((i) => podeVer(usuario.papel, i.href)) : ITENS;
  const veTV = !usuario || podeVer(usuario.papel, "/tv");

  return (
    <>
    {/* Celular: barra fixa embaixo com todas as telas, sempre visível */}
    <nav
      aria-label="Telas"
      className="nao-imprimir fixed inset-x-0 bottom-0 z-40 grid border-t border-borda bg-fundo/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}
    >
      {itens.map((i) => {
        const ativo = caminho.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={ativo ? "page" : undefined}
            className={`relative flex min-h-14 items-center justify-center text-sm ${ativo ? "text-texto" : "text-texto-2"}`}
          >
            {ativo && <span aria-hidden className="absolute inset-x-4 top-0 h-[2px] bg-dourado" />}
            {i.curto}
          </Link>
        );
      })}
    </nav>
    <aside className="nao-imprimir flex w-full shrink-0 flex-col gap-4 border-b border-borda px-4 py-2 md:gap-8 md:px-5 md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0 md:py-8 [--logo:28px] md:[--logo:52px]">
      <div className="flex items-center justify-between gap-3">
        <Link href={itens[0]?.href ?? "/"} aria-label="Início" className="block">
          <Logo altura="var(--logo)" />
        </Link>
        {usuario && (
          <button onClick={sair} className="min-h-11 shrink-0 px-2 text-sm text-texto-2 hover:text-texto md:hidden">
            Sair
          </button>
        )}
      </div>
      <nav className="hidden flex-col gap-0.5 md:flex">
        {itens.map((i) => {
          const ativo = caminho.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={ativo ? "page" : undefined}
              className={`relative whitespace-nowrap py-2.5 pl-3 text-[15px] transition-colors ${
                ativo ? "text-texto" : "text-texto-2 hover:text-texto"
              }`}
            >
              {ativo && <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[2px] bg-dourado" />}
              {i.rotulo}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden flex-col gap-4 md:flex">
        {veTV && (
          <Link href="/tv" target="_blank" className="text-sm text-texto-2 underline-offset-4 hover:text-dourado hover:underline">
            Abrir Trade Marketing na TV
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
    </>
  );
}
