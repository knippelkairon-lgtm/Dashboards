"use client";
import { useEffect, useMemo, useState } from "react";
import type { PainelCompras } from "@/lib/dados";
import { duracao, inteiro } from "@/lib/formato";
import { concluirAlerta, idsOcultos, historicoCompleto, marcarVistos, useRegistros } from "@/lib/registro";
import { ROTULO_URGENCIA } from "@/lib/regras";
import { doMesAtual, mediaHoras } from "@/lib/sla";
import { ESTOQUES_COMPRAS, NOMES_ESTOQUE, type TipoEstoque } from "@/lib/tipos";
import { Cabecalho, Filtros, Indicadores, Vazio } from "../ui";
import { useSessao } from "../Sessao";
import { usePainel } from "../usePainel";
import { LinhaCompra } from "./LinhaCompra";
import { ConcluidosRecentes } from "../ConcluidosRecentes";

type Filtro = "todos" | TipoEstoque;

export function TelaCompras() {
  const { dados, erro, carregando, atualizar } = usePainel<PainelCompras>("/api/compras");
  const registros = useRegistros();
  const { usuario } = useSessao();
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const ocultos = useMemo(() => idsOcultos(registros), [registros]);
  const ativos = useMemo(() => (dados?.alertas ?? []).filter((a) => !ocultos.has(a.id)), [dados, ocultos]);
  const visiveis = filtro === "todos" ? ativos : ativos.filter((a) => a.item.estoque === filtro);

  useEffect(() => {
    if (dados) marcarVistos(dados.alertas.map((a) => a.id));
  }, [dados]);

  const kpis = useMemo(() => {
    const historico = historicoCompleto(registros).filter((r) => r.tela === "compras");
    const doMes = doMesAtual(historico);
    return {
      urgentes: ativos.filter((a) => a.urgencia === "urgente").length,
      total: ativos.length,
      tempoMedio: mediaHoras(doMes),
      concluidosMes: doMes.length,
    };
  }, [ativos, registros]);

  const opcoesFiltro = [
    { valor: "todos" as Filtro, rotulo: "Todos", quantidade: ativos.length },
    ...ESTOQUES_COMPRAS.map((e) => ({
      valor: e as Filtro,
      rotulo: NOMES_ESTOQUE[e],
      quantidade: ativos.filter((a) => a.item.estoque === e).length,
    })),
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <Cabecalho
        titulo="Assistente de Compras"
        subtitulo="O que precisa ser comprado antes de acabar, do mais urgente para o menos urgente."
        fonte={dados?.fonte}
        atualizadoEm={dados?.atualizadoEm}
        carregando={carregando}
        onAtualizar={atualizar}
      />

      <Indicadores
        itens={[
          { rotulo: "Comprar hoje", valor: inteiro(kpis.urgentes), tom: kpis.urgentes > 0 ? "critico" : undefined },
          { rotulo: "Itens em alerta", valor: inteiro(kpis.total) },
          { rotulo: "Tempo médio de resposta", valor: duracao(kpis.tempoMedio), detalhe: "No mês" },
          { rotulo: "Concluídos no mês", valor: inteiro(kpis.concluidosMes) },
        ]}
      />

      <Filtros opcoes={opcoesFiltro} valor={filtro} onMudar={setFiltro} />

      {erro && <Vazio>Não foi possível carregar os dados ({erro}).</Vazio>}
      {!erro && dados && visiveis.length === 0 && <Vazio>Nada para comprar agora.</Vazio>}

      <ul className="border-t border-borda">
        {visiveis.map((a) => (
          <LinhaCompra
            key={a.id}
            alerta={a}
            onConcluir={(texto) =>
              concluirAlerta({
                alertaId: a.id,
                tela: "compras",
                titulo: a.item.nome,
                urgencia: ROTULO_URGENCIA[a.urgencia],
                oQueFoiFeito: texto,
                usuario: usuario?.nome ?? "Rogers",
              })
            }
          />
        ))}
      </ul>

      <ConcluidosRecentes tela="compras" registros={registros} />
    </div>
  );
}
