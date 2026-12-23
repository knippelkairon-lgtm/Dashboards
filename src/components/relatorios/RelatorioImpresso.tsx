// Documento A4 do relatório. Só existe na impressão / "Salvar como PDF"; na tela fica escondido.
import { dataHora, duracao, hora, inteiro } from "@/lib/formato";
import { estoqueDoRegistro, horasResposta, mediaHoras } from "@/lib/sla";
import { NOMES_ESTOQUE, type RegistroAcao } from "@/lib/tipos";
import { Tag, type Tom } from "../ui";

const TOM_URGENCIA: Record<string, Tom> = {
  URGENTE: "critico",
  "CRÍTICO": "critico",
  "ATENÇÃO": "serio",
  ALTO: "serio",
};
const ORDEM_URGENCIA = ["CRÍTICO", "URGENTE", "ALTO", "ATENÇÃO", "MÉDIO", "MONITORAR"];

const FAIXAS = [
  { rotulo: "Até 4 h", ate: 4, cor: "#1a1a18" },
  { rotulo: "De 4 a 24 h", ate: 24, cor: "#a8843a" },
  { rotulo: "De 1 a 3 dias", ate: 72, cor: "#d9c08a" },
  { rotulo: "Mais de 3 dias", ate: Infinity, cor: "#b42318" },
];

const MAX_RESPONSAVEIS = 6;

function capitalizar(t: string) {
  return t.charAt(0) + t.slice(1).toLowerCase();
}

/** Quem não tem nome cadastrado aparece pelo e-mail: no papel basta a parte antes do @. */
function nomePessoa(usuario: string) {
  return usuario.split("@")[0];
}

function percentual(parte: number, total: number) {
  return `${Math.round((parte / total) * 100)}%`;
}

