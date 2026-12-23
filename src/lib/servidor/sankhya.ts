// Cliente do Sankhya (API Gateway, login OAuth com Client ID, Client Secret e X-Token).
// Só LEITURA: consultas SQL que começam com SELECT. Nunca grava nada no Sankhya.
import "server-only";
import { obterSegredo } from "./segredos";

const BASE = "https://api.sankhya.com.br";
const TEMPO_LIMITE_MS = 30_000;

export class ErroSankhya extends Error {
  constructor(
    public etapa: "chaves" | "login" | "consulta",
    mensagem: string,
  ) {
    super(mensagem);
  }
}

/** O Sankhya às vezes responde em Latin-1: lê como UTF-8 e, se não for válido, como Latin-1. */
async function lerTexto(r: Response): Promise<string> {
  const bytes = await r.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("latin1").decode(bytes);
  }
}

let tokenEmCache: { valor: string; ate: number } | null = null;

/** Resumo seguro de uma resposta de erro (sem ecoar nada que pareça chave). */
async function resumoErro(r: Response): Promise<string> {
  const texto = (await lerTexto(r).catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
  return `HTTP ${r.status}${texto ? `: ${texto}` : ""}`;
}

async function obterToken(): Promise<string> {
  if (tokenEmCache && tokenEmCache.ate > Date.now()) return tokenEmCache.valor;

  const [id, segredo, xToken] = await Promise.all([
    obterSegredo("SANKHYA_CLIENT_ID"),
    obterSegredo("SANKHYA_CLIENT_SECRET"),
    obterSegredo("SANKHYA_X_TOKEN"),
  ]);
  if (!id || !segredo || !xToken) throw new ErroSankhya("chaves", "Faltam chaves do Sankhya no Cofre (Client ID, Client Secret e X-Token).");

  const r = await fetch(`${BASE}/authenticate`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Token": xToken, Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: segredo }),
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    cache: "no-store",
  }).catch((e: unknown) => {
    throw new ErroSankhya("login", `Sem resposta do Sankhya (${e instanceof Error ? e.name : "erro de rede"}).`);
  });
  if (!r.ok) throw new ErroSankhya("login", `O Sankhya recusou o login. ${await resumoErro(r)}`);

  const json = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new ErroSankhya("login", "O Sankhya respondeu sem token de acesso.");
  const segundos = Number(json.expires_in) > 0 ? Number(json.expires_in) : 300;
  tokenEmCache = { valor: json.access_token, ate: Date.now() + (segundos - 30) * 1000 };
  return json.access_token;
}

export type Linha = Record<string, string | number | null>;

/** Roda uma consulta SQL de leitura no Sankhya e devolve as linhas com o nome de cada coluna. */
export async function consultar(sql: string): Promise<Linha[]> {
  if (!/^\s*select\s/i.test(sql) || /;\s*\S/.test(sql)) throw new ErroSankhya("consulta", "Só consultas SELECT são permitidas.");
  const token = await obterToken();

  const r = await fetch(`${BASE}/gateway/v1/mge/service.sbr?serviceName=DbExplorerSP.executeQuery&outputType=json`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ serviceName: "DbExplorerSP.executeQuery", requestBody: { sql } }),
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    cache: "no-store",
  }).catch((e: unknown) => {
    throw new ErroSankhya("consulta", `Sem resposta do Sankhya (${e instanceof Error ? e.name : "erro de rede"}).`);
  });
  if (r.status === 401) tokenEmCache = null;
  if (!r.ok) throw new ErroSankhya("consulta", `A consulta falhou. ${await resumoErro(r)}`);

  const json = (await lerTexto(r).then((t) => JSON.parse(t)).catch(() => null)) as {
    status?: string;
    statusMessage?: string;
    responseBody?: { fieldsMetadata?: { name: string }[]; rows?: (string | number | null)[][] };
  } | null;
  if (!json) throw new ErroSankhya("consulta", "Resposta do Sankhya em formato inesperado.");
  if (json.status !== undefined && String(json.status) !== "1") {
    throw new ErroSankhya("consulta", `O Sankhya recusou a consulta: ${(json.statusMessage ?? "sem detalhe").slice(0, 300)}`);
  }
  const campos = json.responseBody?.fieldsMetadata?.map((f) => f.name) ?? [];
  return (json.responseBody?.rows ?? []).map((linha) => Object.fromEntries(campos.map((c, i) => [c, linha[i] ?? null])));
}
