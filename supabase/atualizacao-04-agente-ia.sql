-- =====================================================================
-- BRK — Atualização 04: Agente de IA do Trade Marketing
-- Rode UMA VEZ no Supabase: SQL Editor → New query → cole tudo → Run.
-- Se aparecer o aviso de RLS, escolha "Execute e habilite o RLS".
-- =====================================================================

-- Sugestões por produto: de qual grupo, qual modelo gerou e com quais dados (para não gerar de novo sem mudança).
alter table sugestoes_trade add column if not exists grupo text;
alter table sugestoes_trade add column if not exists modelo text;
alter table sugestoes_trade add column if not exists entrada_hash text;

-- Sugestão para o grupo inteiro (as ações de marketing são feitas por categoria).
create table if not exists sugestoes_grupo_trade (
  grupo text primary key,
  acao text not null check (char_length(acao) <= 300),
  entrada_hash text not null,
  modelo text not null,
  gerada_em timestamptz not null default now()
);

-- Só o servidor do sistema grava. Usuário logado pode ler (como as outras sugestões).
alter table sugestoes_grupo_trade enable row level security;
alter table sugestoes_grupo_trade force row level security;
revoke insert, update, delete on table sugestoes_trade from authenticated;
revoke all on table sugestoes_grupo_trade from anon, authenticated;
grant select on table sugestoes_grupo_trade to authenticated;
drop policy if exists "logado le sugestoes de grupo" on sugestoes_grupo_trade;
create policy "logado le sugestoes de grupo" on sugestoes_grupo_trade for select to authenticated using (tem_perfil());
