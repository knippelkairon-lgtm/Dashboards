import "server-only";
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
  const cabecalho = req.headers.get("authorization") ?? "";
  const token = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : "";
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

export function ipDe(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "desconhecido";
}