function dataLonga(d: Date) {
  return d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

/** "1 a 23 de dezembro de 2026", sem repetir mês e ano quando são iguais. */
function periodoPorExtenso(de: Date, ate: Date) {
  if (de.toDateString() === ate.toDateString()) return dataLonga(ate);
  const mesmoAno = de.getFullYear() === ate.getFullYear();
  if (mesmoAno && de.getMonth() === ate.getMonth()) return `${de.getDate()} a ${dataLonga(ate)}`;
  const inicio = mesmoAno ? de.toLocaleDateString("pt-BR", { day: "numeric", month: "long" }) : dataLonga(de);
  return `${inicio} a ${dataLonga(ate)}`;
}

interface Grupo {
  nome: string;
  linhas: RegistroAcao[];
}

function agrupar(linhas: RegistroAcao[], chave: (r: RegistroAcao) => string): Grupo[] {
  const mapa = new Map<string, RegistroAcao[]>();
  for (const r of linhas) {
    const k = chave(r);
    const lista = mapa.get(k);
    if (lista) lista.push(r);
    else mapa.set(k, [r]);
  }
  return [...mapa].map(([nome, l]) => ({ nome, linhas: l })).sort((a, b) => b.linhas.length - a.linhas.length);
}

function resumirResponsaveis(linhas: RegistroAcao[]): Grupo[] {
  const grupos = agrupar(linhas, (r) => nomePessoa(r.usuario));
  if (grupos.length <= MAX_RESPONSAVEIS) return grupos;
  const resto = grupos.slice(MAX_RESPONSAVEIS - 1);
  return [
    ...grupos.slice(0, MAX_RESPONSAVEIS - 1),
    { nome: `Outros (${resto.length})`, linhas: resto.flatMap((g) => g.linhas) },
  ];
}

function Resumo({ titulo, grupos }: { titulo: string; grupos: Grupo[] }) {
  return (
    <table className="ri-resumo">
      <thead>
        <tr>
          <th>{titulo}</th>
          <th className="ri-dir">Alertas</th>
          <th className="ri-dir">Tempo médio</th>
        </tr>
      </thead>
      <tbody>
        {grupos.map((g) => (
          <tr key={g.nome}>
            <td>{g.nome}</td>
            <td className="ri-dir">{inteiro(g.linhas.length)}</td>
            <td className="ri-dir">{duracao(mediaHoras(g.linhas))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Detalhe({ titulo, linhas }: { titulo: string; linhas: RegistroAcao[] }) {
  if (linhas.length === 0) return null;
  return (
    <section className="ri-detalhe">
      <div className="ri-secao">
        <h2 className="titulo">{titulo}</h2>
        <p>
          {inteiro(linhas.length)} {linhas.length === 1 ? "alerta concluído" : "alertas concluídos"}, tempo médio de{" "}
          {duracao(mediaHoras(linhas))}
        </p>
      </div>
      <table className="ri-tabela">
        <colgroup>
          <col style={{ width: "12%" }} />
          <col style={{ width: "26%" }} />
          <col style={{ width: "13%" }} />
          <col />
          <col style={{ width: "12%" }} />
          <col style={{ width: "10%" }} />
        </colgroup>
        <thead>
          <tr>
            <th>Concluído</th>
            <th>Alerta</th>
            <th>Urgência</th>
            <th>O que foi feito</th>
            <th>Quem</th>
            <th className="ri-dir">Tempo</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((r) => {
            const estoque = estoqueDoRegistro(r);
            const horas = horasResposta(r);
            return (
              <tr key={r.id}>
                <td>
                  {new Date(r.concluidoEm).toLocaleDateString("pt-BR")}
                  <span className="ri-apoio">{hora(r.concluidoEm)}</span>
                </td>
                <td>
                  <strong>{r.titulo}</strong>
                  {estoque && <span className="ri-apoio">{NOMES_ESTOQUE[estoque]}</span>}
                </td>
                <td>
                  <Tag tom={TOM_URGENCIA[r.urgencia] ?? "neutro"}>{capitalizar(r.urgencia)}</Tag>
                </td>
                <td>{r.oQueFoiFeito}</td>
                <td>{nomePessoa(r.usuario)}</td>
                <td className={`ri-dir ${horas > 72 ? "ri-lento" : ""}`}>{duracao(horas)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function RelatorioImpresso({
  linhas,
  anteriores,
  de,
  ate,
  tela,
  estoque,
  emitidoEm,
  emitidoPor,
  comExemplo,
}: {
  linhas: RegistroAcao[];
  /** Mesmos filtros, no período equivalente anterior (para comparar). */
  anteriores: RegistroAcao[];
  de: Date;
  ate: Date;
  tela: string;
  estoque: string;
  emitidoEm: Date;
  emitidoPor?: string;
  comExemplo: boolean;
}) {
  const total = linhas.length;
  const urgentes = linhas.filter((r) => TOM_URGENCIA[r.urgencia] === "critico");
  const ate24h = (l: RegistroAcao[]) => l.filter((r) => horasResposta(r) <= 24).length;
  const urgentesAntes = anteriores.filter((r) => TOM_URGENCIA[r.urgencia] === "critico");
  const antes = (l: RegistroAcao[], valor: () => string) => (l.length ? `Período anterior: ${valor()}` : null);

  const indicadores = [
    { rotulo: "Alertas concluídos", valor: inteiro(total), antes: antes(anteriores, () => inteiro(anteriores.length)) },
    { rotulo: "Tempo médio de resposta", valor: duracao(mediaHoras(linhas)), antes: antes(anteriores, () => duracao(mediaHoras(anteriores))) },
    { rotulo: "Tempo médio nos urgentes", valor: duracao(mediaHoras(urgentes)), antes: antes(urgentesAntes, () => duracao(mediaHoras(urgentesAntes))) },
    { rotulo: "Resolvidos em até 24 h", valor: percentual(ate24h(linhas), total), antes: antes(anteriores, () => percentual(ate24h(anteriores), anteriores.length)) },
  ];

  const faixas = FAIXAS.map((f, i) => {
    const min = i === 0 ? -Infinity : FAIXAS[i - 1].ate;
    return { ...f, qtd: linhas.filter((r) => horasResposta(r) > min && horasResposta(r) <= f.ate).length };
  });

  const porUrgencia = agrupar(linhas, (r) => r.urgencia)
    .sort((a, b) => ORDEM_URGENCIA.indexOf(a.nome) - ORDEM_URGENCIA.indexOf(b.nome))
    .map((g) => ({ ...g, nome: capitalizar(g.nome) }));
  const porEstoque = agrupar(linhas, (r) => {
    const e = estoqueDoRegistro(r);
    return e ? NOMES_ESTOQUE[e] : "Sem estoque";
  });

  return (
    <article className="relatorio-impresso">
      <header className="ri-topo">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG local, precisa sair vetorial no PDF */}
        <img src="/logo.svg" alt="BRK" />
        <div>
          <h1>Relatório de alertas</h1>
          <p>{periodoPorExtenso(de, ate)}</p>
        </div>
      </header>

      <dl className="ri-ficha">
        <div><dt>Tela</dt><dd>{tela}</dd></div>
        <div><dt>Estoque</dt><dd>{estoque}</dd></div>
        {emitidoPor && <div><dt>Emitido por</dt><dd>{nomePessoa(emitidoPor)}</dd></div>}
        <div><dt>Emitido em</dt><dd>{dataHora(emitidoEm.toISOString())}</dd></div>
      </dl>

      {comExemplo && <p className="ri-exemplo">Este relatório inclui dados de exemplo (fictícios).</p>}

      <section className="ri-indicadores">
        {indicadores.map((k) => (
          <div key={k.rotulo}>
            <p className="numero-grande">{k.valor}</p>
            <p>{k.rotulo}</p>
            {k.antes && <p className="ri-apoio">{k.antes}</p>}
          </div>
        ))}
      </section>

      <section className="ri-tempo">
        <h2 className="titulo">Em quanto tempo os alertas foram resolvidos</h2>
        <div className="ri-barra" aria-hidden>
          {faixas.filter((f) => f.qtd > 0).map((f) => (
            <span key={f.rotulo} style={{ flexGrow: f.qtd, background: f.cor }} />
          ))}
        </div>
        <ul>
          {faixas.map((f) => (
            <li key={f.rotulo}>
              <i aria-hidden style={{ background: f.cor }} />
              <span>
                {f.rotulo}
                <strong>{inteiro(f.qtd)} ({percentual(f.qtd, total)})</strong>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="ri-resumos">
        <Resumo titulo="Urgência" grupos={porUrgencia} />
        <Resumo titulo="Estoque" grupos={porEstoque} />
        <Resumo titulo="Responsável" grupos={resumirResponsaveis(linhas)} />
      </section>

      <Detalhe titulo="Assistente de Compras" linhas={linhas.filter((r) => r.tela === "compras")} />
      <Detalhe titulo="Trade Marketing" linhas={linhas.filter((r) => r.tela === "trade")} />

      <p className="ri-nota">
        O tempo de resposta vai do momento em que o alerta apareceu no painel até ser marcado como concluído.
      </p>
    </article>
  );
}
