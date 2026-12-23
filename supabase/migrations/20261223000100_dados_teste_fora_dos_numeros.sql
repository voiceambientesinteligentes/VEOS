-- DADOS DOS ROBOS DE TESTE FORA DOS NUMEROS REAIS (varredura de 22/12/2026, bug 0) e VENDA FATURADA NO PAINEL (bug 17).
-- Os robos (usuarios @veos-teste.invalid, ver usuarios_teste()) gravam pedidos, parcelas, NFs, compras, contas e tarefas de verdade.
-- (1) alerta_eh_teste: o alerta nasce de um registro, pedido, parcela, conta, compra ou orcamento de robo.
-- (2) resumo_setor: alertas, tarefas e rascunhos sem os de robo.
-- (3) painel_executivo: parcelas, NFs, pedidos (com por_estado) e alertas sem os de robo; venda conta 'accepted' e 'invoiced'
--     (orcamento faturado no Zoho vira 'invoiced' e sumia do mes).
-- (4) caixa_previsao(p_de, p_ate, p_teste): o robo ve so o dele; a versao de 2 argumentos (IA, telas antigas) = so dados reais.
-- Mesmas assinaturas e mesmas chaves. Reversivel: reaplicar 20261001200000_notificacoes.sql (resumo_setor),
-- 20261222200000_painel_vendas_veos.sql (painel) e 20261001170000_compras_contas_pagar.sql (caixa_previsao) e dropar o resto.

