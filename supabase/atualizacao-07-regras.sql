-- =====================================================================
-- BRK — Atualização 07: regras de cálculo editáveis em Configurações
-- Rode UMA VEZ no Supabase: SQL Editor → New query → cole tudo → Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Uma linha só (id = 1). Sem linha, o sistema usa os valores padrão.
create table if not exists regras_negocio (
  id integer primary key default 1 check (id = 1),
  margem_seguranca_dias integer not null check (margem_seguranca_dias between 0 and 90),
  cobertura_alvo_dias integer not null check (cobertura_alvo_dias between 1 and 365),
  margem_minima numeric not null check (margem_minima >= 0 and margem_minima <= 0.9),
  desconto_maximo numeric not null check (desconto_maximo >= 0 and desconto_maximo <= 0.9),
  taxa_selic_anual numeric not null check (taxa_selic_anual >= 0 and taxa_selic_anual <= 1),
  atualizado_em timestamptz not null default now(),
  atualizado_por text not null
);

-- Só o servidor do sistema lê e grava (chave de serviço).
alter table regras_negocio enable row level security;
alter table regras_negocio force row level security;
revoke all on table regras_negocio from anon, authenticated;
