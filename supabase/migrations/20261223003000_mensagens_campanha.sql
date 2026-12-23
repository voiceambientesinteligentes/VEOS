-- Mensagem ligada a uma campanha do Marketing (F13 da varredura de 22/12/2026): o envio pela Caixa de saida
-- (POST /mensagens/:id/enviar) recusa mensagem de campanha cujo material ainda nao foi aprovado pela direcao.
-- A aprovacao (quem e quando) fica nos dados da propria campanha (registros.dados.aprovacao_material), gravada so pela
-- rota POST /prospeccao/campanhas/:id/aprovar-material. Sem dados novos: so a coluna e o indice.
-- A tabela ja tem RLS ligado sem politicas (so o servidor le e grava; 20261001200000_notificacoes.sql): nada muda nos privilegios.
alter table public.mensagens_saida add column if not exists campanha_id uuid references public.registros (id) on delete set null;
create index if not exists mensagens_saida_campanha_idx on public.mensagens_saida (campanha_id) where campanha_id is not null;
