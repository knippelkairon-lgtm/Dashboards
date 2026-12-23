// TEMPORÁRIO: confere o fornecedor da tela contra a última compra no Sankhya. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerDadosSankhya } from "@/lib/servidor/leitura-sankhya";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 120;
const SEM_CACHE = { "Cache-Control": "no-store" };
const txt = (v: unknown) => String(v ?? "").trim();

/** Data do Sankhya no formato "DDMMAAAA HH:mm:ss" (sem barras). Devolve ms. */
function quando(v: unknown): number {
  const s = txt(v);
  const m = s.match(/^(\d{2})(\d{2})(\d{4})/);
  if (m) return Date.parse(`${m[3]}-${m[2]}-${m[1]}`);
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

const ehInterna = (codparc: string, nome: string) =>
  ["1", "4", "21066"].includes(txt(codparc)) || /\bBRK\b/i.test(nome);

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const n = Math.min(60, Math.max(1, Number(new URL(req.url).searchParams.get("n")) || 20));

    const { compras } = await lerDadosSankhya();
    if (!compras) return Response.json({ erro: "Sem dados guardados." }, { status: 400, headers: SEM_CACHE });
    const amostra = compras.itens.filter((it) => it.fornecedor.codigo).slice(0, n);
    const codigos = [...new Set(amostra.map((a) => Math.trunc(Number(a.codigo))))].filter((c) => Number.isFinite(c));
    const limite = Date.now() - 730 * 86_400_000; // mesma janela de 2 anos da leitura

    const linhas = await consultar(
      `SELECT I.CODPROD, C.CODPARC, P.NOMEPARC, C.DTNEG
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA JOIN TGFPAR P ON P.CODPARC = C.CODPARC
       WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'C' AND I.CODPROD IN (${codigos.join(", ")})
       ORDER BY I.CODPROD`,
    );

    const ultima = new Map<string, { codigo: string; nome: string; ms: number }>();
    for (const l of linhas) {
      const ms = quando(l.DTNEG);
      if (ms < limite) continue;
      const cod = txt(l.CODPROD);
      const atual = ultima.get(cod);
      if (!atual || ms > atual.ms) ultima.set(cod, { codigo: txt(l.CODPARC), nome: txt(l.NOMEPARC), ms });
    }

    let batem = 0;
    let internos = 0;
    const itens = amostra.map((a) => {
      const real = ultima.get(a.codigo);
      const bate = Boolean(real) && txt(real!.codigo) === txt(a.fornecedor.codigo);
      if (bate) batem++;
      if (ehInterna(a.fornecedor.codigo, a.fornecedor.nome)) internos++;
      return {
        codigo: a.codigo,
        nome: a.nome.slice(0, 30),
        fornecedorNaTela: `${a.fornecedor.nome} (${a.fornecedor.codigo})`,
        ultimaCompra730: real ? `${real.nome} (${real.codigo})` : "nenhuma em 2 anos",
        bate,
        interno: ehInterna(a.fornecedor.codigo, a.fornecedor.nome),
      };
    });

    return Response.json(
      { conferidos: itens.length, batem, divergem: itens.length - batem, fornecedorInternoBRK: internos, itens },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 300) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
