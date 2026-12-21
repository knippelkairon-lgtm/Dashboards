const moedaFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export function moeda(v: number): string {
  return moedaFmt.format(v);
}

/** R$ 84 mil, R$ 1,2 mi */
export function moedaCurta(v: number): string {
  if (v >= 1_000_000) return `R$ ${numFmt.format(v / 1_000_000)} mi`;
  if (v >= 1_000) return `R$ ${numFmt.format(v / 1_000)} mil`;
  return moeda(v);
}

export function numero(v: number): string {
  return numFmt.format(v);
}

export function inteiro(v: number): string {
  return Math.round(v).toLocaleString("pt-BR");
}

export function porcentagem(v: number): string {
  return `${Math.round(v * 100)}%`;
}

export function dataCurta(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

export function dataHora(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** Duração em horas -> "5 h" ou "1,2 dias" */
export function duracao(horas: number): string {
  if (!Number.isFinite(horas)) return "—";
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`;
  if (horas < 24) return `${numero(horas)} h`;
  const dias = numero(horas / 24);
  return `${dias} ${dias === "1" ? "dia" : "dias"}`;
}

export function somarDias(dias: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d;
}
