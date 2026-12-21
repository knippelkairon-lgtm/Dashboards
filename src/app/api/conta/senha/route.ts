// O próprio usuário troca a senha (obrigatório no primeiro acesso, com a senha temporária).
import { ErroAcesso, exigirUsuario, verificarOrigem } from "@/lib/servidor/auth";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";
import { ErroUsuario, trocarPropriaSenha, validarSenha } from "@/lib/servidor/usuarios";

const SEM_CACHE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  try {
    verificarOrigem(req);
    if (!supabaseConfigurado()) throw new ErroUsuario(503, "Banco não configurado");
    const usuario = await exigirUsuario(req);
    const corpo = await req.json().catch(() => null);
    const senha = validarSenha(corpo?.senha);
    await trocarPropriaSenha(usuario.id, senha);
    return Response.json({ ok: true }, { headers: SEM_CACHE });
  } catch (e) {
    if (e instanceof ErroAcesso || e instanceof ErroUsuario) {
      return Response.json({ ok: false, mensagem: e.message }, { status: e.status, headers: SEM_CACHE });
    }
    console.error("[conta/senha]", e);
    return Response.json({ ok: false, mensagem: "Erro inesperado" }, { status: 500, headers: SEM_CACHE });
  }
}
