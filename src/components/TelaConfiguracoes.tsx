"use client";
import { useEffect, useState } from "react";
import { porcentagem } from "@/lib/formato";
import { REGRAS_PADRAO } from "@/lib/regras";
import { CofreChaves } from "./CofreChaves";
import { Cabecalho, Tag } from "./ui";

type Status = { sankhya: boolean; supabase: boolean; claude: boolean; cofre: boolean };

const INTEGRACOES: { chave: Exclude<keyof Status, "cofre">; nome: string; para: string }[] = [
  { chave: "sankhya", nome: "Sankhya (API)", para: "Puxar estoque, vendas, fornecedores e custos." },
  { chave: "supabase", nome: "Supabase", para: "Guardar os dados sincronizados, os alertas concluídos e o login." },
  { chave: "claude", nome: "Claude (IA)", para: "Escrever as ações recomendadas do Dash Trade, com análise de risco." },
];

const PENDENCIAS = [
  "Credenciais da API do Sankhya e URL do ambiente",
  "Prints do dashboard do Rogers, com os filtros preenchidos",
  "Onde ficam no Sankhya: prazo de entrega, pedido mínimo e ficha técnica",
  "Quais locais de estoque são almoxarifado, matéria-prima, revenda e loja",
  "Margem mínima e desconto máximo permitidos (valores abaixo são provisórios)",
  "Critério de produto “parecido” para modelos novos sem histórico",
];

export function TelaConfiguracoes() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const regras = [
    { rotulo: "Folga de segurança além do prazo do fornecedor", valor: `${REGRAS_PADRAO.margemSegurancaDias} dias` },
    { rotulo: "Cada compra deve cobrir", valor: `${REGRAS_PADRAO.coberturaAlvoDias} dias` },
    { rotulo: "Margem mínima nas promoções (Trade)", valor: porcentagem(REGRAS_PADRAO.margemMinima) },
    { rotulo: "Desconto máximo (Trade)", valor: porcentagem(REGRAS_PADRAO.descontoMaximo) },
    { rotulo: "Ajustes de estoque", valor: "Desconsiderados" },
    { rotulo: "Alerta concluído volta a aparecer depois de", valor: "7 dias, se o problema continuar" },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <Cabecalho titulo="Configurações" subtitulo="Integrações, regras de cálculo e o que ainda falta." />

      <section className="mb-10">
        <h2 className="mb-1 text-lg font-medium">🔒 Chaves e acessos</h2>
        <p className="mb-4 text-sm text-texto-2">
          As chaves são guardadas criptografadas e nunca voltam a aparecer na tela, nem para o administrador.
          Só administradores com verificação em duas etapas podem alterá-las, e toda alteração fica registrada.
        </p>
        <CofreChaves />
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-medium">Integrações</h2>
        <ul className="divide-y divide-borda rounded-xl border border-borda bg-superficie">
          {INTEGRACOES.map((i) => {
            const ok = status?.[i.chave];
            return (
              <li key={i.chave} className="flex items-center justify-between gap-4 p-4">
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

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-medium">Regras de cálculo</h2>
        <dl className="divide-y divide-borda rounded-xl border border-borda bg-superficie">
          {regras.map((r) => (
            <div key={r.rotulo} className="flex items-center justify-between gap-4 p-4 text-sm">
              <dt className="text-texto-2">{r.rotulo}</dt>
              <dd className="num font-medium">{r.valor}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Falta para ligar os dados reais</h2>
        <ul className="flex flex-col gap-2 rounded-xl border border-borda bg-superficie p-4 text-sm">
          {PENDENCIAS.map((p) => (
            <li key={p} className="flex gap-2">
              <span className="text-aviso" aria-hidden>●</span>
              {p}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
