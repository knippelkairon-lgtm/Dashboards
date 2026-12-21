// Lista FECHADA de chaves que podem ser salvas pela tela de Configurações.
// Qualquer nome fora desta lista é recusado pelo servidor.

export interface DefinicaoSegredo {
  nome: string;
  rotulo: string;
  grupo: "Claude (IA)" | "Sankhya";
  ajuda: string;
  /** Validação básica do formato (no navegador e de novo no servidor). */
  padrao?: RegExp;
  mensagemPadrao?: string;
}

export const CATALOGO_SEGREDOS: DefinicaoSegredo[] = [
  {
    nome: "ANTHROPIC_API_KEY",
    rotulo: "Chave da API do Claude",
    grupo: "Claude (IA)",
    ajuda: "Gerada em console.anthropic.com → API Keys. Começa com sk-ant-.",
    padrao: /^sk-ant-[A-Za-z0-9_-]{20,}$/,
    mensagemPadrao: "A chave do Claude começa com sk-ant-",
  },
  {
    nome: "SANKHYA_URL",
    rotulo: "Endereço (URL) da API",
    grupo: "Sankhya",
    ajuda: "Endereço do ambiente Sankhya. Precisa começar com https://",
    padrao: /^https:\/\/[^\s]+$/,
    mensagemPadrao: "Use um endereço que comece com https://",
  },
  { nome: "SANKHYA_TOKEN", rotulo: "Token de integração", grupo: "Sankhya", ajuda: "Token fornecido pelo administrador do Sankhya." },
  { nome: "SANKHYA_APPKEY", rotulo: "AppKey", grupo: "Sankhya", ajuda: "Chave do aplicativo cadastrado no Sankhya." },
  { nome: "SANKHYA_USUARIO", rotulo: "Usuário da integração", grupo: "Sankhya", ajuda: "Usuário criado só para a integração (sem permissão de alterar dados)." },
  { nome: "SANKHYA_SENHA", rotulo: "Senha do usuário da integração", grupo: "Sankhya", ajuda: "Senha do usuário acima." },
];

export const TAMANHO_MAXIMO_SEGREDO = 4096;

export function definicao(nome: string): DefinicaoSegredo | undefined {
  return CATALOGO_SEGREDOS.find((s) => s.nome === nome);
}

/** Retorna a mensagem de erro, ou null se o valor é aceitável. */
export function validarSegredo(nome: string, valor: string): string | null {
  const def = definicao(nome);
  if (!def) return "Chave desconhecida";
  if (!valor) return "Preencha o valor";
  if (valor.length > TAMANHO_MAXIMO_SEGREDO) return "Valor grande demais";
  if (/[\u0000-\u001f\u007f]/.test(valor)) return "O valor contém caracteres inválidos";
  if (def.padrao && !def.padrao.test(valor)) return def.mensagemPadrao ?? "Formato inválido";
  return null;
}

export interface StatusSegredo {
  nome: string;
  configurado: boolean;
  origem: "banco" | "vercel" | null;
  final?: string; // últimos 4 caracteres, para conferência
  atualizadoEm?: string;
  atualizadoPor?: string;
}
