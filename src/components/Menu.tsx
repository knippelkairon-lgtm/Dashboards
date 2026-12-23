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
    {/* Barra de cima (no lugar da lateral): sobra a largura toda para as telas */}
    <header className="nao-imprimir sticky top-0 z-30 border-b border-borda bg-fundo/95 backdrop-blur">
      <div className="flex h-14 items-center gap-6 px-4 sm:px-6 md:px-8">
        <Link href={itens[0]?.href ?? "/"} aria-label="Início" className="block shrink-0">
          <Logo altura="28px" />
        </Link>
        <nav className="hidden h-full items-stretch gap-6 md:flex">
          {itens.map((i) => {
            const ativo = caminho.startsWith(i.href);
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={ativo ? "page" : undefined}
                className={`relative flex items-center whitespace-nowrap text-[15px] transition-colors ${
                  ativo ? "text-texto" : "text-texto-2 hover:text-texto"
                }`}
              >
                {ativo && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-dourado" />}
                {i.rotulo}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-5 text-sm text-texto-2">
          {veTV && (
            <Link href="/tv" target="_blank" className="hidden whitespace-nowrap underline-offset-4 hover:text-dourado hover:underline xl:block">
              Abrir na TV
            </Link>
          )}
          {usuario && (
            <>
              <span className="hidden max-w-48 truncate border-l border-borda pl-5 xl:block" title={`${usuario.email} · ${rotuloPapel(usuario.papel)}`}>
                <span className="text-texto">{usuario.nome}</span> · {rotuloPapel(usuario.papel)}
              </span>
              <button onClick={abrirTrocaSenha} className="hidden min-h-11 whitespace-nowrap hover:text-texto lg:block">Trocar senha</button>
              <button onClick={sair} className="min-h-11 px-1 hover:text-texto">Sair</button>
            </>
          )}
        </div>
      </div>
    </header>
    </>
  );
}
