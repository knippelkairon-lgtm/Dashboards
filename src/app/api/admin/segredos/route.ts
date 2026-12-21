// Chaves de integração (Claude, Sankhya). Só administradores com verificação em duas etapas.
// O valor NUNCA é devolvido: a tela só vê se está configurado e, no máximo, os 4 últimos caracteres.
import { definicao, validarSegredo } from "@/lib/catalogo-segredos";
import { ErroAcesso, exigirAdmin, ipDe } from "@/lib/servidor/auth";
import { criptoDisponivel } from "@/lib/servidor/cripto";
import { listarStatus, removerSegredo, salvarSegredo, ultimasAlteracoes } from "@/lib/servidor/segredos";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" };

function resposta(corpo: unknown, status = 200) {
  return Response.json(corpo, { status, headers: SEM_CACHE });
}

function prontoParaUso(): Response | null {
  if (!supabaseConfigurado()) return resposta({ erro: "O banco de dados (Supabase) ainda não foi ligado." }, 503);
  if (!criptoDisponivel()) return resposta({ erro: "A chave mestra de criptografia não está configurada na Vercel." }, 503);
  return null;
}

async function comAdmin(req: Request, acao: (admin: { id: string; email: string }) => Promise<Response>) {
  const bloqueio = prontoParaUso();
  if (bloqueio) return bloqueio;
  try {
    const admin = await exigirAdmin(req);
    return await acao(admin);
  } catch (e) {
    if (e instanceof ErroAcesso) return resposta({ erro: e.message }, e.status);
    console.error("[segredos]", e instanceof Error ? e.message : "erro");
    return resposta({ erro: "Erro interno" }, 500);
  }
}

async function lerCorpo(req: Request): Promise<{ nome?: unknown; valor?: unknown }> {
  if (!req.headers.get("content-type")?.includes("application/json")) throw new ErroAcesso(415, "Formato inválido");
  const texto = await req.text();
  if (texto.length > 8192) throw new ErroAcesso(413, "Requisição grande demais");
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroAcesso(400, "JSON inválido");
  }
}

export async function GET(req: Request) {
  return comAdmin(req, async () => resposta({ segredos: await listarStatus(), auditoria: await ultimasAlteracoes() }));
}

export async function PUT(req: Request) {
  return comAdmin(req, async (admin) => {
    const { nome, valor } = await lerCorpo(req);
    if (typeof nome !== "string" || !definicao(nome)) return resposta({ erro: "Chave desconhecida" }, 400);
    if (typeof valor !== "string") return resposta({ erro: "Valor inválido" }, 400);
    const limpo = valor.trim();
    const erro = validarSegredo(nome, limpo);
    if (erro) return resposta({ erro }, 400);
    const r = await salvarSegredo(nome, limpo, admin, ipDe(req));
    return r.ok ? resposta({ ok: true }) : resposta({ erro: r.mensagem }, r.status);
  });
}

export async function DELETE(req: Request) {
  return comAdmin(req, async (admin) => {
    const { nome } = await lerCorpo(req);
    if (typeof nome !== "string" || !definicao(nome)) return resposta({ erro: "Chave desconhecida" }, 400);
    const r = await removerSegredo(nome, admin, ipDe(req));
    return r.ok ? resposta({ ok: true }) : resposta({ erro: r.mensagem }, r.status);
  });
}
