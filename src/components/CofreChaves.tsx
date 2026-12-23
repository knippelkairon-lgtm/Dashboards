"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CATALOGO_SEGREDOS, validarSegredo, type StatusSegredo } from "@/lib/catalogo-segredos";
import { dataHora } from "@/lib/formato";
import { supabaseNavegador, supabaseNavegadorDisponivel } from "@/lib/supabase-navegador";
import { GestaoUsuarios } from "./GestaoUsuarios";
import { useSessao } from "./Sessao";
import { Tag } from "./ui";

/** Sai sozinho depois deste tempo sem uso. */
const INATIVIDADE_MS = 10 * 60 * 1000;

type Etapa = "carregando" | "login" | "cadastrar-2fa" | "codigo-2fa" | "liberado";

interface Auditoria {
  nome: string;
  acao: string;
  email: string;
  ip: string;
  criado_em: string;
}

const CAMPO =
  "w-full rounded border border-borda-forte bg-fundo px-3 py-2 text-sm outline-none focus:border-dourado disabled:opacity-50";
const BOTAO =
  "rounded bg-texto px-4 py-2 text-sm font-medium text-fundo hover:bg-white disabled:opacity-40";

export function CofreChaves() {
  if (!supabaseNavegadorDisponivel()) return <CofreIndisponivel />;
  return <Cofre />;
}

function CofreIndisponivel() {
  return (
    <div className="flex flex-col gap-4">
      <Aviso>
        As caixinhas abaixo passam a funcionar quando o banco de dados (Supabase) for ligado. Até lá, elas ficam bloqueadas
        e nenhuma chave pode ser digitada.
      </Aviso>
      <ListaCaixas desabilitado status={[]} onSalvar={async () => null} onRemover={async () => null} />
    </div>
  );
}

function Aviso({ children, tom = "aviso" }: { children: React.ReactNode; tom?: "aviso" | "critico" | "ok" }) {
  const cor =
    tom === "critico"
      ? "border-critico/40 bg-critico/10 text-critico"
      : tom === "ok"
        ? "border-ok/40 bg-ok/10 text-ok-texto"
        : "border-aviso/40 bg-aviso/10 text-aviso";
  return <p className={`rounded-lg border px-4 py-3 text-sm ${cor}`}>{children}</p>;
}

