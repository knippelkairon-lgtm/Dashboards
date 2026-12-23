// "Ler o Sankhya agora": só administradores (2 etapas). Normalmente roda sozinho às 7h e às 13h.
import { ErroAcesso, exigirAdmin } from "@/lib/servidor/auth";
import { sincronizarSankhya } from "@/lib/servidor/leitura-sankhya";
import { ErroSankhya } from "@/lib/servidor/sankhya";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

export const maxDuration = 300;

const SEM_CACHE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  if (!supabaseConfigurado()) return Response.json({ erro: "O banco de dados ainda não foi ligado." }, { status: 503, headers: SEM_CACHE });
  try {
    await exigirAdmin(req);
    const r = await sincronizarSankhya();
    return Response.json(
      { ok: true, mensagem: `Sankhya lido: ${r.itens} itens no Compras e ${r.produtos} produtos no Trade Marketing.` },
      { headers: SEM_CACHE },
    );
  } catch (e) {
    if (e instanceof ErroAcesso) return Response.json({ erro: e.message }, { status: e.status, headers: SEM_CACHE });
    const msg = e instanceof Error ? e.message : "erro";
    console.error("[sankhya/sincronizar]", msg);
    const status = e instanceof ErroSankhya ? 502 : 500;
    return Response.json({ erro: msg.slice(0, 400) }, { status, headers: SEM_CACHE });
  }
}
