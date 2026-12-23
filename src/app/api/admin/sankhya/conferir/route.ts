// TEMPORÁRIO: confere o fornecedor mostrado na tela contra a última compra real no Sankhya. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerDadosSankhya } from "@/lib/servidor/leitura-sankhya";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 120;
const SEM_CACHE = { "Cache-Control": "no-store" };
const txt = (v: unknown) => String(v ?? "").trim();

/** Tenta entender a data do Sankhya em vários formatos (ISO, dd/MM/yyyy...). Devolve ms. */
function quando(v: unknown): number {
  const s = txt(v);
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return Date.parse(`${br[3]}-${br[2]}-${br[1]}`);
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const n = Math.min(50, Math.max(1, Number(new URL(req.url).searchParams.get("n")) || 20));

    const { compras } = await lerDadosSankhya();
    if (!compras) return Response.json({ erro: "Sem dados guardados." }, { status: 400, headers: SEM_CACHE });

    // Amostra com variedade: só itens que a tela mostra COM fornecedor (tem compra registrada).
    const comForn = compras.itens.filter((it) => it.fornecedor.codigo);
    const amostra = comForn.slice(0, n);
    const codigos = [...new Set(amostra.map((a) => Math.trunc(Number(a.codigo))))].filter((c) => Number.isFinite(c));

    // Todas as compras (TIPMOV='C') desses itens; escolhemos a mais recente em JS.
    const linhas = await consultar(
      `SELECT I.CODPROD, C.CODPARC, P.NOMEPARC, C.DTNEG
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA JOIN TGFPAR P ON P.CODPARC = C.CODPARC
       WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'C' AND I.CODPROD IN (${codigos.join(", ")})
       ORDER BY I.CODPROD`,
    );

    const ultima = new Map<string, { codigo: string; nome: string; ms: number }>();
    for (const l of linhas) {
      const cod = txt(l.CODPROD);
      const ms = quando(l.DTNEG);
      const atual = ultima.get(cod);
      if (!atual || ms > atual.ms) ultima.set(cod, { codigo: txt(l.CODPARC), nome: txt(l.NOMEPARC), ms });
    }

    let batem = 0;
    const itens = amostra.map((a) => {
      const real = ultima.get(a.codigo);
      const bate = Boolean(real) && txt(real!.codigo) === txt(a.fornecedor.codigo);
      if (bate) batem++;
      return {
        codigo: a.codigo,
        nome: a.nome,
        fornecedorNaTela: `${a.fornecedor.nome} (cod ${a.fornecedor.codigo})`,
        ultimaCompraSankhya: real ? `${real.nome} (cod ${real.codigo})` : "nenhuma compra encontrada",
        bate,
      };
    });

    return Response.json({ conferidos: itens.length, batem, divergem: itens.length - batem, itens }, { headers: SEM_CACHE });
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 300) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
