"use client";
// Usuários das telas: criar, mudar perfil, gerar senha nova, remover. Só aparece para admin com 2 etapas.
import { useCallback, useEffect, useState } from "react";
import { dataHora } from "@/lib/formato";
import { PAPEIS, rotuloPapel, type Papel } from "@/lib/papeis";

type Resposta = { ok: boolean; erro?: string; [k: string]: unknown };
type Chamar = (metodo: "GET" | "POST" | "PATCH" | "DELETE", corpo?: object) => Promise<Resposta>;

interface Usuario {
  id: string;
  email: string;
  nome: string;
  papel: Papel | null;
  trocarSenha: boolean;
  ultimoAcesso: string | null;
}

interface Auditoria {
  acao: string;
  alvo_email: string;
  detalhe: string;
  admin_email: string;
  criado_em: string;
}

const CAMPO =
  "w-full rounded border border-borda-forte bg-fundo px-3 py-2 text-sm outline-none focus:border-dourado disabled:opacity-50";
const BOTAO =
  "rounded bg-texto px-4 py-2 text-sm font-medium text-fundo hover:bg-white disabled:opacity-40";
const BOTAO_2 = "min-h-9 rounded border border-borda-forte px-3 py-1.5 text-sm text-texto-2 hover:text-texto disabled:opacity-40";

