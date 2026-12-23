-- =====================================================================
-- BRK — Atualização 06: dados reais do Sankhya
-- Rode UMA VEZ no Supabase: SQL Editor → New query → cole tudo → Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Qual local de estoque do Sankhya (CODLOCAL) é cada um dos 4 estoques do sistema.
create table if not exists mapa_estoques (
  codlocal integer primary key,
  estoque text not null check (estoque in ('almoxarifado','materia_prima','revenda','loja')),
  descricao text,
  atualizado_em timestamptz not null default now(),
  atualizado_por text not null
);

-- Última leitura do Sankhya, já montada para as telas (uma linha por tela).
create table if not exists dados_sankhya (
  id text primary key check (id in ('compras','trade')),
  dados jsonb not null,
  gerado_em timestamptz not null default now()
);

-- Só o servidor do sistema lê e grava (chave de serviço). Ninguém acessa direto pelo navegador.
alter table mapa_estoques enable row level security;
alter table mapa_estoques force row level security;
alter table dados_sankhya enable row level security;
alter table dados_sankhya force row level security;
revoke all on table mapa_estoques from anon, authenticated;
revoke all on table dados_sankhya from anon, authenticated;
