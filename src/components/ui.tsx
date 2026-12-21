"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { hora } from "@/lib/formato";

export type Tom = "critico" | "serio" | "aviso" | "ok" | "neutro";

const COR_TOM: Record<Tom, string> = {
  critico: "var(--critico)",
  serio: "var(--serio)",
  aviso: "var(--aviso)",
  ok: "var(--ok)",
  neutro: "var(--texto-2)",
};

/** Formas diferentes por nível: a cor nunca carrega o significado sozinha. */
const FORMA_TOM: Record<Tom, string> = {
  critico: "rounded-none rotate-45",
  serio: "rounded-none",
  aviso: "rounded-full",
  ok: "rounded-full",
  neutro: "rounded-full opacity-60",
};

export function corTom(t: Tom) {
  return COR_TOM[t];
}

/** Status: marcador + palavra. */
export function Tag({ tom, children, grande }: { tom: Tom; children: React.ReactNode; grande?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-2 font-medium ${grande ? "text-base" : "text-[13px]"}`}>
      <span
        aria-hidden
        className={`inline-block ${grande ? "h-2.5 w-2.5" : "h-2 w-2"} ${FORMA_TOM[tom]}`}
        style={{ background: COR_TOM[tom] }}
      />
      <span style={{ color: tom === "neutro" ? "var(--texto-2)" : COR_TOM[tom] }}>{children}</span>
    </span>
  );
}

export function IconeAtualizar({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`h-3.5 w-3.5 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
      <path d="M13.5 2.5v3h-3" />
    </svg>
  );
}

export function Cabecalho({
  titulo,
  subtitulo,
  fonte,
  atualizadoEm,
  carregando,
  onAtualizar,
  grande,
  extra,
  direita,
}: {
  titulo: string;
  subtitulo?: string;
  fonte?: "exemplo" | "sankhya";
  atualizadoEm?: string;
  carregando?: boolean;
  onAtualizar?: () => void;
  grande?: boolean;
  extra?: React.ReactNode;
  direita?: React.ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-borda pb-6">
      <div className="flex items-end gap-6">
        {extra}
        <div>
          <h1 className={grande ? "text-6xl" : "text-[34px] sm:text-4xl md:text-5xl"}>{titulo}</h1>
          {subtitulo && <p className={`mt-2 max-w-xl text-texto-2 ${grande ? "text-lg" : "text-[15px]"}`}>{subtitulo}</p>}
        </div>
      </div>
      <div className="nao-imprimir flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-texto-2">
        {fonte === "exemplo" && (
          <span className="flex items-center gap-2 text-aviso">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-aviso" />
            Dados de exemplo
          </span>
        )}
        {atualizadoEm && <span className={grande ? "text-base" : ""}>Atualizado às {hora(atualizadoEm)}</span>}
        {onAtualizar && (
          <button
            onClick={onAtualizar}
            disabled={carregando}
            className="flex items-center gap-1.5 text-texto hover:text-dourado disabled:opacity-50"
          >
            <IconeAtualizar className={carregando ? "animate-spin" : ""} />
            {carregando ? "Atualizando" : "Atualizar"}
          </button>
        )}
        {direita}
      </div>
    </header>
  );
}

/** Faixa de indicadores: números grandes separados por linhas finas, sem caixas. */
export function Indicadores({
  itens,
  grande,
}: {
  itens: { rotulo: string; valor: string; detalhe?: string; tom?: Tom }[];
  grande?: boolean;
}) {
  return (
    <section
      className={`mb-10 grid grid-cols-2 gap-y-6 ${itens.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"} lg:divide-x lg:divide-borda`}
    >
      {itens.map((k, i) => (
        <div key={k.rotulo} className={`${i > 0 ? "lg:pl-6" : ""} pr-4`}>
          <p
            className={`numero-grande ${grande ? "text-7xl" : "text-4xl sm:text-5xl"}`}
            style={k.tom ? { color: COR_TOM[k.tom] } : undefined}
          >
            {k.valor}
          </p>
          <p className={`mt-2 ${grande ? "text-lg" : "text-sm"}`}>{k.rotulo}</p>
          {k.detalhe && <p className="text-[13px] text-texto-2">{k.detalhe}</p>}
        </div>
      ))}
    </section>
  );
}

