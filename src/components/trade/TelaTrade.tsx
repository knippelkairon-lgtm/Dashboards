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
import { Cabecalho, Filtros, Indicadores, Vazio } from "../ui";
import { useSessao } from "../Sessao";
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
    <span className="num numero-grande text-4xl text-texto-2">
      {agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
    </span>
  );
}

export function TelaTrade({ modoTV = false }: { modoTV?: boolean }) {
  const { dados, erro, carregando, atualizar } = usePainel<PainelTrade>("/api/trade");
  const registros = useRegistros();
  const { usuario } = useSessao();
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
    <div className={modoTV ? "mx-auto max-w-[1800px]" : "mx-auto max-w-7xl 2xl:max-w-[1440px]"}>
      <Cabecalho
        titulo="Dash Trade"
        subtitulo="Produtos parados ou vendendo menos, com a ação recomendada para cada um."
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={modoTV ? undefined : atualizar}
        grande={modoTV}
        extra={modoTV ? <Logo altura={44} /> : undefined}
        direita={modoTV ? <Relogio /> : undefined}
      />

      <Indicadores
        grande={modoTV}
        itens={[
          { rotulo: "Em estoque parado", valor: moedaCurta(valorTotal), detalhe: "Custo × quantidade" },
          { rotulo: "Produtos em alerta", valor: inteiro(ativos.length) },
          { rotulo: "Urgentes", valor: inteiro(criticos), tom: criticos > 0 ? "critico" : undefined },
          { rotulo: "Ações concluídas", valor: inteiro(acoesSemana), detalhe: "Últimos 7 dias" },
        ]}
      />

      {!modoTV && <Filtros opcoes={opcoesFiltro} valor={filtro} onMudar={setFiltro} />}

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && visiveis.length === 0 && <Vazio>Nenhum produto em alerta agora.</Vazio>}

      <ul className="border-t border-borda">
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
                usuario: usuario?.nome ?? "Vendas/MKT",
              })
            }
          />
        ))}
      </ul>

      <ConcluidosRecentes tela="trade" registros={registros} grande={modoTV} />
    </div>
  );
}
