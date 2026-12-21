import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Criptografia das chaves salvas pela tela de Configurações.
 * AES-256-GCM (confidencialidade + integridade). A chave mestra fica SÓ na Vercel
 * (variável SEGREDOS_CHAVE_MESTRA, 32 bytes em base64) e nunca vai para o banco nem para o navegador.
 * O nome do segredo entra como "dado autenticado": um valor cifrado não pode ser trocado de lugar.
 */

const VERSAO = "v1";

function chaveMestra(): Buffer {
  const bruta = process.env.SEGREDOS_CHAVE_MESTRA;
  if (!bruta) throw new Error("SEGREDOS_CHAVE_MESTRA não configurada");
  const chave = Buffer.from(bruta, "base64");
  if (chave.length !== 32) throw new Error("SEGREDOS_CHAVE_MESTRA inválida (precisa ter 32 bytes em base64)");
  return chave;
}

export function criptoDisponivel(): boolean {
  try {
    chaveMestra();
    return true;
  } catch {
    return false;
  }
}

export function cifrar(nome: string, valor: string): string {
  const iv = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", chaveMestra(), iv);
  cifra.setAAD(Buffer.from(nome, "utf8"));
  const dados = Buffer.concat([cifra.update(valor, "utf8"), cifra.final()]);
  const tag = cifra.getAuthTag();
  return [VERSAO, iv.toString("base64"), tag.toString("base64"), dados.toString("base64")].join(".");
}

export function decifrar(nome: string, pacote: string): string {
  const [versao, iv, tag, dados] = pacote.split(".");
  if (versao !== VERSAO || !iv || !tag || !dados) throw new Error("Formato de segredo inválido");
  const decifra = createDecipheriv("aes-256-gcm", chaveMestra(), Buffer.from(iv, "base64"));
  decifra.setAAD(Buffer.from(nome, "utf8"));
  decifra.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decifra.update(Buffer.from(dados, "base64")), decifra.final()]).toString("utf8");
}
