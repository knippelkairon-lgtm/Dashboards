import { NOMES_ESTOQUE, type RegistroAcao, type TipoEstoque } from "./tipos";

/** O estoque vem no próprio código do alerta: "compra-<estoque>-<produto>" ou "trade-<estoque>-<produto>". */
export function estoqueDoRegistro(r: RegistroAcao): TipoEstoque | null {
  const e = r.alertaId.split("-")[1];
  return e && e in NOMES_ESTOQUE ? (e as TipoEstoque) : null;
}

export function horasResposta(r: RegistroAcao): number {
  return (new Date(r.concluidoEm).getTime() - new Date(r.criadoEm).getTime()) / 3_600_000;
}

export function mediaHoras(registros: RegistroAcao[]): number {
  if (registros.length === 0) return NaN;
  return registros.reduce((s, r) => s + horasResposta(r), 0) / registros.length;
}

export function doMesAtual(registros: RegistroAcao[]): RegistroAcao[] {
  const agora = new Date();
  return registros.filter((r) => {
    const d = new Date(r.concluidoEm);
    return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
  });
}

export function ultimosDias(registros: RegistroAcao[], dias: number): RegistroAcao[] {
  const limite = Date.now() - dias * 86_400_000;
  return registros.filter((r) => new Date(r.concluidoEm).getTime() >= limite);
}