create or replace function public.alerta_eh_teste(p_chave text, p_registro uuid) returns boolean
language sql stable set search_path = '' as $$
  with ids as (select u from public.usuarios_teste() u),
  alvo as (select case when split_part(coalesce(p_chave, ''), ':', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                       then split_part(p_chave, ':', 2)::uuid end as id)
  select exists (select 1 from public.registros r where r.id = p_registro and r.criado_por in (select u from ids))
      or exists (select 1 from alvo join public.pedidos p on p.id = alvo.id where p.criado_por in (select u from ids))
      or exists (select 1 from alvo join public.parcelas x on x.id = alvo.id join public.pedidos p on p.id = x.pedido_id where p.criado_por in (select u from ids))
      or exists (select 1 from alvo join public.contas_pagar k on k.id = alvo.id where k.criado_por in (select u from ids))
      or exists (select 1 from alvo join public.compras c on c.id = alvo.id where c.criado_por in (select u from ids))
      or exists (select 1 from alvo join public.comercial_orcamentos o on o.id = alvo.id where o.criado_por in (select u from ids))
$$;
revoke execute on function public.alerta_eh_teste(text, uuid) from public, anon, authenticated;

-- Resumo do dia de um setor (calculado na hora): alertas, tarefas e rascunhos pendentes, sem os dos robos.
create or replace function public.resumo_setor(p_setor text, p_agora timestamptz default now()) returns jsonb language sql stable set search_path = '' as $$
  with ids as (select u from public.usuarios_teste() u),
  al as (select * from public.alertas a where a.setor_id = p_setor and not public.alerta_eh_teste(a.chave, a.registro_id)),
  ta as (select * from public.tarefas t where t.setor_id = p_setor and t.estado = 'aberta'
           and (t.criado_por is null or t.criado_por not in (select u from ids))
           and (t.registro_id is null or not exists (select 1 from public.registros r where r.id = t.registro_id and r.criado_por in (select u from ids))))
  select jsonb_build_object(
    'setor', p_setor, 'data', p_agora::date,
    'alertas_ativos', (select count(*) from al where estado = 'ativo'),
    'alertas_por_severidade', (select coalesce(jsonb_object_agg(severidade, n), '{}'::jsonb) from (select severidade, count(*) n from al where estado = 'ativo' group by 1) x),
    'alertas_novos_24h', (select coalesce(jsonb_agg(jsonb_build_object('titulo', titulo, 'severidade', severidade) order by severidade desc, criado_em desc), '[]'::jsonb)
                          from (select * from al where estado = 'ativo' and criado_em > p_agora - interval '24 hours' order by criado_em desc limit 10) a),
    'resolvidos_24h', (select count(*) from al where estado = 'resolvido' and resolvido_em > p_agora - interval '24 hours'),
    'tarefas_abertas', (select count(*) from ta),
    'tarefas_atrasadas', (select coalesce(jsonb_agg(jsonb_build_object('titulo', titulo, 'prazo', prazo) order by prazo), '[]'::jsonb)
                          from (select * from ta where prazo < p_agora::date order by prazo limit 10) t),
    'tarefas_hoje', (select count(*) from ta where prazo = p_agora::date),
    'mensagens_rascunho', (select count(*) from public.mensagens_saida m where m.setor_id = p_setor and m.estado = 'rascunho' and m.criado_por not in (select u from ids)))
$$;
revoke execute on function public.resumo_setor(text, timestamptz) from public, anon, authenticated;

create or replace function public.painel_executivo(p_meses int default 12, p_agora timestamptz default now()) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_de date := (date_trunc('month', p_agora) - make_interval(months => greatest(p_meses, 1) - 1))::date; r jsonb;
begin
  with meses as (select to_char(m, 'YYYY-MM') as mes from generate_series(v_de, date_trunc('month', p_agora)::date, interval '1 month') m),
  ids as (select u from public.usuarios_teste() u),
  ped as (select * from public.pedidos p where p.criado_por not in (select u from ids)),
  est as (select to_char((dados ->> 'date')::date, 'YYYY-MM') as mes, (dados ->> 'total')::numeric as total, dados ->> 'status' as status
          from public.zoho_registros where produto = 'books' and modulo = 'estimates' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
          union all
          -- orcamentos criados no VEOS (versao vigente; robos de teste fora): aceito conta no mes da decisao
          select to_char(coalesce(case when o.estado in ('aceito', 'recusado') then o.decidido_em end, o.criado_em) at time zone 'America/Sao_Paulo', 'YYYY-MM'), o.valor_total,
                 case o.estado when 'aceito' then 'accepted' when 'recusado' then 'declined' when 'enviado' then 'sent' when 'expirado' then 'expired' else 'draft' end
          from public.comercial_orcamentos o
          where o.estado <> 'substituido' and o.criado_por not in (select u from ids)),
  inv as (select to_char((dados ->> 'date')::date, 'YYYY-MM') as mes, (dados ->> 'total')::numeric as total
          from public.zoho_registros where produto = 'books' and modulo = 'invoices' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
            and coalesce(dados ->> 'status', '') not in ('void', 'draft')),
  nf as (select to_char(n.emitida_em, 'YYYY-MM') as mes, n.valor from public.notas_fiscais n join ped p on p.id = n.pedido_id where p.estado <> 'cancelado'),
  par as (select x.* from public.parcelas x join ped p on p.id = x.pedido_id where p.estado <> 'cancelado' and x.estado <> 'cancelada')
  select jsonb_build_object(
    'de', v_de, 'ate', p_agora::date,
    'meses', (select jsonb_agg(jsonb_build_object(
        'mes', m.mes,
        -- venda fechada: aceito ou ja faturado no Zoho ('invoiced')
        'vendas_qtd', (select count(*) from est where est.mes = m.mes and status in ('accepted', 'invoiced')),
        'vendas_total', (select sum(total) from est where est.mes = m.mes and status in ('accepted', 'invoiced')),
        'nf_total', (select sum(valor) from nf where nf.mes = m.mes),
        'faturas_zoho_total', (select sum(total) from inv where inv.mes = m.mes),
        'caixa_previsto', (select sum(valor) from par where to_char(vencimento, 'YYYY-MM') = m.mes),
        'caixa_recebido', (select sum(coalesce(valor_recebido, valor)) from par where estado = 'recebida' and to_char(recebido_em, 'YYYY-MM') = m.mes)
      ) order by m.mes) from meses m),
    'tem_faturas_zoho', exists (select 1 from inv),
    'tem_nf', exists (select 1 from nf),
    'tem_parcelas', exists (select 1 from par),
    'pedidos', (select jsonb_build_object('qtd', count(*), 'valor', sum(valor_total), 'custo', sum(custo_total) filter (where custo_total is not null),
        'qtd_com_custo', count(*) filter (where custo_total is not null),
        'margem_bruta_orcada_pct', case when sum(valor_total) filter (where custo_total is not null) > 0
          then round(100 * (sum(valor_total) filter (where custo_total is not null) - sum(custo_total) filter (where custo_total is not null)) / sum(valor_total) filter (where custo_total is not null), 2) end,
        'por_estado', (select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb) from (select estado, count(*) n from ped group by estado) e))
      from ped where estado <> 'cancelado' and criado_em::date >= v_de),
    'a_receber', (select jsonb_build_object('aberto', sum(valor) filter (where estado = 'aberta'), 'vencido', sum(valor) filter (where estado = 'aberta' and vencimento < p_agora::date)) from par),
    'orcamentos', (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'qtd', n, 'total', t) order by n desc), '[]'::jsonb)
      from (select status, count(*) n, sum(total) t from est where mes >= to_char(v_de, 'YYYY-MM') group by status) s),
    'funil_crm', '[]'::jsonb, -- o funil agora e o do VEOS (tela Funil); o CRM do Zoho saiu do espelho em 21/12/2026
    'alertas', (select coalesce(jsonb_agg(jsonb_build_object('setor', setor_id, 'severidade', severidade, 'qtd', n) order by setor_id, severidade desc), '[]'::jsonb)
      from (select a.setor_id, a.severidade, count(*) n from public.alertas a where a.estado = 'ativo' and not public.alerta_eh_teste(a.chave, a.registro_id) group by 1, 2) a)
  ) into r;
  return r;