function Cofre() {
  const sb = supabaseNavegador();
  const [etapa, setEtapa] = useState<Etapa>("carregando");
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusSegredo[]>([]);
  const [auditoria, setAuditoria] = useState<Auditoria[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessao = useSessao();

  const sair = useCallback(async () => {
    setStatus([]);
    setAuditoria([]);
    // Logado pelas telas: sai do sistema todo (volta para a tela de entrar).
    if (sessao.usuario) return sessao.sair();
    await sb.auth.signOut();
    setEtapa("login");
  }, [sb, sessao]);

  const chamar = useCallback(
    async (metodo: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", corpo?: object, url = "/api/admin/segredos") => {
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setEtapa("login");
        return { ok: false, erro: "Sessão expirada" };
      }
      const r = await fetch(url, {
        method: metodo,
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
      const json = await r.json().catch(() => ({}));
      if (r.status === 401) setEtapa("login");
      return r.ok ? { ok: true, ...json } : { ok: false, erro: json.erro ?? `Erro ${r.status}` };
    },
    [sb],
  );

  // Estável entre renderizações: a lista de usuários só recarrega quando precisa.
  const chamarUsuarios = useCallback(
    (metodo: "GET" | "POST" | "PATCH" | "DELETE", corpo?: object) => chamar(metodo, corpo, "/api/admin/usuarios"),
    [chamar],
  );

  const carregar = useCallback(async () => {
    const r = await chamar("GET");
    if (r.ok) {
      setStatus(r.segredos);
      setAuditoria(r.auditoria);
      setErro(null);
    } else setErro(r.erro);
  }, [chamar]);

  /** Decide a etapa a partir da sessão atual. */
  const avaliar = useCallback(async () => {
    const { data: sessao } = await sb.auth.getSession();
    if (!sessao.session) return setEtapa("login");
    setEmail(sessao.session.user.email ?? "");
    const { data: nivel } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (nivel?.currentLevel === "aal2") {
      setEtapa("liberado");
      return carregar();
    }
    const { data: fatores } = await sb.auth.mfa.listFactors();
    setEtapa(fatores?.totp?.length ? "codigo-2fa" : "cadastrar-2fa");
  }, [sb, carregar]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- verificação inicial da sessão
    avaliar();
  }, [avaliar]);

  // Sai automaticamente por inatividade.
  useEffect(() => {
    if (etapa === "login" || etapa === "carregando") return;
    const reiniciar = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(sair, INATIVIDADE_MS);
    };
    reiniciar();
    const eventos = ["mousemove", "keydown", "click", "scroll"] as const;
    eventos.forEach((e) => window.addEventListener(e, reiniciar, { passive: true }));
    return () => {
      if (timer.current) clearTimeout(timer.current);
      eventos.forEach((e) => window.removeEventListener(e, reiniciar));
    };
  }, [etapa, sair]);

  if (etapa === "carregando") return <p className="text-sm text-texto-2">Verificando acesso…</p>;
  if (etapa === "login") return <Login onEntrou={avaliar} />;
  if (etapa === "cadastrar-2fa") return <Cadastrar2FA onPronto={avaliar} onSair={sair} />;
  if (etapa === "codigo-2fa") return <Codigo2FA onPronto={avaliar} onSair={sair} />;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-texto-2">
        Conectado como <span className="text-texto">{email}</span>, com verificação em duas etapas
      </p>
      {erro && <Aviso tom="critico">{erro}</Aviso>}
      <ListaCaixas
        status={status}
        onSalvar={async (nome, valor) => {
          const r = await chamar("PUT", { nome, valor });
          if (r.ok) await carregar();
          return r.ok ? null : r.erro;
        }}
        onRemover={async (nome) => {
          const r = await chamar("DELETE", { nome });
          if (r.ok) await carregar();
          return r.ok ? null : r.erro;
        }}
      />
      {auditoria.length > 0 && (
        <details className="border-t border-borda">
          <summary className="cursor-pointer py-4 text-sm text-texto-2 hover:text-texto">Histórico de alterações nas chaves</summary>
          <ul className="divide-y divide-borda border-t border-borda text-sm">
            {auditoria.map((a, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span>
                  <span className="font-medium">{a.nome}</span> <span className="text-texto-2">{a.acao} por {a.email}</span>
                </span>
                <span className="num text-texto-2">
                  {dataHora(a.criado_em)}, IP {a.ip}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <EditorRegras chamar={chamar} />
      <TesteSankhya chamar={chamar} />
      <AgenteIA chamar={chamar} />
      <GestaoUsuarios chamar={chamarUsuarios} />
    </div>
  );
}

type CampoRegra = "margemSegurancaDias" | "coberturaAlvoDias" | "margemMinima" | "descontoMaximo" | "taxaSelicAnual";

/** Rótulo, unidade e se é porcentagem (guardado como fração, mostrado como %). */
const CAMPOS_REGRA: { chave: CampoRegra; rotulo: string; ajuda: string; pct: boolean; unidade: string }[] = [
  { chave: "margemSegurancaDias", rotulo: "Folga de segurança", ajuda: "Dias a mais além do prazo do fornecedor (Compras).", pct: false, unidade: "dias" },
  { chave: "coberturaAlvoDias", rotulo: "Cada compra deve cobrir", ajuda: "Quantos dias de consumo a compra sugerida cobre (Compras).", pct: false, unidade: "dias" },
  { chave: "margemMinima", rotulo: "Margem mínima", ajuda: "A IA não sugere promoção abaixo disso (Trade Marketing).", pct: true, unidade: "%" },
  { chave: "descontoMaximo", rotulo: "Desconto máximo", ajuda: "Maior desconto que a IA pode sugerir (Trade Marketing).", pct: true, unidade: "%" },
  { chave: "taxaSelicAnual", rotulo: "Selic", ajuda: "Usada no custo financeiro do estoque parado, ao ano.", pct: true, unidade: "% ao ano" },
];

/** Regras de cálculo editáveis. Valores em % são mostrados em % e guardados como fração. */
function EditorRegras({
  chamar,
}: {
  chamar: (
    metodo: "GET" | "PUT",
    corpo?: object,
    url?: string,
  ) => Promise<{ ok: boolean; erro?: string; mensagem?: string; regras?: Record<CampoRegra, number> & { atualizadoEm?: string; atualizadoPor?: string } }>;
}) {
  const [valores, setValores] = useState<Record<CampoRegra, string> | null>(null);
  const [origem, setOrigem] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    chamar("GET", undefined, "/api/admin/regras").then((r) => {
      if (!r.ok || !r.regras) {
        setAviso({ ok: false, texto: r.erro ?? "Não foi possível ler as regras." });
        return;
      }
      const reg = r.regras;
      setValores(
        Object.fromEntries(
          CAMPOS_REGRA.map((c) => [c.chave, String(c.pct ? +(reg[c.chave] * 100).toFixed(2) : reg[c.chave]).replace(".", ",")]),
        ) as Record<CampoRegra, string>,
      );
      setOrigem(reg.atualizadoPor ? `Alterado por ${reg.atualizadoPor} em ${dataHora(reg.atualizadoEm!)}` : "Valores padrão (nunca alterados)");
    });
  }, [chamar]);

  return (
    <section className="flex flex-col gap-3 border-t border-borda pt-4">
      <div>
        <p className="font-medium">Regras de cálculo</p>
        <p className="text-sm text-texto-2">{origem ?? "Carregando…"}</p>
      </div>
      {valores && (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setSalvando(true);
            setAviso(null);
            const corpo = Object.fromEntries(
              CAMPOS_REGRA.map((c) => {
                const n = Number(valores[c.chave].replace(",", "."));
                return [c.chave, c.pct ? +(n / 100).toFixed(6) : n];
              }),
            );
            const r = await chamar("PUT", corpo, "/api/admin/regras");
            setAviso({ ok: r.ok, texto: r.ok ? (r.mensagem ?? "Salvo.") : (r.erro ?? "Falhou") });
            setSalvando(false);
          }}
        >
          <ul className="divide-y divide-borda border-y border-borda">
            {CAMPOS_REGRA.map((c) => (
              <li key={c.chave} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <label htmlFor={`regra-${c.chave}`} className="min-w-0">
                  <span className="block">{c.rotulo}</span>
                  <span className="block text-sm text-texto-2">{c.ajuda}</span>
                </label>
                <span className="flex items-center gap-2">
                  <input
                    id={`regra-${c.chave}`}
                    inputMode="decimal"
                    value={valores[c.chave]}
                    onChange={(e) => setValores((v) => (v ? { ...v, [c.chave]: e.target.value } : v))}
                    className="num min-h-10 w-24 rounded border border-borda-forte bg-fundo px-3 text-right"
                    required
                  />
                  <span className="w-16 text-sm text-texto-2">{c.unidade}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={salvando}
              className="min-h-10 rounded border border-borda-forte px-4 py-2 text-sm hover:bg-superficie-2 disabled:opacity-50"
            >
              {salvando ? "Salvando…" : "Salvar regras"}
            </button>
          </div>
        </form>
      )}
      {aviso && <Aviso tom={aviso.ok ? "ok" : "critico"}>{aviso.texto}</Aviso>}
    </section>
  );
}

type LinhaSankhya = Record<string, string | number | null>;
type EstoqueMapa = "" | "almoxarifado" | "materia_prima" | "revenda" | "loja";
type RespostaSankhya = {
  ok: boolean;
  erro?: string;
  mensagem?: string;
  empresas?: LinhaSankhya[];
  locais?: LinhaSankhya[];
  mapa?: { codlocal: number; estoque: EstoqueMapa }[];
};

const OPCOES_ESTOQUE: [EstoqueMapa, string][] = [
  ["", "Não usar"],
  ["almoxarifado", "Almoxarifado"],
  ["revenda", "Revenda"],
  ["materia_prima", "Matéria-prima"],
  ["loja", "Loja"],
];

/**
 * Sankhya: testa as chaves, lista os locais de estoque, deixa dizer qual local é cada estoque
 * e lê os dados na hora (normalmente roda sozinho às 7h e às 13h).
 */
function TesteSankhya({
  chamar,
}: {
  chamar: (metodo: "GET" | "POST" | "PUT", corpo?: object, url?: string) => Promise<RespostaSankhya>;
}) {
  const [rodando, setRodando] = useState<"" | "teste" | "mapa" | "ler">("");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [locais, setLocais] = useState<LinhaSankhya[] | null>(null);
  const [mapa, setMapa] = useState<Record<number, EstoqueMapa>>({});

  const botao = "min-h-10 rounded border border-borda-forte px-4 py-2 text-sm hover:bg-superficie-2 disabled:opacity-50";
  const mapeados = Object.values(mapa).filter(Boolean).length;

  return (
    <section className="flex flex-col gap-3 border-t border-borda pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Conexão com o Sankhya</p>
          <p className="text-sm text-texto-2">Testa as chaves e lista os locais de estoque. Só leitura: o sistema nunca grava no Sankhya.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={Boolean(rodando)}
            className={botao}
            onClick={async () => {
              setRodando("teste");
              setAviso(null);
              const x = await chamar("POST", undefined, "/api/admin/sankhya");
              setAviso({ ok: x.ok, texto: x.ok ? (x.mensagem ?? "Conectado.") : (x.erro ?? "Falhou") });
              if (x.ok && x.locais) {
                setLocais(x.locais);
                const m = await chamar("GET", undefined, "/api/admin/sankhya/mapa");
                if (m.ok && m.mapa) setMapa(Object.fromEntries(m.mapa.map((l) => [l.codlocal, l.estoque])));
              }
              setRodando("");
            }}
          >
            {rodando === "teste" ? "Testando…" : "Testar conexão"}
          </button>
          <button
            disabled={Boolean(rodando)}
            className={botao}
            onClick={async () => {
              setRodando("ler");
              setAviso(null);
              const x = await chamar("POST", undefined, "/api/admin/sankhya/sincronizar");
              setAviso({ ok: x.ok, texto: x.ok ? (x.mensagem ?? "Pronto.") : (x.erro ?? "Falhou") });
              setRodando("");
            }}
          >
            {rodando === "ler" ? "Lendo… (pode levar 1 a 2 minutos)" : "Ler o Sankhya agora"}
          </button>
        </div>
      </div>
      {aviso && <Aviso tom={aviso.ok ? "ok" : "critico"}>{aviso.texto}</Aviso>}

      {locais && locais.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-texto-2">
            Diga qual local é cada estoque. Os marcados como &quot;Não usar&quot; ficam de fora.
          </p>
          <div className="max-h-96 overflow-auto border border-borda">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-superficie text-texto-2">
                <tr>
                  <th className="px-3 py-2 font-normal">Código</th>
                  <th className="px-3 py-2 font-normal">Local no Sankhya</th>
                  <th className="px-3 py-2 font-normal">Estoque no sistema</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borda">
                {locais.map((l) => {
                  const cod = Number(l.CODLOCAL);
                  const inativo = String(l.ATIVO ?? "S") === "N";
                  return (
                    <tr key={cod} className={inativo ? "text-texto-2" : ""}>
                      <td className="num px-3 py-1.5">{cod}</td>
                      <td className="px-3 py-1.5">
                        {String(l.DESCRLOCAL ?? "")}
                        {inativo && " (inativo)"}
                      </td>
                      <td className="px-3 py-1.5">
                        <select
                          value={mapa[cod] ?? ""}
                          onChange={(e) => setMapa((m) => ({ ...m, [cod]: e.target.value as EstoqueMapa }))}
                          className="min-h-9 rounded border border-borda-forte bg-fundo px-2"
                          aria-label={`Estoque do local ${cod}`}
                        >
                          {OPCOES_ESTOQUE.map(([v, t]) => (
                            <option key={v} value={v}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <button
              disabled={Boolean(rodando)}
              className={botao}
              onClick={async () => {
                setRodando("mapa");
                setAviso(null);
                const corpo = locais
                  .map((l) => ({ codlocal: Number(l.CODLOCAL), estoque: mapa[Number(l.CODLOCAL)] ?? "", descricao: String(l.DESCRLOCAL ?? "") }))
                  .filter((l) => l.estoque);
                const x = await chamar("PUT", { mapa: corpo }, "/api/admin/sankhya/mapa");
                setAviso({ ok: x.ok, texto: x.ok ? (x.mensagem ?? "Salvo.") : (x.erro ?? "Falhou") });
                setRodando("");
              }}
            >
              {rodando === "mapa" ? "Salvando…" : `Salvar (${mapeados} local${mapeados === 1 ? "" : "is"})`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Gera de novo as sugestões do Trade Marketing na hora (normalmente roda sozinho às 7h e às 13h). */
function AgenteIA({
  chamar,
}: {
  chamar: (metodo: "POST", corpo?: object, url?: string) => Promise<{ ok: boolean; erro?: string; mensagem?: string }>;
}) {
  const [rodando, setRodando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  return (
    <section className="flex flex-col gap-2 border-t border-borda pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Agente de IA do Trade Marketing</p>
          <p className="text-sm text-texto-2">Gera as sugestões sozinho às 7h e às 13h, só para o que mudou. Use o botão para gerar tudo agora.</p>
        </div>
        <button
          disabled={rodando}
          onClick={async () => {
            setRodando(true);
            setResultado(null);
            const r = await chamar("POST", undefined, "/api/admin/agente");
            setResultado({ ok: r.ok, texto: r.ok ? (r.mensagem ?? "Pronto.") : (r.erro ?? "Falhou") });
            setRodando(false);
          }}
          className="min-h-10 rounded border border-borda-forte px-4 py-2 text-sm hover:bg-superficie-2 disabled:opacity-50"
        >
          {rodando ? "Gerando… (pode levar 1 a 2 minutos)" : "Gerar sugestões agora"}
        </button>
      </div>
      {resultado && <Aviso tom={resultado.ok ? "ok" : "critico"}>{resultado.texto}</Aviso>}
    </section>
  );
}

function ListaCaixas({
  status,
  desabilitado,
  onSalvar,
  onRemover,
}: {
  status: StatusSegredo[];
  desabilitado?: boolean;
  onSalvar: (nome: string, valor: string) => Promise<string | null>;
  onRemover: (nome: string) => Promise<string | null>;
}) {
  const grupos = [...new Set(CATALOGO_SEGREDOS.map((s) => s.grupo))];
  return (
    <div className="flex flex-col gap-6">
      {grupos.map((g) => (
        <div key={g}>
          <h3 className="titulo mb-2 text-xl">{g}</h3>
          <ul className="divide-y divide-borda border-y border-borda">
            {CATALOGO_SEGREDOS.filter((s) => s.grupo === g).map((s) => (
              <CaixaSegredo
                key={s.nome}
                nome={s.nome}
                rotulo={s.rotulo}
                ajuda={s.ajuda}
                status={status.find((x) => x.nome === s.nome)}
                desabilitado={desabilitado}
                onSalvar={onSalvar}
                onRemover={onRemover}
              />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function CaixaSegredo({
  nome,
  rotulo,
  ajuda,
  status,
  desabilitado,
  onSalvar,
  onRemover,
}: {
  nome: string;
  rotulo: string;
  ajuda: string;
  status?: StatusSegredo;
  desabilitado?: boolean;
  onSalvar: (nome: string, valor: string) => Promise<string | null>;
  onRemover: (nome: string) => Promise<string | null>;
}) {
  const [valor, setValor] = useState("");
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const limpo = valor.trim();
    const erroLocal = validarSegredo(nome, limpo);
    if (erroLocal) return setMensagem({ tipo: "erro", texto: erroLocal });
    setOcupado(true);
    const erro = await onSalvar(nome, limpo);
    setOcupado(false);
    if (erro) return setMensagem({ tipo: "erro", texto: erro });
    setValor(""); // apaga da tela assim que salva
    setVer(false);
    setMensagem({ tipo: "ok", texto: "Salvo com criptografia." });
  }

  async function remover() {
    setOcupado(true);
    const erro = await onRemover(nome);
    setOcupado(false);
    setConfirmarRemocao(false);
    setMensagem(erro ? { tipo: "erro", texto: erro } : { tipo: "ok", texto: "Removido." });
  }

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <label htmlFor={`seg-${nome}`} className="font-medium">
            {rotulo}
          </label>
          <p className="text-[13px] text-texto-2">{ajuda}</p>
        </div>
        {status?.configurado ? (
          <div className="text-right">
            <Tag tom="ok">{status.final ? `Configurado, termina em ${status.final}` : "Configurado"}</Tag>
            {status.atualizadoEm && (
              <p className="mt-1 text-[11px] text-texto-2">
                {dataHora(status.atualizadoEm)}, por {status.atualizadoPor}
              </p>
            )}
            {status.origem === "vercel" && <p className="mt-1 text-[11px] text-texto-2">definido na Vercel</p>}
          </div>
        ) : (
          <Tag tom="neutro">Não configurado</Tag>
        )}
      </div>

      <form onSubmit={salvar} className="flex flex-wrap gap-2" autoComplete="off">
        <div className="relative min-w-0 flex-1">
          <input
            id={`seg-${nome}`}
            type={ver ? "text" : "password"}
            value={valor}
            onChange={(e) => {
              setValor(e.target.value);
              setMensagem(null);
            }}
            disabled={desabilitado || ocupado}
            placeholder={status?.configurado ? "Digite um novo valor para substituir" : "Cole o valor aqui"}
            autoComplete="new-password"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            maxLength={4096}
            className={`${CAMPO} pr-16`}
          />
          {valor && (
            <button
              type="button"
              onClick={() => setVer((v) => !v)}
              className="absolute top-1/2 right-2 -translate-y-1/2 px-1 text-[13px] text-texto-2 hover:text-texto"
            >
              {ver ? "ocultar" : "mostrar"}
            </button>
          )}
        </div>
        <button type="submit" disabled={desabilitado || ocupado || !valor} className={BOTAO}>
          {ocupado ? "Salvando…" : "Salvar"}
        </button>
        {status?.origem === "banco" &&
          (confirmarRemocao ? (
            <span className="flex gap-2">
              <button type="button" onClick={remover} disabled={ocupado} className="rounded-lg border border-critico/50 px-3 py-2 text-sm text-critico hover:bg-critico/10">
                Confirmar remoção
              </button>
              <button type="button" onClick={() => setConfirmarRemocao(false)} className="rounded-lg border border-borda-forte px-3 py-2 text-sm text-texto-2">
                Cancelar
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmarRemocao(true)} disabled={desabilitado || ocupado} className="rounded-lg border border-borda-forte px-3 py-2 text-sm text-texto-2 hover:text-critico">
              Remover
            </button>
          ))}
      </form>
      {mensagem && <p className={`text-[13px] ${mensagem.tipo === "ok" ? "text-ok-texto" : "text-critico"}`}>{mensagem.texto}</p>}
    </li>
  );
}

function Login({ onEntrou }: { onEntrou: () => void }) {
  const sb = supabaseNavegador();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  return (
    <form
      className="flex max-w-sm flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha });
        setOcupado(false);
        setSenha("");
        // Mensagem genérica: não revela se o e-mail existe.
        if (error) return setErro("E-mail ou senha incorretos.");
        onEntrou();
      }}
    >
      <p className="text-sm text-texto-2">Entre como administrador para ver e alterar as chaves.</p>
      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" autoComplete="username" className={CAMPO} />
      <input type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Senha" autoComplete="current-password" className={CAMPO} />
      {erro && <p className="text-sm text-critico">{erro}</p>}
      <button type="submit" disabled={ocupado} className={BOTAO}>
        {ocupado ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

function Cadastrar2FA({ onPronto, onSair }: { onPronto: () => void; onSair: () => void }) {
  const sb = supabaseNavegador();
  const [fator, setFator] = useState<{ id: string; qr: string; segredo: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      // Remove cadastros antigos não concluídos antes de criar um novo.
      const { data } = await sb.auth.mfa.listFactors();
      for (const f of data?.all ?? []) {
        if (f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data: novo, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `BRK ${Date.now()}` });
      if (error || !novo) return setErro("Não foi possível iniciar a verificação em duas etapas.");
      setFator({ id: novo.id, qr: novo.totp.qr_code, segredo: novo.totp.secret });
    })();
  }, [sb]);

  return (
    <div className="flex max-w-md flex-col gap-3 text-sm">
      <p className="font-medium">Ative a verificação em duas etapas (obrigatória para administradores)</p>
      <p className="text-texto-2">
        Abra o Google Authenticator, Microsoft Authenticator ou similar, leia o QR code e digite o código de 6 números.
      </p>
      {fator && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fator.qr} alt="QR code da verificação em duas etapas" className="h-48 w-48 rounded-lg bg-white p-2" />
          <details className="text-[13px] text-texto-2">
            <summary className="cursor-pointer">Não consegue ler o QR code?</summary>
            <p className="num mt-1 break-all">Código manual: {fator.segredo}</p>
          </details>
        </>
      )}
      <CampoCodigo
        valor={codigo}
        onMudar={setCodigo}
        onEnviar={async () => {
          if (!fator) return;
          const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
          setCodigo("");
          if (error) return setErro("Código incorreto. Tente o próximo código do aplicativo.");
          onPronto();
        }}
      />
      {erro && <p className="text-critico">{erro}</p>}
      <button onClick={onSair} className="self-start text-[13px] text-texto-2 hover:text-texto">
        Cancelar e sair
      </button>
    </div>
  );
}

function Codigo2FA({ onPronto, onSair }: { onPronto: () => void; onSair: () => void }) {
  const sb = supabaseNavegador();
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex max-w-sm flex-col gap-3 text-sm">
      <p className="text-texto-2">Digite o código de 6 números do seu aplicativo autenticador.</p>
      <CampoCodigo
        valor={codigo}
        onMudar={setCodigo}
        onEnviar={async () => {
          const { data } = await sb.auth.mfa.listFactors();
          const fator = data?.totp?.[0];
          if (!fator) return setErro("Nenhum autenticador cadastrado.");
          const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
          setCodigo("");
          if (error) return setErro("Código incorreto.");
          onPronto();
        }}
      />
      {erro && <p className="text-critico">{erro}</p>}
      <button onClick={onSair} className="self-start text-[13px] text-texto-2 hover:text-texto">
        Sair
      </button>
    </div>
  );
}

function CampoCodigo({ valor, onMudar, onEnviar }: { valor: string; onMudar: (v: string) => void; onEnviar: () => Promise<void> }) {
  const [ocupado, setOcupado] = useState(false);
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        await onEnviar();
        setOcupado(false);
      }}
    >
      <input
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        value={valor}
        onChange={(e) => onMudar(e.target.value.replace(/\D/g, ""))}
        placeholder="000000"
        autoComplete="one-time-code"
        className={`${CAMPO} num w-32 text-center tracking-[0.3em]`}
      />
      <button type="submit" disabled={ocupado || valor.length !== 6} className={BOTAO}>
        Confirmar
      </button>
    </form>
  );
}
