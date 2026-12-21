import { obterPainelCompras } from "@/lib/dados";

export async function GET() {
  return Response.json(await obterPainelCompras());
}
