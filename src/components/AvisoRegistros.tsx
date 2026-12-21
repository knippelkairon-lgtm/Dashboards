"use client";
import { useErroRegistros } from "@/lib/registro";

/** Aviso fixo no canto quando um "Concluir" não foi salvo (ou o banco não respondeu). */
export function AvisoRegistros() {
  const erro = useErroRegistros();
  if (!erro) return null;
  return (
    <div role="alert" className="nao-imprimir fixed inset-x-3 bottom-3 z-40 rounded border border-critico/60 bg-superficie px-4 py-3 text-sm shadow-2xl sm:right-6 sm:bottom-6 sm:left-auto sm:max-w-md">
      <p className="font-medium text-critico">Atenção</p>
      <p className="mt-0.5 text-texto">{erro}</p>
    </div>
  );
}
