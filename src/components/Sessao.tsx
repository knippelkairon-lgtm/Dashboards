"use client";
// Porta de entrada: só mostra as telas para quem fez login e tem perfil com acesso a elas.
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ehPapel, podeVer, telaInicial, type Papel } from "@/lib/papeis";
import { limparRegistros } from "@/lib/registro";
import { buscar, EVENTO_SESSAO_EXPIRADA } from "@/lib/sessao";
import { supabaseNavegador, supabaseNavegadorDisponivel } from "@/lib/supabase-navegador";
import { Logo } from "./Logo";

export interface UsuarioSessao {
  email: string;
  nome: string;
  papel: Papel;
}

interface ValorSessao {
  /** null = rodando sem banco (PC de desenvolvimento): tudo liberado, sem login. */
  usuario: UsuarioSessao | null;
  sair: () => Promise<void>;
  abrirTrocaSenha: () => void;
}

const Contexto = createContext<ValorSessao>({ usuario: null, sair: async () => {}, abrirTrocaSenha: () => {} });

export function useSessao() {
  return useContext(Contexto);
}

type Estado =
  | { etapa: "carregando" }
  | { etapa: "sem-banco" }
  | { etapa: "login" }
  | { etapa: "sem-perfil"; email: string }
  | { etapa: "trocar-senha"; usuario: UsuarioSessao; obrigatorio: boolean }
  | { etapa: "ok"; usuario: UsuarioSessao };

const CAMPO =
  "w-full rounded border border-borda-forte bg-fundo px-4 py-3 text-base outline-none focus:border-dourado disabled:opacity-50";
const BOTAO =
  "w-full rounded bg-texto px-5 py-3 text-base font-medium text-fundo hover:bg-white disabled:opacity-40";

export function Sessao({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<Estado>(() =>
    supabaseNavegadorDisponivel() ? { etapa: "carregando" } : { etapa: "sem-banco" },
  );
  const caminho = usePathname();
  const router = useRouter();

  const avaliar = useCallback(async () => {
    if (!supabaseNavegadorDisponivel()) return;
    const sb = supabaseNavegador();
    const { data: sessao } = await sb.auth.getSession();
    if (!sessao.session) return setEstado({ etapa: "login" });
    // getUser consulta o servidor: pega o perfil atualizado (o admin pode ter mudado).
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) {
      await sb.auth.signOut().catch(() => {});
      limparRegistros();
      return setEstado({ etapa: "login" });
    }
    const meta = data.user.app_metadata ?? {};
    const email = data.user.email ?? "";
    if (!ehPapel(meta.role)) return setEstado({ etapa: "sem-perfil", email });
    const usuario: UsuarioSessao = {
      email,
      nome: typeof meta.nome === "string" && meta.nome.trim() ? meta.nome.trim() : email,
      papel: meta.role,
    };
    if (meta.trocar_senha === true) return setEstado({ etapa: "trocar-senha", usuario, obrigatorio: true });
    setEstado({ etapa: "ok", usuario });
  }, []);

  const sair = useCallback(async () => {
    if (supabaseNavegadorDisponivel()) await supabaseNavegador().auth.signOut().catch(() => {});
    limparRegistros();
    setEstado({ etapa: "login" });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- verificação inicial da sessão
    avaliar();
    const aoExpirar = () => void avaliar();
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
    return () => window.removeEventListener(EVENTO_SESSAO_EXPIRADA, aoExpirar);
  }, [avaliar]);

  const usuarioOk = estado.etapa === "ok" ? estado.usuario : null;
  const semAcesso = usuarioOk !== null && !podeVer(usuarioOk.papel, caminho);

  // Página fora do perfil: leva para a primeira tela que a pessoa pode ver.
  useEffect(() => {
    if (usuarioOk && semAcesso) router.replace(telaInicial(usuarioOk.papel));
  }, [usuarioOk, semAcesso, router]);

  const abrirTrocaSenha = useCallback(() => {
    if (usuarioOk) setEstado({ etapa: "trocar-senha", usuario: usuarioOk, obrigatorio: false });
  }, [usuarioOk]);

  switch (estado.etapa) {
    case "carregando":
      return <Moldura><p className="text-center text-texto-2">Verificando acesso…</p></Moldura>;
    case "login":
      return <Login onEntrou={avaliar} />;
    case "sem-perfil":
      return (
        <Moldura>
          <p className="text-lg">Seu usuário ainda não tem acesso a nenhuma tela.</p>
          <p className="text-texto-2">
            Conectado como {estado.email}. Peça ao administrador para definir o seu perfil em Configurações.
          </p>
          <button onClick={sair} className={BOTAO}>Sair</button>
        </Moldura>
      );
    case "trocar-senha":
      return (
        <TrocarSenha
          usuario={estado.usuario}
          obrigatorio={estado.obrigatorio}
          onPronto={avaliar}
          onCancelar={() => setEstado({ etapa: "ok", usuario: estado.usuario })}
          onSair={sair}
        />
      );
    case "sem-banco":
      return <Contexto.Provider value={{ usuario: null, sair, abrirTrocaSenha }}>{children}</Contexto.Provider>;
    case "ok":
      if (semAcesso) return <Moldura><p className="text-center text-texto-2">Abrindo…</p></Moldura>;
      return <Contexto.Provider value={{ usuario: estado.usuario, sair, abrirTrocaSenha }}>{children}</Contexto.Provider>;
  }
}

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-5">
        <Logo altura="56px" />
        {children}
      </div>
    </div>
  );
}

