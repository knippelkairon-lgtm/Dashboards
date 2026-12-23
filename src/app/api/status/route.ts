// Só diz SE cada integração está configurada (verdadeiro/falso). Nunca devolve valores.
import { criptoDisponivel } from "@/lib/servidor/cripto";
import { listarStatus } from "@/lib/servidor/segredos";
import { supabaseConfigurado } from "@/lib/servidor/supabase-admin";

const CHAVES_SANKHYA = ["SANKHYA_CLIENT_ID", "SANKHYA_CLIENT_SECRET", "SANKHYA_X_TOKEN"];

export async function GET() {
  let configurados = new Set<string>();
  try {
    configurados = new Set((await listarStatus()).filter((s) => s.configurado).map((s) => s.nome));
  } catch {
    // tabela ainda não criada: considera só as variáveis da Vercel
    configurados = new Set([...CHAVES_SANKHYA, "ANTHROPIC_API_KEY"].filter((n) => process.env[n]));
  }
  return Response.json(
    {
      sankhya: CHAVES_SANKHYA.every((n) => configurados.has(n)),
      supabase: supabaseConfigurado(),
      claude: configurados.has("ANTHROPIC_API_KEY"),
      cofre: supabaseConfigurado() && criptoDisponivel(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