export function GestaoUsuarios({ chamar }: { chamar: Chamar }) {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [auditoria, setAuditoria] = useState<Auditoria[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  /** Senha temporária recém-gerada: aparece uma única vez. */
  const [senhaNova, setSenhaNova] = useState<{ email: string; senha: string } | null>(null);

  const carregar = useCallback(async () => {
    const r = await chamar("GET");
    if (r.ok) {
      setUsuarios(r.usuarios as Usuario[]);
      setAuditoria(r.auditoria as Auditoria[]);
      setErro(null);
    } else setErro(r.erro ?? "Não foi possível carregar os usuários.");
  }, [chamar]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial
    carregar();
  }, [carregar]);

  async function executar(metodo: "POST" | "PATCH" | "DELETE", corpo: object, email: string): Promise<string | null> {
    const r = await chamar(metodo, corpo);
    if (!r.ok) return r.erro ?? "Não foi possível concluir.";
    if (typeof r.senha === "string") setSenhaNova({ email, senha: r.senha });
    await carregar();
    return null;
  }

  return (
    <section className="flex flex-col gap-4 border-t border-borda pt-6">
      <div>
        <h3 className="titulo text-xl">Usuários</h3>
        <p className="text-sm text-texto-2">
          Cada pessoa entra com o próprio e-mail e só vê as telas do seu perfil. A senha criada aqui é temporária:
          no primeiro acesso a pessoa troca por uma só dela.
        </p>
      </div>

      {erro && <p className="rounded-lg border border-critico/40 bg-critico/10 px-4 py-3 text-sm text-critico">{erro}</p>}

      {senhaNova && (
        <div role="status" className="flex flex-col gap-2 rounded-lg border border-dourado/60 bg-dourado/10 px-4 py-3 text-sm">
          <p>
            Senha temporária de <span className="font-medium">{senhaNova.email}</span>. Anote e passe para a pessoa:
            ela não aparece de novo.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <code className="num rounded bg-fundo px-3 py-1.5 text-base tracking-wider">{senhaNova.senha}</code>
            <button
              className={BOTAO_2}
              onClick={() => navigator.clipboard?.writeText(senhaNova.senha).catch(() => {})}
            >
              Copiar
            </button>
            <button className={BOTAO_2} onClick={() => setSenhaNova(null)}>
              Já anotei
            </button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-borda border-y border-borda">
        {usuarios.map((u) => (
          <LinhaUsuario key={u.id} usuario={u} executar={executar} />
        ))}
        {usuarios.length === 0 && !erro && <li className="py-4 text-sm text-texto-2">Carregando…</li>}
      </ul>

      <NovoUsuario executar={executar} />

      {auditoria.length > 0 && (
        <details className="border-t border-borda">
          <summary className="cursor-pointer py-4 text-sm text-texto-2 hover:text-texto">Histórico de alterações nos usuários</summary>
          <ul className="divide-y divide-borda border-t border-borda text-sm">
            {auditoria.map((a, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span>
                  <span className="font-medium">{a.alvo_email}</span>{" "}
                  <span className="text-texto-2">
                    {a.acao}
                    {a.detalhe ? ` (${a.detalhe})` : ""} por {a.admin_email}
                  </span>
                </span>
                <span className="num text-texto-2">{dataHora(a.criado_em)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function SeletorPapel({ id, valor, onMudar, desabilitado }: { id: string; valor: Papel | ""; onMudar: (p: Papel) => void; desabilitado?: boolean }) {
  return (
    <select
      id={id}
      value={valor}
      disabled={desabilitado}
      onChange={(e) => onMudar(e.target.value as Papel)}
      className={`${CAMPO} w-auto`}
    >
      {valor === "" && <option value="">Sem perfil</option>}
      {PAPEIS.map((p) => (
        <option key={p.id} value={p.id}>
          {p.rotulo} · {p.descricao}
        </option>
      ))}
    </select>
  );
}

function LinhaUsuario({
  usuario: u,
  executar,
}: {
  usuario: Usuario;
  executar: (metodo: "PATCH" | "DELETE", corpo: object, email: string) => Promise<string | null>;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<"senha" | "remover" | null>(null);

  async function rodar(metodo: "PATCH" | "DELETE", corpo: object) {
    setOcupado(true);
    setErro(await executar(metodo, corpo, u.email));
    setOcupado(false);
    setConfirmar(null);
  }

  return (
    <li className="flex flex-col gap-2 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{u.nome || u.email}</p>
          <p className="truncate text-[13px] text-texto-2">
            {u.nome ? `${u.email} · ` : ""}{u.ultimoAcesso ? `último acesso ${dataHora(u.ultimoAcesso)}` : "nunca entrou"}
            {u.trocarSenha && " · aguardando trocar a senha temporária"}
          </p>
        </div>
        <label className="sr-only" htmlFor={`papel-${u.id}`}>Perfil de {u.nome || u.email}</label>
        <SeletorPapel
          id={`papel-${u.id}`}
          valor={u.papel ?? ""}
          desabilitado={ocupado}
          onMudar={(papel) => rodar("PATCH", { id: u.id, papel })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {confirmar === null && (
          <>
            <button className={BOTAO_2} disabled={ocupado} onClick={() => setConfirmar("senha")}>
              Gerar senha nova
            </button>
            <button className={`${BOTAO_2} hover:text-critico`} disabled={ocupado} onClick={() => setConfirmar("remover")}>
              Remover
            </button>
          </>
        )}
        {confirmar && (
          <>
            <span className="self-center text-sm text-texto-2">
              {confirmar === "senha"
                ? "A senha atual deixa de valer. Continuar?"
                : `Remover ${u.nome || u.email}? A pessoa perde o acesso na hora.`}
            </span>
            <button
              className={`${BOTAO_2} ${confirmar === "remover" ? "border-critico/50 text-critico" : ""}`}
              disabled={ocupado}
              onClick={() => (confirmar === "senha" ? rodar("PATCH", { id: u.id, redefinirSenha: true }) : rodar("DELETE", { id: u.id }))}
            >
              {confirmar === "senha" ? "Gerar senha" : "Remover"}
            </button>
            <button className={BOTAO_2} disabled={ocupado} onClick={() => setConfirmar(null)}>
              Cancelar
            </button>
          </>
        )}
      </div>
      {u.papel && <span className="sr-only">Perfil atual: {rotuloPapel(u.papel)}</span>}
      {erro && <p className="text-[13px] text-critico">{erro}</p>}
    </li>
  );
}

function NovoUsuario({ executar }: { executar: (metodo: "POST", corpo: object, email: string) => Promise<string | null> }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("compras");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-borda p-4"
      autoComplete="off"
      onSubmit={async (e) => {
        e.preventDefault();
        setOcupado(true);
        const falha = await executar("POST", { nome: nome.trim(), email: email.trim(), papel }, email.trim());
        setOcupado(false);
        setErro(falha);
        if (!falha) {
          setNome("");
          setEmail("");
        }
      }}
    >
      <p className="font-medium">Novo usuário</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="novo-nome" className="mb-1 block text-[13px] text-texto-2">Nome (aparece em “quem fez”)</label>
          <input id="novo-nome" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Rogers" className={CAMPO} />
        </div>
        <div>
          <label htmlFor="novo-email" className="mb-1 block text-[13px] text-texto-2">E-mail</label>
          <input id="novo-email" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com.br" className={CAMPO} />
        </div>
      </div>
      <div>
        <label htmlFor="novo-papel" className="mb-1 block text-[13px] text-texto-2">Perfil</label>
        <SeletorPapel id="novo-papel" valor={papel} onMudar={setPapel} />
      </div>
      {erro && <p className="text-sm text-critico">{erro}</p>}
      <button type="submit" disabled={ocupado} className={`${BOTAO} self-start`}>
        {ocupado ? "Criando…" : "Criar usuário"}
      </button>
    </form>
  );
}
