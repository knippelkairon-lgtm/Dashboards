-- =====================================================================
-- BRK — Atualização 03: login nas telas
-- Rode UMA VEZ no Supabase: SQL Editor → New query → cole tudo → Run.
-- Se aparecer o aviso de RLS, escolha "Execute e habilite o RLS".
-- =====================================================================

-- 1) Histórico imutável das alterações de usuários (quem criou, mudou perfil, gerou senha, removeu).
create table if not exists usuarios_auditoria (
  id bigserial primary key,
  acao text not null check (char_length(acao) <= 40),
  alvo_email text not null check (char_length(alvo_email) <= 200),
  detalhe text not null default '' check (char_length(detalhe) <= 300),
  admin_email text not null,
  ip text,
  criado_em timestamptz not null default now()
);

create or replace function bloquear_alteracao_auditoria_usuarios() returns trigger
language plpgsql as $$
begin
  raise exception 'O histórico de alterações de usuários não pode ser modificado';
end;
$$;

drop trigger if exists auditoria_usuarios_imutavel on usuarios_auditoria;
create trigger auditoria_usuarios_imutavel
  before update or delete on usuarios_auditoria
  for each row execute function bloquear_alteracao_auditoria_usuarios();

alter table usuarios_auditoria enable row level security;
alter table usuarios_auditoria force row level security;
revoke all on table usuarios_auditoria from anon, authenticated, public;
revoke all on sequence usuarios_auditoria_id_seq from anon, authenticated;

-- 2) Remover um usuário não apaga o histórico do que ele concluiu (o nome continua no registro).
alter table registros_acao drop constraint if exists registros_acao_usuario_id_fkey;
alter table registros_acao
  add constraint registros_acao_usuario_id_fkey
  foreign key (usuario_id) references auth.users(id) on delete set null;

-- 3) Leitura direta pelo navegador só para quem tem perfil definido pelo administrador.
--    (Alguém que conseguisse criar conta sozinho, sem perfil, não lê nada.)
create or replace function tem_perfil() returns boolean
language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') in ('admin','chefia','compras','trade','tv');
$$;

drop policy if exists "logado le fornecedores" on fornecedores;
create policy "logado le fornecedores" on fornecedores for select to authenticated using (tem_perfil());
drop policy if exists "logado le itens" on itens_estoque;
create policy "logado le itens" on itens_estoque for select to authenticated using (tem_perfil());
drop policy if exists "logado le produtos" on produtos_trade;
create policy "logado le produtos" on produtos_trade for select to authenticated using (tem_perfil());
drop policy if exists "logado le sugestoes" on sugestoes_trade;
create policy "logado le sugestoes" on sugestoes_trade for select to authenticated using (tem_perfil());
drop policy if exists "logado le vistos" on alertas_vistos;
create policy "logado le vistos" on alertas_vistos for select to authenticated using (tem_perfil());
drop policy if exists "logado le acoes" on registros_acao;
create policy "logado le acoes" on registros_acao for select to authenticated using (tem_perfil());

-- 4) Seu nome no "quem fez" (troque nome e e-mail). Opcional: sem isso aparece o e-mail.
-- update auth.users
--    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"nome":"Seu Nome"}'
--  where email = 'SEU-EMAIL@exemplo.com';
