"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelTrade } from "@/lib/dados";
import { inteiro, moedaCurta } from "@/lib/formato";
import { concluirAlerta, idsOcultos, marcarVistos, useRegistros } from "@/lib/registro";
import { ultimosDias } from "@/lib/sla";
import { ROTULO_GRAVIDADE } from "@/lib/regras-trade";
import { ESTOQUES_TRADE, NOMES_ESTOQUE, type TipoEstoque } from "@/lib/tipos";
import { ConcluidosRecentes } from "../ConcluidosRecentes";
import { Logo } from "../Logo";
import { Cabecalho, Filtros, Kpi, Vazio } from "../ui";
import { usePainel } from "../usePainel";
import { LinhaTrade } from "./LinhaTrade";

type Filtro = "todos" | TipoEstoque;

function Relogio() {
  const [agora, setAgora] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- relógio só no navegador
    setAgora(new Date());
    const t = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!agora) return null;
  return (
    <span className="num text-3xl font-light text-texto-2">
      {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

export function TelaTrade({ modoTV = false }: { modoTV?: boolean }) {
  const { dados, erro, carregando, atualizar } = usePainel<PainelTrade>("/api/trade");
  const registros = useRegistros();
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const visiveis = filtro === "todos" ? ativos : ativos.filter((a) => a.produto.estoque === filtro);

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  const valorTotal = ativos.reduce((s, a) => s + a.valorParado, 0);
  const criticos = ativos.filter((a) => a.gravidade === "critico").length;
  const acoesSemana = ultimosDias(registros.filter((r) => r.tela === "trade"), 7).length;

  const opcoesFiltro = [
    { valor: "todos" as Filtro, rotulo: "Todos", quantidade: ativos.length },
    ...ESTOQUES_TRADE.map((e) => ({
      valor: e as Filtro,
      rotulo: NOMES_ESTOQUE[e],
      quantidade: ativos.filter((a) => a.produto.estoque === e).length,
    })),
  ];

  return (
    <div className={modoTV ? "mx-auto max-w-[1800px]" : "mx-auto max-w-7xl"}>
      <Cabecalho
        titulo="Dash Trade"
        subtitulo="Produtos parados ou vendendo menos, com a ação recomendada para cada um."
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={modoTV ? undefined : atualizar}
        grande={modoTV}
        extra={modoTV ? <Logo altura={48} /> : undefined}
      />
      {modoTV && (
        <div className="-mt-4 mb-6 flex justify-end">
          <Relogio />
        </div>
      )}

      <section className={`mb-8 grid gap-3 ${modoTV ? "grid-cols-4" : "grid-cols-2 lg:grid-cols-4"}`}>
        <Kpi grande={modoTV} rotulo="Produtos parados" valor={inteiro(ativos.length)} />
        <Kpi grande={modoTV} rotulo="Críticos" valor={inteiro(criticos)} tom={criticos > 0 ? "critico" : undefined} />
        <Kpi grande={modoTV} rotulo="Valor em estoque parado" valor={moedaCurta(valorTotal)} detalhe="Custo × quantidade" />
        <Kpi grande={modoTV} rotulo="Ações concluídas (7 dias)" valor={inteiro(acoesSemana)} />
      </section>

      {!modoTV && <Filtros opcoes={opcoesFiltro} valor={filtro} onMudar={setFiltro} />}

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && visiveis.length === 0 && <Vazio>Nenhum produto parado agora. ✓</Vazio>}

      <ul className={`flex flex-col ${modoTV ? "gap-4" : "gap-3"}`}>
        {visiveis.map((a) => (
          <LinhaTrade
            key={a.id}
            alerta={a}
            grande={modoTV}
            onConcluir={(texto) =>
              concluirAlerta({
                alertaId: a.id,
                tela: "trade",
                titulo: a.produto.nome,
                urgencia: ROTULO_GRAVIDADE[a.gravidade],
                oQueFoiFeito: texto,
                usuario: "Vendas/MKT",
              })
            }
          />
        ))}
      </ul>

      <ConcluidosRecentes tela="trade" registros={registros} grande={modoTV} />
    </div>
  );
}