end $$;
revoke execute on function public.painel_executivo(int, timestamptz) from public, anon, authenticated;

-- Previsao de caixa por mes: entradas (parcelas de pedidos) e saidas (contas a pagar), previstas e realizadas.
-- p_teste = false: so dados reais; true: so os dos robos (os testes conferem o que gravaram).
create or replace function public.caixa_previsao(p_de date, p_ate date, p_teste boolean) returns jsonb language sql stable set search_path = '' as $$
  with ids as (select u from public.usuarios_teste() u),
  meses as (select to_char(m, 'YYYY-MM') mes from generate_series(date_trunc('month', p_de), date_trunc('month', p_ate), interval '1 month') m),
  ent as (select x.* from public.parcelas x join public.pedidos p on p.id = x.pedido_id
          where p.estado <> 'cancelado' and x.estado <> 'cancelada' and (p.criado_por in (select u from ids)) = p_teste),
  sai as (select * from public.contas_pagar k where k.estado <> 'cancelada' and (k.criado_por in (select u from ids)) = p_teste)
  select jsonb_build_object(
    'meses', (select jsonb_agg(jsonb_build_object('mes', m.mes,
        'entradas_previstas', (select coalesce(sum(valor), 0) from ent where estado = 'aberta' and to_char(vencimento, 'YYYY-MM') = m.mes),
        'entradas_realizadas', (select coalesce(sum(coalesce(valor_recebido, valor)), 0) from ent where estado = 'recebida' and to_char(recebido_em, 'YYYY-MM') = m.mes),
        'saidas_previstas', (select coalesce(sum(valor), 0) from sai where estado = 'aberta' and to_char(vencimento, 'YYYY-MM') = m.mes),
        'saidas_realizadas', (select coalesce(sum(coalesce(valor_pago, valor)), 0) from sai where estado = 'paga' and to_char(pago_em, 'YYYY-MM') = m.mes)) order by m.mes) from meses m),
    'entradas_vencidas', (select coalesce(sum(valor), 0) from ent where estado = 'aberta' and vencimento < current_date),
    'saidas_vencidas', (select coalesce(sum(valor), 0) from sai where estado = 'aberta' and vencimento < current_date))
$$;
create or replace function public.caixa_previsao(p_de date, p_ate date) returns jsonb language sql stable set search_path = '' as $$
  select public.caixa_previsao(p_de, p_ate, false)
$$;
revoke execute on function public.caixa_previsao(date, date, boolean) from public, anon, authenticated;
revoke execute on function public.caixa_previsao(date, date) from public, anon, authenticated;
