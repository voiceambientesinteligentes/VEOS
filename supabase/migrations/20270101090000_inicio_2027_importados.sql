-- INICIO EM 01/01/2027 (pedido do dono, DEM-00076/77/78): o VEOS deixa de mostrar o que veio importado do Zoho (vendas,
-- pedidos, faturas, estimativas e historicos). Nada e apagado e o Zoho nao e tocado: o espelho fica marcado como excluido e
-- os registros do CRM VEOS vao para a lixeira dele. Cadastros (clientes, parceiros, arquitetos, fornecedores, produtos)
-- ficam. Desfazer: apagar de public.zoho_ocultos as linhas com este motivo, marcar excluido=false no espelho e tirar da
-- veos_crm.lixeira o que tem removido = '2027-01-01 inicio'.

-- o que esta em zoho_ocultos continua escondido mesmo que alguem rode a sincronizacao de novo
create or replace function public.zoho_manter_ocultos() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.zoho_ocultos o where o.zoho_id = new.zoho_id) then new.excluido := true; end if;
  return new;
end $$;
drop trigger if exists zoho_registros_ocultos on public.zoho_registros;
create trigger zoho_registros_ocultos before insert or update on public.zoho_registros
  for each row execute function public.zoho_manter_ocultos();

insert into public.zoho_ocultos (zoho_id, numero, motivo)
select r.zoho_id, left(r.dados->>'estimate_number', 60), 'Início 2027: dado importado (DEM-00078)'
from public.zoho_registros r
where not r.excluido and (
  (r.produto = 'books' and r.modulo = 'estimates')
  or (r.produto = 'crm' and r.modulo in ('Deals', 'Quotes', 'Events', 'Tasks', 'Calls', 'Notes', 'Campaigns'))
  or (r.produto = 'projects' and r.modulo in ('projects', 'tasks', 'issues')))
on conflict (zoho_id) do nothing;

update public.zoho_registros r set excluido = true
where not r.excluido and exists (select 1 from public.zoho_ocultos o where o.zoho_id = r.zoho_id);

insert into veos_crm.lixeira (registro_id, removido)
select r.id, '2027-01-01 inicio' from veos_crm.registros r
where (
  (r.origem = 'books' and r.modulo in ('Orçamentos', 'Faturas', 'Pedidos de compra', 'Pedidos de venda', 'Registros de horas', 'Tarefas do Books', 'Projetos do Books'))
  or (r.origem = 'crm' and r.modulo in ('Orçamentos', 'Estimativas (personalizado)', 'Faturas (personalizado)', 'Ordens de compra (personalizado)',
    'Ordens de venda (personalizado)', 'Itens de orçamento', 'Negócios', 'Histórico de negócios', 'Tarefas', 'Reuniões', 'Chamadas', 'Campanhas', 'Notas', 'Notas adesivas'))
  or (r.origem = 'projects' and r.modulo in ('Projetos', 'Tarefas', 'Listas de tarefas', 'Comentários de tarefas', 'Dependências de tarefas', 'Registros de horas', 'Erros')))
  and not exists (select 1 from veos_crm.lixeira l where l.registro_id = r.id);
