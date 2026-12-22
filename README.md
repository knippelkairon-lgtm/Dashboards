# BRK — Assistente de Compras e Trade Marketing

Sistema interno da BRK com duas telas, alimentadas pelos dados do Sankhya:

| Tela | Quem usa | O que mostra |
|---|---|---|
| **Assistente de Compras** (`/compras`) | Rogers (Compras) | O que precisa comprar antes de acabar, do mais urgente para o menos, considerando o prazo de entrega de cada fornecedor e o pedido mínimo. |
| **Trade Marketing** (`/trade`, modo TV em `/tv`) | Vendas / MKT | Produtos parados ou vendendo menos, com uma ação recomendada e a análise de risco. |
| **Relatórios** (`/relatorios`) | Chefia | O que foi feito com cada alerta e o tempo de resposta (SLA), por período. Exporta para Excel e PDF. |
| **Configurações** (`/configuracoes`) | — | Status das integrações e regras de cálculo. |

> **Situação atual:** estrutura pronta, rodando com **dados de exemplo** (fictícios).
> Os dados reais entram quando as chaves do Sankhya, do Supabase e do Claude forem configuradas.

## Colocar no ar (GitHub + Vercel)

1. Suba esta pasta inteira para um repositório no GitHub.
2. Na Vercel: **Add New → Project →** escolha o repositório → **Deploy**. Não precisa configurar nada agora.
3. Cada novo envio para o GitHub atualiza o site sozinho.

## Logo

A logo fica em `public/logo.svg` e aparece em branco. Para mudar a cor, troque `bg-white` em `src/components/Logo.tsx`.

## Rodar no próprio PC (opcional)

```bash
npm install
npm run dev
```

Depois abra http://localhost:3000.

## Organização do código

```
src/
  app/                    páginas e API
    (painel)/compras      Assistente de Compras
    (painel)/trade        Trade Marketing
    (painel)/relatorios   Relatórios / SLA
    (painel)/configuracoes
    tv/                   Trade Marketing para a TV (sem menu, letras grandes)
    api/                  compras, trade, status, sync
  components/             telas e peças visuais
  lib/
    tipos.ts              formatos dos dados
    regras.ts             cálculo de compras (ruptura, prazo, pedido mínimo)
    regras-trade.ts       cálculo do Trade (gravidade, problema)
    dados.ts              ÚNICO ponto que decide de onde os dados vêm
    dados-exemplo.ts      dados fictícios (serão removidos)
    registro.ts           alertas concluídos (hoje no navegador; depois no Supabase)
supabase/schema.sql       rascunho das tabelas
.env.example              variáveis que serão configuradas
```

## Próximas fases

1. **Sankhya:** rodar as consultas do dashboard do Rogers pela API e gravar no Supabase (`/api/sync`, a cada 15–30 min).
2. **Supabase:** guardar dados, alertas concluídos e histórico (hoje ficam só no navegador).
3. **Claude:** gerar as ações recomendadas do Trade Marketing respeitando margem mínima e desconto máximo.
4. **Login** por usuário: pronto. Perfis em `src/lib/papeis.ts`; usuários criados em Configurações (admin + 2 etapas). Rodar `supabase/atualizacao-03-login.sql`.