function Login({ onEntrou }: { onEntrou: () => void }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  return (
    <Moldura>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setOcupado(true);
          setErro(null);
          const { error } = await supabaseNavegador().auth.signInWithPassword({ email: email.trim(), password: senha });
          setOcupado(false);
          setSenha("");
          // Mensagem genérica: não revela se o e-mail existe.
          if (error) return setErro(/rate|many/i.test(error.message) ? "Muitas tentativas. Espere alguns minutos." : "E-mail ou senha incorretos.");
          onEntrou();
        }}
      >
        <h1 className="titulo text-3xl">Entrar</h1>
        <label className="sr-only" htmlFor="login-email">E-mail</label>
        <input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" autoComplete="username" className={CAMPO} />
        <label className="sr-only" htmlFor="login-senha">Senha</label>
        <input id="login-senha" type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Senha" autoComplete="current-password" className={CAMPO} />
        {erro && <p role="alert" className="text-sm text-critico">{erro}</p>}
        <button type="submit" disabled={ocupado} className={BOTAO}>
          {ocupado ? "Entrando…" : "Entrar"}
        </button>
        <p className="text-sm text-texto-2">Esqueceu a senha? Peça ao administrador uma senha nova.</p>
      </form>
    </Moldura>
  );
}

function TrocarSenha({
  usuario,
  obrigatorio,
  onPronto,
  onCancelar,
  onSair,
}: {
  usuario: UsuarioSessao;
  obrigatorio: boolean;
  onPronto: () => void;
  onCancelar: () => void;
  onSair: () => void;
}) {
  const [senha, setSenha] = useState("");
  const [repetir, setRepetir] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  return (
    <Moldura>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
          if (senha !== repetir) return setErro("As duas senhas não são iguais.");
          setOcupado(true);
          setErro(null);
          const r = await buscar("/api/conta/senha", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ senha }),
          });
          const corpo = await r.json().catch(() => ({}));
          if (!r.ok) {
            setOcupado(false);
            return setErro(corpo.mensagem ?? "Não foi possível trocar a senha.");
          }
          // Entra de novo com a senha nova: a sessão passa a ter o perfil atualizado.
          await supabaseNavegador().auth.signInWithPassword({ email: usuario.email, password: senha });
          setOcupado(false);
          onPronto();
        }}
      >
        <h1 className="titulo text-3xl">{obrigatorio ? "Crie sua senha" : "Trocar senha"}</h1>
        <p className="text-texto-2">
          {obrigatorio
            ? `Olá, ${usuario.nome}. Este é o seu primeiro acesso: troque a senha temporária por uma só sua.`
            : "Escolha uma senha nova, com pelo menos 8 caracteres."}
        </p>
        <label className="sr-only" htmlFor="nova-senha">Nova senha</label>
        <input id="nova-senha" type="password" required minLength={8} maxLength={72} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Nova senha (mínimo 8)" autoComplete="new-password" className={CAMPO} />
        <label className="sr-only" htmlFor="repetir-senha">Repita a nova senha</label>
        <input id="repetir-senha" type="password" required maxLength={72} value={repetir} onChange={(e) => setRepetir(e.target.value)} placeholder="Repita a nova senha" autoComplete="new-password" className={CAMPO} />
        {erro && <p role="alert" className="text-sm text-critico">{erro}</p>}
        <button type="submit" disabled={ocupado} className={BOTAO}>
          {ocupado ? "Salvando…" : "Salvar senha"}
        </button>
        <button type="button" onClick={obrigatorio ? onSair : onCancelar} className="py-2 text-sm text-texto-2 hover:text-texto">
          {obrigatorio ? "Sair" : "Cancelar"}
        </button>
      </form>
    </Moldura>
  );
}
