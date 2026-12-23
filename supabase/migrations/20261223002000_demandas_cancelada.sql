-- Demanda interna pode ser CANCELADA (estado final, com motivo na nota do historico), a partir de triagem,
-- atribuida, aceita, andamento, bloqueada e reaberta. A regra da transicao fica em apps/web/js/domain/demandas.js.
-- Aditiva e reversivel: voltar a constraint antiga (sem 'cancelada') depois de mover as canceladas para outro estado.
alter table public.demandas drop constraint if exists demandas_estado_check;
alter table public.demandas add constraint demandas_estado_check
  check (estado in ('triagem', 'atribuida', 'aceita', 'andamento', 'bloqueada', 'revisao', 'encerrada', 'reaberta', 'cancelada'));
