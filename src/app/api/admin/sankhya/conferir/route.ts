// TEMPORÁRIO: confere "dias sem venda" de um grupo (ex.: BOTINAS) contra o Sankhya,
// comparando o que o sistema vê (venda nos locais mapeados, 365d) com a última venda real
// (qualquer local, sem limite) e o último movimento qualquer. Só admin (2 etapas).
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { lerMapa } from "@/lib/servidor/leitura-sankhya";
import { consultar } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 160;
const SEM_CACHE = { "Cache-Control": "no-store" };
const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(",", "."))) || 0;
const txt = (v: unknown) => String(v ?? "").trim();

type Dialeto = "oracle" | "mssql";
async function pegarDialeto(): Promise<Dialeto> {
  try {
    await consultar("SELECT 1 AS X FROM DUAL");
    return "oracle";
  } catch {
    return "mssql";
  }
}
const diasDesde = (d: Dialeto, e: string) => (d === "oracle" ? `(TRUNC(SYSDATE) - TRUNC(${e}))` : `DATEDIFF(DAY, ${e}, GETDATE())`);

export async function GET(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "Banco não ligado" }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    // grupo só com letras/números/espaço (evita qualquer injeção na string).
    const grupo = (new URL(req.url).searchParams.get("grupo") || "BOTINAS").toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 60);

    const [mapa, dialeto] = await Promise.all([lerMapa(), pegarDialeto()]);
    const tipoDoLocal = new Map(mapa.map((m) => [m.codlocal, m.estoque]));
    const locaisTrade = mapa.filter((m) => m.estoque === "revenda" || m.estoque === "loja").map((m) => Math.trunc(m.codlocal));
    const locaisTradeSql = locaisTrade.join(", ");
    const locaisTodos = mapa.map((m) => Math.trunc(m.codlocal)).join(", ");

    // DEBUG: despeja as linhas cruas da query de venda IGUAL à leitura (locais = todos mapeados).
    // Conta linhas retornadas vs total real da query de venda (detecta corte do DbExplorer).
    if (new URL(req.url).searchParams.get("contavenda")) {
      const diasAtras365 = dialeto === "oracle" ? "(TRUNC(SYSDATE) - 365)" : "DATEADD(DAY,-365,CAST(GETDATE() AS DATE))";
      const base = (extra: string) => `SELECT I.CODPROD, I.CODLOCALORIG AS CODLOCAL
         FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
         WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'V' AND C.DTNEG >= ${diasAtras365} AND I.CODLOCALORIG IN (${locaisTodos}) ${extra}
         GROUP BY I.CODPROD, I.CODLOCALORIG`;
      const parte0 = await consultar(base(dialeto === "oracle" ? "AND MOD(I.CODPROD, 4) = 0" : "AND (I.CODPROD % 4) = 0"));
      const total0 = await consultar(`SELECT COUNT(*) AS N FROM (${base(dialeto === "oracle" ? "AND MOD(I.CODPROD, 4) = 0" : "AND (I.CODPROD % 4) = 0")})${dialeto === "oracle" ? "" : " T"}`);
      const totalGeral = await consultar(`SELECT COUNT(*) AS N FROM (${base("")})${dialeto === "oracle" ? "" : " T"}`);
      return Response.json(
        {
          parte0_linhasRetornadas: parte0.length,
          parte0_totalReal: num(total0[0]?.N),
          query_inteira_totalReal: num(totalGeral[0]?.N),
          cortou_parte0: parte0.length < num(total0[0]?.N),
        },
        { headers: SEM_CACHE },
      );
    }

    const dump = (new URL(req.url).searchParams.get("dumpvenda") || "").split(",").map((x) => Math.trunc(Number(x))).filter(Boolean).slice(0, 15);
    if (dump.length) {
      const diasAtras365 = dialeto === "oracle" ? "(TRUNC(SYSDATE) - 365)" : "DATEADD(DAY,-365,CAST(GETDATE() AS DATE))";
      // Replica EXATAMENTE a leitura: 4 partes com MOD(CODPROD,4)=j, locais = todos mapeados.
      const porParte: Record<number, number> = {};
      const todas: { cod: string; local: number; dias: number }[] = [];
      for (let j = 0; j < 4; j++) {
        const mod = dialeto === "oracle" ? `MOD(I.CODPROD, 4) = ${j}` : `(I.CODPROD % 4) = ${j}`;
        const linhas = await consultar(
          `SELECT I.CODPROD, I.CODLOCALORIG AS CODLOCAL, ${diasDesde(dialeto, "MAX(C.DTNEG)")} AS DIAS
           FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
           WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'V' AND C.DTNEG >= ${diasAtras365}
             AND I.CODLOCALORIG IN (${locaisTodos}) AND ${mod}
           GROUP BY I.CODPROD, I.CODLOCALORIG`,
        );
        const minhas = linhas.filter((l) => dump.includes(Math.trunc(num(l.CODPROD))));
        porParte[j] = minhas.length;
        for (const l of minhas) todas.push({ cod: txt(l.CODPROD), local: num(l.CODLOCAL), dias: num(l.DIAS) });
      }
      // Simula o merge da leitura: diasSemVenda por codigo|tipo.
      const merge: Record<string, number> = {};
      for (const r of todas) {
        const tipo = tipoDoLocal.get(r.local);
        if (!tipo) continue;
        const k = `${r.cod}|${tipo}`;
        merge[k] = Math.min(merge[k] ?? 999, r.dias);
      }
      return Response.json(
        { dump, modDe: dump.map((c) => `${c}%4=${c % 4}`), linhasPorParteMOD: porParte, resultadoMerge: merge, linhas: todas },
        { headers: SEM_CACHE },
      );
    }

    // Se vierem códigos específicos (?codigos=1,2,3), confere só esses; senão, o grupo inteiro.
    const codParam = (new URL(req.url).searchParams.get("codigos") || "").split(",").map((x) => Math.trunc(Number(x))).filter(Number.isFinite).filter(Boolean).slice(0, 30);
    const prods = codParam.length
      ? await consultar(`SELECT P.CODPROD, P.DESCRPROD FROM TGFPRO P WHERE P.CODPROD IN (${codParam.join(", ")})`)
      : await consultar(
          `SELECT DISTINCT P.CODPROD, P.DESCRPROD
           FROM TGFPRO P JOIN TGFGRU G ON G.CODGRUPOPROD = P.CODGRUPOPROD
             JOIN TGFEST E ON E.CODPROD = P.CODPROD
           WHERE G.DESCRGRUPOPROD = '${grupo}' AND E.CODPARC = 0 AND E.TIPO = 'P'
             AND E.CODLOCAL IN (${locaisTradeSql}) AND (E.ESTOQUE - E.RESERVADO) > 0`,
        );
    const codigos = [...new Set(prods.map((p) => Math.trunc(num(p.CODPROD))))].filter(Number.isFinite).slice(0, 30);
    if (!codigos.length) return Response.json({ erro: `Nenhum produto com estoque no grupo "${grupo}".` }, { status: 400, headers: SEM_CACHE });
    const lista = codigos.join(", ");
    const nome = new Map(prods.map((p) => [txt(p.CODPROD), txt(p.DESCRPROD)]));

    // (a) última venda como o SISTEMA vê: TIPMOV='V', locais mapeados, só últimos 365 dias.
    const vendaSistema = new Map<string, number>();
    for (const l of await consultar(
      `SELECT I.CODPROD, ${diasDesde(dialeto, "MAX(C.DTNEG)")} AS DIAS
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
       WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'V' AND C.DTNEG >= ${dialeto === "oracle" ? "(TRUNC(SYSDATE) - 365)" : "DATEADD(DAY,-365,CAST(GETDATE() AS DATE))"}
         AND I.CODLOCALORIG IN (${locaisTradeSql}) AND I.CODPROD IN (${lista})
       GROUP BY I.CODPROD`,
    )) vendaSistema.set(txt(l.CODPROD), num(l.DIAS));

    // (b) última venda REAL: TIPMOV='V', QUALQUER local, SEM limite de data.
    const vendaReal = new Map<string, { dias: number; local: number }>();
    for (const l of await consultar(
      `SELECT I.CODPROD, ${diasDesde(dialeto, "MAX(C.DTNEG)")} AS DIAS, MAX(I.CODLOCALORIG) AS LOC
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
       WHERE C.STATUSNOTA = 'L' AND C.TIPMOV = 'V' AND I.CODPROD IN (${lista})
       GROUP BY I.CODPROD`,
    )) vendaReal.set(txt(l.CODPROD), { dias: num(l.DIAS), local: num(l.LOC) });

    // (c) última SAÍDA de qualquer tipo (venda, requisição, produção, transferência).
    const saidaReal = new Map<string, number>();
    for (const l of await consultar(
      `SELECT I.CODPROD, ${diasDesde(dialeto, "MAX(C.DTNEG)")} AS DIAS
       FROM TGFITE I JOIN TGFCAB C ON C.NUNOTA = I.NUNOTA
       WHERE C.STATUSNOTA = 'L' AND I.ATUALESTOQUE < 0 AND I.CODPROD IN (${lista})
       GROUP BY I.CODPROD`,
    )) saidaReal.set(txt(l.CODPROD), num(l.DIAS));

    const itens = codigos.map((c) => {
      const k = String(c);
      const vr = vendaReal.get(k);
      const localVenda = vr?.local;
      return {
        codigo: k,
        nome: (nome.get(k) ?? "").slice(0, 34),
        sistema_diasSemVenda: vendaSistema.has(k) ? vendaSistema.get(k)! : "sem venda em 365d (mostra 365)",
        real_ultimaVendaDias: vr ? vr.dias : "nunca vendido (qualquer local)",
        real_localDaVenda: localVenda,
        vendaEraLocalMapeado: localVenda != null ? tipoDoLocal.has(localVenda) : null,
        ultimaSaidaQualquerTipoDias: saidaReal.has(k) ? saidaReal.get(k)! : "nunca",
      };
    });

    const divergentes = itens.filter((i) => typeof i.sistema_diasSemVenda === "string" && typeof i.real_ultimaVendaDias === "number" && i.real_ultimaVendaDias < 365);
    return Response.json({ grupo, locaisTrade, conferidos: itens.length, divergentes: divergentes.length, itens }, { headers: SEM_CACHE });
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    return Response.json({ erro: e instanceof Error ? e.message.slice(0, 400) : "erro" }, { status: 500, headers: SEM_CACHE });
  }
}
