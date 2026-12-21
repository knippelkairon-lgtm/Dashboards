// Usuários das telas. Só administradores com verificação em duas etapas.
import { ErroAcesso, exigirAdmin, ipDe, type Admin } from "@/lib/servidor/auth";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";
import {
  alterarUsuario,
  criarUsuario,
  ErroUsuario,
  listarUsuarios,
  redefinirSenha,
  removerUsuario,
  ultimasAlteracoesUsuarios,
} from "@/lib/servidor/usuarios";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" };

function resposta(corpo: unknown, status = 200) {
  return Response.json(corpo, { status, headers: SEM_CACHE });
}

async function lerCorpo(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.includes("application/json")) throw new ErroAcesso(415, "Formato inválido");
  const texto = await req.text();
  if (texto.length > 4096) throw new ErroAcesso(413, "Requisição grande demais");
  try {
    const c = JSON.parse(texto);
    if (!c || typeof c !== "object") throw new Error();
    return c;
  } catch {
    throw new ErroAcesso(400, "JSON inválido");
  }
}

async function comAdmin(req: Request, acao: (admin: Admin) => Promise<Response>) {
  if (!supabaseConfigurado()) return resposta({ erro: "O banco de dados (Supabase) ainda não foi ligado." }, 503);
  try {
    return await acao(await exigirAdmin(req));
  } catch (e) {
    if (e instanceof ErroAcesso || e instanceof ErroUsuario) return resposta({ erro: e.message }, e.status);
    console.error("[usuarios]", e instanceof Error ? e.message : "erro");
    return resposta({ erro: "Erro interno" }, 500);
  }
}

export async function GET(req: Request) {
  return comAdmin(req, async () => resposta({ usuarios: await listarUsuarios(), auditoria: await ultimasAlteracoesUsuarios() }));
}

/** Cria usuário. Devolve a senha temporária uma única vez. */
export async function POST(req: Request) {
  return comAdmin(req, async (admin) => resposta({ ok: true, ...(await criarUsuario(await lerCorpo(req), admin, ipDe(req))) }));
}

/** Altera nome/perfil, ou gera nova senha temporária ({ id, redefinirSenha: true }). */
export async function PATCH(req: Request) {
  return comAdmin(req, async (admin) => {
    const corpo = await lerCorpo(req);
    if (corpo.redefinirSenha === true) return resposta({ ok: true, ...(await redefinirSenha(String(corpo.id ?? ""), admin, ipDe(req))) });
    await alterarUsuario(corpo, admin, ipDe(req));
    return resposta({ ok: true });
  });
}

export async function DELETE(req: Request) {
  return comAdmin(req, async (admin) => {
    const corpo = await lerCorpo(req);
    await removerUsuario(String(corpo.id ?? ""), admin, ipDe(req));
    return resposta({ ok: true });
  });
}
