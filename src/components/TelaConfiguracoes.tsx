"use client";
import { useEffect, useState } from "react";
import { CofreChaves } from "./CofreChaves";
import { Cabecalho, Tag } from "./ui";

type Status = { sankhya: boolean; supabase: boolean; claude: boolean; cofre: boolean };

const INTEGRACOES: { chave: Exclude<keyof Status, "cofre">; nome: string; para: string }[] = [
  { chave: "sankhya", nome: "Sankhya (API)", para: "Puxar estoque, vendas, fornecedores e custos." },
  { chave: "supabase", nome: "Supabase", para: "Guardar os dados sincronizados, os alertas concluídos e o login." },
  { chave: "claude", nome: "Claude (IA)", para: "Escrever as ações recomendadas do Trade Marketing, com análise de risco." },
];

export function TelaConfiguracoes() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);


  return (
    <div className="mx-auto max-w-4xl">
      <Cabecalho titulo="Configurações" subtitulo="Chaves, regras de cálculo, Sankhya, usuários e integrações." />

      <section className="mb-10">
        <h2 className="titulo mb-1 text-2xl">Chaves e usuários</h2>
        <p className="mb-4 text-sm text-texto-2">
          As chaves são guardadas criptografadas e nunca voltam a aparecer na tela, nem para o administrador.
          Só administradores com verificação em duas etapas podem alterá-las ou cadastrar usuários, e toda alteração fica registrada.
        </p>
        <CofreChaves />
      </section>

      <section className="mb-8">
        <h2 className="titulo mb-3 text-2xl">Integrações</h2>
        <ul className="divide-y divide-borda border-y border-borda">
          {INTEGRACOES.map((i) => {
            const ok = status?.[i.chave];
            return (
              <li key={i.chave} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="font-medium">{i.nome}</p>
                  <p className="text-sm text-texto-2">{i.para}</p>
                </div>
                {status === null ? (
                  <span className="text-sm text-texto-2">…</span>
                ) : ok ? (
                  <Tag tom="ok">Configurado</Tag>
                ) : (
                  <Tag tom="aviso">Não configurado</Tag>
                )}
              </li>
            );
          })}
        </ul>
      </section>


    </div>
  );
}
