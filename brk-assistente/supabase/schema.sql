-- RASCUNHO das tabelas do Supabase. Será ajustado quando os dados do Sankhya forem mapeados.

-- Itens de estoque sincronizados do Sankhya (já sem ajustes de estoque)
create table if not exists itens_estoque (
  codigo text not null,
  estoque text not null check (estoque in ('almoxarifado','materia_prima','revenda','loja')),
  nome text not null,
  unidade text,
  quantidade numeric not null default 0,
  consumo_diario numeric not null default 0,
  custo_unitario numeric not null default 0,
  fornecedor_codigo text,
  atualizado_em timestamptz not null default now(),
  primary key (codigo, estoque)
);

create table if not exists fornecedores (
  codigo text primary key,
  nome text not null,
  prazo_entrega_dias int not null default 0,
  pedido_minimo numeric not null default 0
);

-- Produtos analisados pelo Dash Trade
create table if not exists produtos_trade (
  codigo text not null,
  estoque text not null,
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

-- Sugestões geradas pelo Claude
create table if not exists sugestoes_trade (
  produto_codigo text primary key,
  acao text not null,
  risco text not null,
  nivel_risco text not null check (nivel_risco in ('baixo','medio','alto')),
  gerada_em timestamptz not null default now()
);

-- Quando cada alerta apareceu (base do SLA)
create table if not exists alertas_vistos (
  alerta_id text primary key,
  visto_em timestamptz not null default now()
);

-- O que foi feito com cada alerta (relatórios e SLA)
create table if not exists registros_acao (
  id uuid primary key default gen_random_uuid(),
  alerta_id text not null,
  tela text not null check (tela in ('compras','trade')),
  titulo text not null,
  urgencia text not null,
  criado_em timestamptz not null,
  concluido_em timestamptz not null default now(),
  o_que_foi_feito text not null,
  usuario text not null
);

-- Controle da sincronização com o Sankhya
create table if not exists sincronizacoes (
  id bigserial primary key,
  iniciada_em timestamptz not null default now(),
  terminada_em timestamptz,
  ok boolean,
  mensagem text
);
