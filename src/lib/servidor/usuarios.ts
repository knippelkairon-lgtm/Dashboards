import "server-only";
import { randomInt } from "node:crypto";
import { ehPapel, type Papel } from "@/lib/papeis";
import type { Admin } from "./auth";
import { registrarTentativaEVerificarLimite } from "./segredos";
import { supabaseAdmin } from "./supabase-admin";

/**
 * Usuários das telas. Criados só pelo administrador (com verificação em duas etapas).
 * Perfil e nome ficam em app_metadata: o próprio usuário não consegue alterar.
 */

export interface UsuarioLista {
  id: string;
  email: string;
  nome: string;
  papel: Papel | null;
  trocarSenha: boolean;
  ultimoAcesso: string | null;
  criadoEm: string;
}

export class ErroUsuario extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

const AUDITORIA = "usuarios_auditoria";
// Sem 0/O, 1/l/I: fácil de ditar por telefone.
const ALFABETO = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function senhaTemporaria(): string {
  let s = "";
  for (let i = 0; i < 12; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s;
}

export function validarSenha(senha: unknown): string {
  if (typeof senha !== "string" || senha.length < 8) throw new ErroUsuario(400, "A senha precisa ter pelo menos 8 caracteres");
  if (senha.length > 72) throw new ErroUsuario(400, "Senha longa demais (máximo 72 caracteres)");
  return senha;
}

function validarNome(v: unknown): string {
  if (typeof v !== "string") throw new ErroUsuario(400, "Nome inválido");
  const t = v.trim();
  if (!t || t.length > 80 || /[\u0000-\u001f\u007f<>]/.test(t)) throw new ErroUsuario(400, "Nome inválido");
  return t;
}

function validarEmail(v: unknown): string {
  if (typeof v !== "string") throw new ErroUsuario(400, "E-mail inválido");
  const t = v.trim().toLowerCase();
  if (t.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) throw new ErroUsuario(400, "E-mail inválido");
  return t;
}

function validarPapel(v: unknown): Papel {
  if (!ehPapel(v)) throw new ErroUsuario(400, "Perfil inválido");
  return v;
}

async function limite(admin: Admin) {
  if (!(await registrarTentativaEVerificarLimite(admin.id))) {
    throw new ErroUsuario(429, "Muitas alterações seguidas. Aguarde alguns minutos.");
  }
}

async function auditar(acao: string, alvo: string, detalhe: string, admin: Admin, ip: string) {
  const { error } = await supabaseAdmin().from(AUDITORIA).insert({ acao, alvo_email: alvo, detalhe, admin_email: admin.email, ip });
  if (error) console.error("[usuarios] auditoria não gravada (rode a atualização 03 do banco)", error.message);
}

export async function listarUsuarios(): Promise<UsuarioLista[]> {
  const todos: UsuarioLista[] = [];
  for (let pagina = 1; pagina <= 10; pagina++) {
    const { data, error } = await supabaseAdmin().auth.admin.listUsers({ page: pagina, perPage: 200 });
    if (error) throw new ErroUsuario(500, "Não foi possível ler os usuários");
    for (const u of data.users) {
      const meta = u.app_metadata ?? {};
      todos.push({
        id: u.id,
        email: u.email ?? "",
        nome: typeof meta.nome === "string" ? meta.nome : "",
        papel: ehPapel(meta.role) ? meta.role : null,
        trocarSenha: meta.trocar_senha === true,
        ultimoAcesso: u.last_sign_in_at ?? null,
        criadoEm: u.created_at,
      });
    }
    if (data.users.length < 200) break;
  }
  return todos.sort((a, b) => (a.nome || a.email).localeCompare(b.nome || b.email, "pt-BR"));
}

async function buscar(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErroUsuario(400, "Usuário inválido");
  const { data, error } = await supabaseAdmin().auth.admin.getUserById(id);
  if (error || !data.user) throw new ErroUsuario(404, "Usuário não encontrado");
  return data.user;
}

/** Cria o usuário com uma senha temporária, que ele troca no primeiro acesso. Devolve a senha uma única vez. */
export async function criarUsuario(corpo: Record<string, unknown>, admin: Admin, ip: string) {
  const nome = validarNome(corpo.nome);
  const email = validarEmail(corpo.email);
  const papel = validarPapel(corpo.papel);
  await limite(admin);
  const senha = senhaTemporaria();
  const { data, error } = await supabaseAdmin().auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    app_metadata: { role: papel, nome, trocar_senha: true },
  });
  if (error || !data.user) {
    const jaExiste = /already|registered|exists/i.test(error?.message ?? "");
    throw new ErroUsuario(jaExiste ? 409 : 500, jaExiste ? "Já existe um usuário com este e-mail" : "Não foi possível criar o usuário");
  }
  await auditar("criou", email, papel, admin, ip);
  return { senha };
}

