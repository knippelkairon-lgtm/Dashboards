-- =====================================================================
-- BRK — Banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro no Supabase: SQL Editor → New query → Run.
--
-- SEGURANÇA
-- * RLS (Row Level Security) LIGADO E FORÇADO em todas as tabelas.
-- * Visitante sem login (anon): NENHUM acesso a nenhuma tabela.
-- * Usuário logado: só LÊ os dados dos painéis e só REGISTRA as próprias ações.
-- * Tabelas de chaves (segredos*): SEM NENHUMA política => ninguém acessa pelo navegador,
--   nem logado. Só o servidor do sistema (service role), que ainda exige admin + 2FA.
-- * Valores das chaves ficam CRIPTOGRAFADOS (AES-256-GCM) com uma chave mestra que
--   existe só na Vercel. Mesmo com acesso total ao banco, as chaves não são legíveis.
-- * Histórico de alterações das chaves é IMUTÁVEL (não pode ser editado nem apagado).
-- =====================================================================

-- ---------- Dados dos painéis (preenchidos pela sincronização com o Sankhya) ----------

create table if not exists fornecedores (
  codigo text primary key,
  nome text not null,
  prazo_entrega_dias int not null default 0,
  pedido_minimo numeric not null default 0
);

create table if not exists itens_estoque (
  codigo text not null,
  estoque text not null check (estoque in ('almoxarifado','materia_prima','revenda','loja')),
  nome text not null,
  unidade text,
  quantidade numeric not null default 0,
  consumo_diario numeric not null default 0,
  custo_unitario numeric not null default 0,
  fornecedor_codigo text references fornecedores(codigo),
  atualizado_em timestamptz not null default now(),
  primary key (codigo, estoque)
);

create table if not exists produtos_trade (
  codigo text not null,
  estoque text not null check (estoque in ('revenda','loja')),
  nome text not null,
  quantidade numeric not null default 0,
  custo_unitario numeric not null default 0,
  preco_venda numeric not null default 0,
  dias_sem_venda int not null default 0,
  variacao_vendas numeric not null default 0,
  vendas_semanais numeric[] not null default '{}',
  atualizado_em timestamptz not null default now(),
  primary key (codigo, estoque)
);

create table if not exists sugestoes_trade (
  produto_codigo text primary key,
  acao text not null,
  risco text not null,
  nivel_risco text not null check (nivel_risco in ('baixo','medio','alto')),
  gerada_em timestamptz not null default now()
);

create table if not exists alertas_vistos (
  alerta_id text primary key,
  visto_em timestamptz not null default now()
);

create table if not exists registros_acao (
  id uuid primary key default gen_random_uuid(),
  alerta_id text not null,
  tela text not null check (tela in ('compras','trade')),
  titulo text not null check (char_length(titulo) <= 300),
  urgencia text not null check (char_length(urgencia) <= 30),
  criado_em timestamptz not null,
  concluido_em timestamptz not null default now(),
  o_que_foi_feito text not null check (char_length(o_que_foi_feito) <= 1000),
  usuario text not null check (char_length(usuario) <= 120),
  usuario_id uuid references auth.users(id),
  ip text
);
create index if not exists registros_acao_concluido_idx on registros_acao (concluido_em desc);
create index if not exists registros_acao_alerta_idx on registros_acao (alerta_id, concluido_em);
create index if not exists registros_acao_ip_idx on registros_acao (ip, concluido_em);

create table if not exists sincronizacoes (
  id bigserial primary key,
  iniciada_em timestamptz not null default now(),
  terminada_em timestamptz,
  ok boolean,
  mensagem text
);

-- ---------- Cofre de chaves ----------

create table if not exists segredos (
  nome text primary key check (nome in (
    'ANTHROPIC_API_KEY','SANKHYA_URL','SANKHYA_TOKEN','SANKHYA_APPKEY','SANKHYA_USUARIO','SANKHYA_SENHA'
  )),
  valor_cifrado text not null check (valor_cifrado like 'v1.%'),
  final text check (final is null or char_length(final) <= 4),
  atualizado_em timestamptz not null default now(),
  atualizado_por text not null
);

create table if not exists segredos_auditoria (
  id bigserial primary key,
  nome text not null,
  acao text not null check (acao in ('salvou','removeu','bloqueado')),
  usuario_id uuid not null,
  email text not null,
  ip text,
  criado_em timestamptz not null default now()
);

create table if not exists segredos_tentativas (
  id bigserial primary key,
  usuario_id uuid not null,
  criado_em timestamptz not null default now()
);
create index if not exists segredos_tentativas_usuario_idx on segredos_tentativas (usuario_id, criado_em);

-- Histórico imutável: bloqueia UPDATE e DELETE para qualquer um (inclusive o servidor).
create or replace function bloquear_alteracao_auditoria() returns trigger
language plpgsql as $$
begin
  raise exception 'O histórico de alterações das chaves não pode ser modificado';
end;
$$;

drop trigger if exists auditoria_imutavel on segredos_auditoria;
create trigger auditoria_imutavel
  before update or delete on segredos_auditoria
  for each row execute function bloquear_alteracao_auditoria();

-- =====================================================================
-- RLS
-- =====================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'fornecedores','itens_estoque','produtos_trade','sugestoes_trade','alertas_vistos',
    'registros_acao','sincronizacoes','segredos','segredos_auditoria','segredos_tentativas'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    -- Visitante sem login não acessa nada.
    execute format('revoke all on table %I from anon', t);
    execute format('revoke all on table %I from public', t);
  end loop;
end $$;

-- Cofre: ninguém pelo navegador, nem logado. (Sem políticas = tudo negado.)
revoke all on table segredos, segredos_auditoria, segredos_tentativas from authenticated;
revoke all on sequence segredos_auditoria_id_seq, segredos_tentativas_id_seq from anon, authenticated;
revoke all on table sincronizacoes from authenticated;

-- Painéis: usuário logado só lê.
grant select on table fornecedores, itens_estoque, produtos_trade, sugestoes_trade, alertas_vistos to authenticated;

drop policy if exists "logado le fornecedores" on fornecedores;
create policy "logado le fornecedores" on fornecedores for select to authenticated using (true);
drop policy if exists "logado le itens" on itens_estoque;
create policy "logado le itens" on itens_estoque for select to authenticated using (true);
drop policy if exists "logado le produtos" on produtos_trade;
create policy "logado le produtos" on produtos_trade for select to authenticated using (true);
drop policy if exists "logado le sugestoes" on sugestoes_trade;
create policy "logado le sugestoes" on sugestoes_trade for select to authenticated using (true);
drop policy if exists "logado le vistos" on alertas_vistos;
create policy "logado le vistos" on alertas_vistos for select to authenticated using (true);

-- Ações: logado só lê. Quem grava é o servidor do sistema (validação + limite por endereço).
grant select on table registros_acao to authenticated;
revoke insert, update, delete on table registros_acao from authenticated;
drop policy if exists "logado le acoes" on registros_acao;
create policy "logado le acoes" on registros_acao for select to authenticated using (true);
drop policy if exists "logado registra propria acao" on registros_acao;

-- =====================================================================
-- ADMINISTRADOR
-- Depois de criar seu usuário em Authentication → Users, rode (trocando o e-mail):
--
--   update auth.users
--      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
--    where email = 'SEU-EMAIL@exemplo.com';
--
-- O papel fica em app_metadata, que o próprio usuário NÃO consegue alterar.
-- =====================================================================
