// TEMPORÁRIO: confere "vendas caíram X% no mês" (variacaoVendas) contra o Sankhya,
// recalculando as vendas semanais do zero e comparando com o que a tela mostra. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerMapa } from "@/lib/servidor/leitura-sankhya";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 160;
const SEM_CACHE = { "Cache-Control": "no-store" };
const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."))) || 0;
const txt = (v: unknown) => String(v ?? "").trim();
const SEMANAS = 8;

type Dialeto = "oracle" | "mssql";
async function pegarDialeto(): Promise<Dialeto> {
  try {
    await consultar("SELECT 1 AS X FROM DUAL");
    return "oracle";
  } catch {
    return "mssql";
  }
}

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const codParam = (new URL(req.url).searchParams.get("codigos") || "").split(",").map((x) => Math.trunc(Number(x))).filter(Number.isFinite).filter(Boolean).slice(0, 40);
    if (!codParam.length) return Response.json({ erro: "Passe ?codigos=..." }, { status: 400, headers: SEM_CACHE });

    const [mapa, dialeto] = await Promise.all([lerMapa(), pegarDialeto()]);
    const tipoDoLocal = new Map(mapa.map((m) => [m.codlocal, m.estoque]));
    const locaisTrade = mapa.filter((m) => m.estoque === "revenda" || m.estoque === "loja").map((m) => Math.trunc(m.codlocal));
    const locais = mapa.map((m) => Math.trunc(m.codlocal)).join(", ");
    const lista = codParam.join(", ");
    const semana = dialeto === "oracle" ? "FLOOR((TRUNC(SYSDATE) - TRUNC(C.DTNEG)) / 7)" : "(DATEDIFF(DAY, C.DTNEG, GETDATE()) / 7)";
    const diasAtras56 = dialeto === "oracle" ? "(TRUNC(SYSDATE) - 56)" : "DATEADD(DAY,-56,CAST(GETDATE() AS DATE))";

    // Vendas (TIPMOV='V') por produto, local e semana, exatamente como a leitura monta vendasSemanais.
    const vendas = new Map<string, number[]>(); // chave codigo|tipo -> [8 semanas], idx0 = mais antiga
    for (const l of await consultar(
      `SELECT I.CODPROD, I.CODLOCALORIG AS CODLOCAL, ${semana} AS SEM, SUM(I.QTDNEG) AS QTD
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
       WHERE C.STATUSNOTA = 'L' AND I.ATUALESTOQUE < 0 AND C.TIPMOV = 'V'
         AND C.DTNEG >= ${diasAtras56} AND I.CODLOCALORIG IN (${locais}) AND I.CODPROD IN (${lista})
       GROUP BY I.CODPROD, I.CODLOCALORIG, ${semana}`,
    )) {
      const tipo = tipoDoLocal.get(num(l.CODLOCAL));
      if (tipo !== "revenda" && tipo !== "loja") continue;
      const sem = Math.min(SEMANAS - 1, Math.max(0, Math.trunc(num(l.SEM))));
      const chave = `${txt(l.CODPROD)}|${tipo}`;
      const arr = vendas.get(chave) ?? Array(SEMANAS).fill(0);
      arr[SEMANAS - 1 - sem] += num(l.QTD);
      vendas.set(chave, arr);
    }

    const soma = (v: number[]) => v.reduce((x, y) => x + y, 0);
    const itens = [...vendas.entries()].map(([chave, vs]) => {
      const antes = soma(vs.slice(0, 4));
      const agora = soma(vs.slice(-4));
      const variacao = antes > 0 ? agora / antes - 1 : 0;
      return {
        chave,
        vendasSemanais_sankhya: vs.map((x) => Math.round(x * 100) / 100),
        antes_4semAnteriores: Math.round(antes * 100) / 100,
        agora_ultimas4sem: Math.round(agora * 100) / 100,
        variacao_sankhya_pct: Math.round(variacao * 100),
        baseFraca: antes <= 2, // base de venda minúscula: % engana
      };
    });
    return Response.json({ locaisTrade, conferidos: itens.length, itens }, { headers: SEM_CACHE });
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 400) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