/** Abas de filtro: sublinhado discreto, sem pílulas. */
export function Filtros<T extends string>({
  opcoes,
  valor,
  onMudar,
}: {
  opcoes: { valor: T; rotulo: string; quantidade?: number }[];
  valor: T;
  onMudar: (v: T) => void;
}) {
  return (
    <div className="nao-imprimir mb-4 flex flex-wrap gap-x-6 gap-y-2" role="tablist">
      {opcoes.map((o) => {
        const ativo = valor === o.valor;
        return (
          <button
            key={o.valor}
            role="tab"
            aria-selected={ativo}
            onClick={() => onMudar(o.valor)}
            className={`border-b-2 pb-1.5 text-sm transition-colors ${
              ativo ? "border-dourado text-texto" : "border-transparent text-texto-2 hover:text-texto"
            }`}
          >
            {o.rotulo}
            {o.quantidade !== undefined && <span className="num ml-1.5 text-texto-2">{o.quantidade}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Botão "Concluir": abre uma janela no centro da tela, com o fundo embaçado,
 * perguntando o que foi feito antes de registrar.
 */
export function BotaoConcluir({
  onConfirmar,
  exemploTexto,
  titulo,
  grande,
  estilo,
}: {
  onConfirmar: (oQueFoiFeito: string) => void;
  exemploTexto: string;
  titulo?: string;
  grande?: boolean;
  estilo?: React.CSSProperties;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        onClick={() => setAberto(true)}
        style={estilo}
        className={`shrink-0 rounded border border-borda font-medium text-texto hover:border-ok hover:text-ok-texto ${
          estilo ? "px-[1.2em] py-[0.6em]" : grande ? "px-5 py-3 text-base" : "px-4 py-2 text-sm"
        }`}
      >
        Concluir
      </button>
      {aberto && (
        <JanelaConcluir
          titulo={titulo}
          exemploTexto={exemploTexto}
          onFechar={() => setAberto(false)}
          onConfirmar={(t) => {
            setAberto(false);
            onConfirmar(t);
          }}
        />
      )}
    </>
  );
}

function JanelaConcluir({
  titulo,
  exemploTexto,
  onFechar,
  onConfirmar,
}: {
  titulo?: string;
  exemploTexto: string;
  onFechar: () => void;
  onConfirmar: (t: string) => void;
}) {
  const [texto, setTexto] = useState("");

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = overflow;
    };
  }, [onFechar]);

  const enviar = () => onConfirmar(texto.trim() || "Concluído sem observação");

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-md sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onFechar()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="janela-concluir-titulo"
        className="flex w-full max-w-2xl flex-col gap-5 rounded-md border border-borda bg-superficie p-5 shadow-2xl sm:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
        <div>
          <h2 id="janela-concluir-titulo" className="titulo text-3xl">
            O que foi feito?
          </h2>
          {titulo && <p className="mt-1 text-base text-texto-2">{titulo}</p>}
        </div>
        <textarea
          autoFocus
          rows={5}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              enviar();
            }
          }}
          placeholder={exemploTexto}
          maxLength={1000}
          className="w-full resize-none rounded border border-borda bg-fundo p-4 text-lg leading-relaxed outline-none focus:border-dourado"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="hidden text-[13px] text-texto-2 sm:block">Ctrl + Enter também conclui. Esc cancela.</p>
          <div className="flex w-full gap-3 sm:w-auto">
            <button type="button" onClick={onFechar} className="flex-1 rounded px-5 py-3 text-base text-texto-2 hover:text-texto sm:flex-none">
              Cancelar
            </button>
            <button type="submit" className="flex-1 rounded bg-texto px-6 py-3 text-base font-medium text-fundo hover:bg-white sm:flex-none">
              Concluir
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <div className="border-y border-borda py-12 text-center text-texto-2">{children}</div>;
}
