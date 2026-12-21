"use client";
import { useState } from "react";
import { hora } from "@/lib/formato";

export type Tom = "critico" | "serio" | "aviso" | "ok" | "neutro";

const COR_TOM: Record<Tom, string> = {
  critico: "var(--critico)",
  serio: "var(--serio)",
  aviso: "var(--aviso)",
  ok: "var(--ok)",
  neutro: "var(--texto-2)",
};

const ICONE_TOM: Record<Tom, string> = {
  critico: "▲",
  serio: "◆",
  aviso: "●",
  ok: "✓",
  neutro: "•",
};

export function corTom(t: Tom) {
  return COR_TOM[t];
}

/** Etiqueta de status: sempre cor + ícone + texto (nunca só a cor). */
export function Tag({ tom, children, grande }: { tom: Tom; children: React.ReactNode; grande?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md font-semibold tracking-wide ${
        grande ? "px-3 py-1.5 text-sm" : "px-2 py-1 text-[11px]"
      }`}
      style={{
        color: COR_TOM[tom],
        background: `color-mix(in srgb, ${COR_TOM[tom]} 14%, transparent)`,
        border: `1px solid color-mix(in srgb, ${COR_TOM[tom]} 40%, transparent)`,
      }}
    >
      <span aria-hidden>{ICONE_TOM[tom]}</span>
      {children}
    </span>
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
}: {
  titulo: string;
  subtitulo?: string;
  fonte?: "exemplo" | "sankhya";
  atualizadoEm?: string;
  carregando?: boolean;
  onAtualizar?: () => void;
  grande?: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        {extra}
        <div>
          <h1 className={`font-semibold tracking-tight ${grande ? "text-4xl" : "text-2xl md:text-3xl"}`}>{titulo}</h1>
          {subtitulo && <p className={`mt-1 text-texto-2 ${grande ? "text-lg" : "text-sm"}`}>{subtitulo}</p>}
        </div>
      </div>
      <div className="nao-imprimir flex flex-wrap items-center gap-3">
        {fonte === "exemplo" && (
          <span className="rounded-md border border-aviso/40 bg-aviso/10 px-2.5 py-1 text-xs text-aviso">
            ● Dados de exemplo
          </span>
        )}
        {atualizadoEm && (
          <span className={`text-texto-2 ${grande ? "text-base" : "text-xs"}`}>
            Atualizado às {hora(atualizadoEm)}
          </span>
        )}
        {onAtualizar && (
          <button
            onClick={onAtualizar}
            disabled={carregando}
            className="rounded-lg border border-borda bg-superficie px-3 py-2 text-sm hover:border-dourado/60 hover:text-dourado disabled:opacity-50"
          >
            {carregando ? "Atualizando…" : "↻ Atualizar agora"}
          </button>
        )}
      </div>
    </header>
  );
}

export function Kpi({
  rotulo,
  valor,
  detalhe,
  tom,
  grande,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  tom?: Tom;
  grande?: boolean;
}) {
  return (
    <div className="rounded-xl border border-borda bg-superficie p-4 md:p-5">
      <p className={`text-texto-2 ${grande ? "text-base" : "text-sm"}`}>{rotulo}</p>
      <p
        className={`num mt-1 font-semibold tracking-tight ${grande ? "text-5xl" : "text-3xl"}`}
        style={tom ? { color: COR_TOM[tom] } : undefined}
      >
        {valor}
      </p>
      {detalhe && <p className="mt-1 text-xs text-texto-2">{detalhe}</p>}
    </div>
  );
}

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
    <div className="nao-imprimir mb-4 flex flex-wrap gap-2" role="tablist">
      {opcoes.map((o) => (
        <button
          key={o.valor}
          role="tab"
          aria-selected={valor === o.valor}
          onClick={() => onMudar(o.valor)}
          className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
            valor === o.valor
              ? "border-dourado bg-dourado/15 text-dourado"
              : "border-borda text-texto-2 hover:text-texto"
          }`}
        >
          {o.rotulo}
          {o.quantidade !== undefined && <span className="num ml-1.5 opacity-70">{o.quantidade}</span>}
        </button>
      ))}
    </div>
  );
}

/** Botão "Concluído": pergunta o que foi feito antes de registrar. */
export function BotaoConcluir({
  onConfirmar,
  exemploTexto,
  grande,
}: {
  onConfirmar: (oQueFoiFeito: string) => void;
  exemploTexto: string;
  grande?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");

  if (!aberto) {
    return (
      <button
        onClick={() => setAberto(true)}
        className={`shrink-0 rounded-lg bg-ok/15 font-medium text-ok-texto ring-1 ring-ok/40 hover:bg-ok/25 ${
          grande ? "px-5 py-3 text-base" : "px-4 py-2 text-sm"
        }`}
      >
        ✓ Concluído
      </button>
    );
  }
  return (
    <form
      className="flex w-full flex-col gap-2 sm:w-72"
      onSubmit={(e) => {
        e.preventDefault();
        onConfirmar(texto.trim() || "Concluído sem observação");
      }}
    >
      <label className="text-xs text-texto-2" htmlFor="o-que-foi-feito">
        O que foi feito?
      </label>
      <input
        id="o-que-foi-feito"
        autoFocus
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={exemploTexto}
        className="rounded-lg border border-borda bg-fundo px-3 py-2 text-sm outline-none focus:border-dourado"
      />
      <div className="flex gap-2">
        <button type="submit" className="flex-1 rounded-lg bg-ok/20 px-3 py-2 text-sm font-medium text-ok-texto ring-1 ring-ok/40 hover:bg-ok/30">
          Confirmar
        </button>
        <button
          type="button"
          onClick={() => setAberto(false)}
          className="rounded-lg border border-borda px-3 py-2 text-sm text-texto-2 hover:text-texto"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-borda p-10 text-center text-texto-2">{children}</div>
  );
}
