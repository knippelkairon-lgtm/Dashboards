// Concluídos: ler (GET), concluir (POST) e desfazer nos primeiros minutos (DELETE). Tudo exige login.
import { telasDeRegistro } from "@/lib/papeis";
import { ErroAcesso, exigirTela, exigirUsuario, ipDe, verificarOrigem } from "@/lib/servidor/auth";
import { desfazer, ErroRegistro, listarRegistros, registrar, validarNovo } from "@/lib/servidor/registros";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

const SEM_CACHE = { "Cache-Control": "no-store" };

function erro(e: unknown) {
  if (e instanceof ErroRegistro || e instanceof ErroAcesso) {
    return Response.json({ ok: false, mensagem: e.message }, { status: e.status, headers: SEM_CACHE });
  }
  console.error("[registros]", e);
  return Response.json({ ok: false, mensagem: "Erro inesperado" }, { status: 500, headers: SEM_CACHE });
}

export async function GET(req: Request) {
  // Sem banco (ex.: rodando no PC sem as chaves): o navegador guarda localmente.
  if (!supabaseConfigurado()) return Response.json({ modo: "local" }, { headers: SEM_CACHE });
  try {
    const usuario = await exigirUsuario(req);
    // Cada perfil só recebe os concluídos das telas que pode ver.
    const registros = await listarRegistros(telasDeRegistro(usuario.papel));
    return Response.json({ modo: "banco", registros }, { headers: SEM_CACHE });
  } catch (e) {
    return erro(e);
  }
}

export async function POST(req: Request) {
  try {
    verificarOrigem(req);
    if (!supabaseConfigurado()) throw new ErroRegistro(503, "Banco não configurado");
    const corpo = await req.json().catch(() => null);
    const novo = validarNovo(corpo);
    const usuario = await exigirTela(req, novo.tela);
    const registro = await registrar(novo, usuario, ipDe(req));
    return Response.json({ ok: true, registro }, { headers: SEM_CACHE });
  } catch (e) {
    return erro(e);
  }
}

export async function DELETE(req: Request) {
  try {
    verificarOrigem(req);
    if (!supabaseConfigurado()) throw new ErroRegistro(503, "Banco não configurado");
    const usuario = await exigirUsuario(req);
    await desfazer(new URL(req.url).searchParams.get("id") ?? "", usuario);
    return Response.json({ ok: true }, { headers: SEM_CACHE });
  } catch (e) {
    return erro(e);
  }
}
