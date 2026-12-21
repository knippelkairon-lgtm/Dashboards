import "server-only";
import { ehPapel, telasDeRegistro, type Papel, type TelaRegistro } from "@/lib/papeis";
import { supabaseAdmin } from "./supabase-admin";

export interface Admin {
  id: string;
  email: string;
}

export class ErroAcesso extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

function claimsDoToken(token: string): Record<string, unknown> {
  const parte = token.split(".")[1];
  if (!parte) return {};
  try {
    return JSON.parse(Buffer.from(parte, "base64url").toString("utf8"));
  } catch {
    return {};
  }
}

/** Mesma origem: bloqueia chamadas de outros sites. */
export function verificarOrigem(req: Request) {
  const origem = req.headers.get("origin");
  if (!origem) return; // chamadas sem Origin (mesmo site em GET) são aceitas; escrita exige token de qualquer forma
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host || new URL(origem).host !== host) throw new ErroAcesso(403, "Origem não permitida");
}

/**
 * Exige: (1) sessão válida no Supabase, (2) papel "admin" em app_metadata
 * (só pode ser definido pelo servidor/SQL, nunca pelo próprio usuário) e
 * (3) verificação em duas etapas concluída (aal2).
 */
export async function exigirAdmin(req: Request): Promise<Admin> {
  verificarOrigem(req);
  const token = tokenDe(req);
  if (!token) throw new ErroAcesso(401, "Faça login");

  // getUser valida o token no próprio Supabase (assinatura, expiração, sessão revogada).
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) throw new ErroAcesso(401, "Sessão inválida ou expirada");

  const usuario = data.user;
  if (usuario.app_metadata?.role !== "admin") throw new ErroAcesso(403, "Apenas administradores");

  const claims = claimsDoToken(token);
  if (claims.aal !== "aal2") throw new ErroAcesso(403, "Confirme o código de verificação em duas etapas");

  return { id: usuario.id, email: usuario.email ?? "" };
}

export interface Usuario {
  id: string;
  email: string;
  nome: string;
  papel: Papel;
}

function tokenDe(req: Request): string {
  const cabecalho = req.headers.get("authorization") ?? "";
  return cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : "";
}

/** Exige login válido e um perfil conhecido (quem não tem perfil não entra em nada). */
export async function exigirUsuario(req: Request): Promise<Usuario> {
  const token = tokenDe(req);
  if (!token) throw new ErroAcesso(401, "Faça login");
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) throw new ErroAcesso(401, "Sessão inválida ou expirada");
  const meta = data.user.app_metadata ?? {};
  if (!ehPapel(meta.role)) throw new ErroAcesso(403, "Usuário sem perfil de acesso");
  const email = data.user.email ?? "";
  const nome = typeof meta.nome === "string" && meta.nome.trim() ? meta.nome.trim() : email;
  return { id: data.user.id, email, nome, papel: meta.role };
}

/** Exige login com acesso aos dados de uma tela (compras ou trade). */
export async function exigirTela(req: Request, tela: TelaRegistro): Promise<Usuario> {
  const usuario = await exigirUsuario(req);
  if (!telasDeRegistro(usuario.papel).includes(tela)) throw new ErroAcesso(403, "Sem acesso a esta tela");
  return usuario;
}

export function ipDe(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "desconhecido";
}
