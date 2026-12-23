-- Atualização 05: chaves do Sankhya no login novo (Client ID, Client Secret e X-Token).
-- Rode no Supabase: SQL Editor → colar → Run. Pode rodar mais de uma vez.

-- Apaga chaves do login antigo, se alguma foi salva.
delete from segredos where nome in ('SANKHYA_URL','SANKHYA_TOKEN','SANKHYA_APPKEY','SANKHYA_USUARIO','SANKHYA_SENHA');

-- Troca a lista de nomes aceitos no Cofre.
alter table segredos drop constraint if exists segredos_nome_check;
alter table segredos add constraint segredos_nome_check check (nome in (
  'ANTHROPIC_API_KEY','SANKHYA_CLIENT_ID','SANKHYA_CLIENT_SECRET','SANKHYA_X_TOKEN'
));
