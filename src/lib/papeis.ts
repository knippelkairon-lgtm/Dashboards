// Perfis de acesso. O perfil fica em app_metadata.role no Supabase: só o servidor consegue mudar.

export type Papel = "admin" | "chefia" | "compras" | "trade" | "tv";
export type TelaRegistro = "compras" | "trade";

export const PAPEIS: { id: Papel; rotulo: string; descricao: string }[] = [
  { id: "compras", rotulo: "Compras", descricao: "Assistente de Compras" },
  { id: "trade", rotulo: "Vendas / MKT", descricao: "Trade Marketing e TV" },
  { id: "tv", rotulo: "TV", descricao: "Só a tela da TV, fica sempre conectada" },
  { id: "chefia", rotulo: "Chefia", descricao: "Todas as telas e relatórios" },
  { id: "admin", rotulo: "Administrador", descricao: "Tudo, inclusive chaves e usuários" },
];

const TELAS: Record<Papel, string[]> = {
  admin: ["/compras", "/trade", "/tv", "/relatorios", "/configuracoes"],
  chefia: ["/compras", "/trade", "/tv", "/relatorios"],
  compras: ["/compras"],
  trade: ["/trade", "/tv"],
  tv: ["/tv"],
};

const REGISTROS: Record<Papel, TelaRegistro[]> = {
  admin: ["compras", "trade"],
  chefia: ["compras", "trade"],
  compras: ["compras"],
  trade: ["trade"],
  tv: ["trade"],
};

export function ehPapel(v: unknown): v is Papel {
  return typeof v === "string" && v in TELAS;
}

export function rotuloPapel(p: Papel): string {
  return PAPEIS.find((x) => x.id === p)?.rotulo ?? p;
}

/** Pode abrir esta página? */
export function podeVer(papel: Papel, caminho: string): boolean {
  return TELAS[papel].some((t) => caminho === t || caminho.startsWith(`${t}/`));
}

export function telaInicial(papel: Papel): string {
  return TELAS[papel][0];
}

/** De quais telas pode ver dados e concluir alertas. */
export function telasDeRegistro(papel: Papel): TelaRegistro[] {
  return REGISTROS[papel];
}
