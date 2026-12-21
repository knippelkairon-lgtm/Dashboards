import { integracaoConfigurada } from "@/lib/dados";

export async function GET() {
  return Response.json(integracaoConfigurada());
}