/** Muda nome e/ou perfil. O administrador não pode tirar o próprio acesso de administrador. */
export async function alterarUsuario(corpo: Record<string, unknown>, admin: Admin, ip: string) {
  const u = await buscar(String(corpo.id ?? ""));
  const meta = { ...(u.app_metadata ?? {}) };
  const mudancas: string[] = [];
  if (corpo.nome !== undefined) {
    meta.nome = validarNome(corpo.nome);
    mudancas.push(`nome: ${meta.nome}`);
  }
  if (corpo.papel !== undefined) {
    const papel = validarPapel(corpo.papel);
    if (u.id === admin.id && papel !== "admin") throw new ErroUsuario(400, "Você não pode tirar o seu próprio acesso de administrador");
    meta.role = papel;
    mudancas.push(`perfil: ${papel}`);
  }
  if (!mudancas.length) throw new ErroUsuario(400, "Nada para alterar");
  await limite(admin);
  const { error } = await supabaseAdmin().auth.admin.updateUserById(u.id, { app_metadata: meta });
  if (error) throw new ErroUsuario(500, "Não foi possível alterar");
  await auditar("alterou", u.email ?? "", mudancas.join(", "), admin, ip);
}

/** Gera uma nova senha temporária (usuário esqueceu a senha). */
export async function redefinirSenha(id: string, admin: Admin, ip: string) {
  const u = await buscar(id);
  await limite(admin);
  const senha = senhaTemporaria();
  const { error } = await supabaseAdmin().auth.admin.updateUserById(u.id, {
    password: senha,
    app_metadata: { ...(u.app_metadata ?? {}), trocar_senha: true },
  });
  if (error) throw new ErroUsuario(500, "Não foi possível redefinir a senha");
  await auditar("redefiniu senha", u.email ?? "", "", admin, ip);
  return { senha };
}

export async function removerUsuario(id: string, admin: Admin, ip: string) {
  const u = await buscar(id);
  if (u.id === admin.id) throw new ErroUsuario(400, "Você não pode remover o seu próprio usuário");
  await limite(admin);
  const { error } = await supabaseAdmin().auth.admin.deleteUser(u.id);
  if (error) throw new ErroUsuario(500, "Não foi possível remover. Confira se a atualização 03 do banco foi rodada.");
  await auditar("removeu", u.email ?? "", "", admin, ip);
}

/** O próprio usuário troca a senha (obrigatório no primeiro acesso). */
export async function trocarPropriaSenha(id: string, senha: string) {
  const u = await buscar(id);
  const { error } = await supabaseAdmin().auth.admin.updateUserById(u.id, {
    password: senha,
    app_metadata: { ...(u.app_metadata ?? {}), trocar_senha: false },
  });
  if (error) throw new ErroUsuario(500, "Não foi possível trocar a senha");
}

export async function ultimasAlteracoesUsuarios(qtd = 20) {
  const { data } = await supabaseAdmin()
    .from(AUDITORIA)
    .select("acao, alvo_email, detalhe, admin_email, ip, criado_em")
    .order("criado_em", { ascending: false })
    .limit(qtd);
  return data ?? [];
}
