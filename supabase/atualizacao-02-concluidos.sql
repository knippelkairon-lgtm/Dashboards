-- =====================================================================
-- BRK — Atualização 02: "Concluídos" salvos no banco
-- Rode UMA VEZ no Supabase: SQL Editor → New query → cole tudo → Run.
-- Se aparecer o aviso de RLS, escolha "Execute e habilite o RLS".
-- =====================================================================

-- Quem grava agora é só o servidor do sistema (chave secreta), não o navegador.
alter table registros_acao alter column usuario_id drop default;
alter table registros_acao alter column usuario_id drop not null;

-- Endereço de rede de quem concluiu (proteção contra abuso: limite de conclusões).
alter table registros_acao add column if not exists ip text;

create index if not exists registros_acao_concluido_idx on registros_acao (concluido_em desc);
create index if not exists registros_acao_alerta_idx on registros_acao (alerta_id, concluido_em);
create index if not exists registros_acao_ip_idx on registros_acao (ip, concluido_em);

-- Navegador não grava direto em nenhuma tabela.
revoke insert, update, delete on table registros_acao from authenticated;
drop policy if exists "logado registra propria acao" on registros_acao;

-- Segurança continua: RLS ligado e forçado.
alter table registros_acao enable row level security;
alter table registros_acao force row level security;
alter table alertas_vistos enable row level security;
alter table alertas_vistos force row level security;
alter table sincronizacoes enable row level security;
alter table sincronizacoes force row level security;
