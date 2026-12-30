-- PAINEL SEM OS DADOS DE TESTE: a funcao painel_periodo (20261225100000) nasceu sem o filtro que a painel_executivo ja tinha desde
-- 20261223000100. Pedidos, parcelas, notas e alertas dos robos entravam no resultado (ex.: "a receber" que nao era de cliente nenhum).
-- So a funcao muda, com a mesma assinatura e as mesmas chaves. Reversivel: reaplicar a definicao de 20261225100000.
create or replace function public.painel_periodo(p_de date, p_ate date, p_agora timestamptz default now()) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_hoje date := (p_agora at time zone 'America/Sao_Paulo')::date; r jsonb;
begin
  if p_de is null or p_ate is null or p_ate < p_de then raise exception 'periodo invalido'; end if;
  with meses as (select to_char(m, 'YYYY-MM') as mes from generate_series(date_trunc('month', p_de)::timestamp, date_trunc('month', p_ate)::timestamp, interval '1 month') m),
  ids as (select u from public.usuarios_teste() u),
  ped as (select * from public.pedidos p where p.criado_por not in (select u from ids)),
  zoho as (select zoho_id, (dados ->> 'date')::date as dia, (dados ->> 'total')::numeric as total, dados ->> 'status' as status,
                  case when jsonb_typeof(dados -> 'line_items') = 'array' then dados -> 'line_items' else '[]'::jsonb end as itens
           from public.zoho_registros where produto = 'books' and modulo = 'estimates' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
             and dados ->> 'date' between to_char(p_de, 'YYYY-MM-DD') and to_char(p_ate, 'YYYY-MM-DD')),
  veos as (select o.id, (coalesce(case when o.estado in ('aceito', 'recusado') then o.decidido_em end, o.criado_em) at time zone 'America/Sao_Paulo')::date as dia, o.valor_total as total,
                  case o.estado when 'aceito' then 'accepted' when 'recusado' then 'declined' when 'enviado' then 'sent' when 'expirado' then 'expired' else 'draft' end as status
           from public.comercial_orcamentos o where o.estado <> 'substituido' and o.criado_por not in (select u from ids)),
  -- custo de cada venda: no Zoho, compra de R$ 1 ou menos e o marcador de "sem custo" (servicos), nao um custo
  linhas as (
    select 'z' || z.zoho_id as orc, coalesce((l ->> 'item_total')::numeric, 0) as venda,
           case when i.dados ->> 'purchase_rate' ~ '^\d+(\.\d+)?$' and (i.dados ->> 'purchase_rate')::numeric > 1 then (i.dados ->> 'purchase_rate')::numeric * coalesce((l ->> 'quantity')::numeric, 0) end as custo
      from zoho z cross join lateral jsonb_array_elements(z.itens) l
      left join public.zoho_registros i on i.produto = 'books' and i.modulo = 'items' and i.zoho_id = l ->> 'item_id'
     where z.status in ('accepted', 'invoiced')
    union all
    select 'v' || v.id, it.quantidade * it.preco_unit, it.quantidade * it.custo_unit
      from veos v join public.comercial_orcamento_itens it on it.orcamento_id = v.id where v.status = 'accepted' and v.dia between p_de and p_ate),
  custos as (select orc, sum(venda) as linhas, coalesce(sum(venda) filter (where custo is not null), 0) as com_custo, coalesce(sum(custo), 0) as custo from linhas group by orc),
  est as (select 'z' || zoho_id as orc, to_char(dia, 'YYYY-MM') as mes, total, status, status in ('accepted', 'invoiced') as venda from zoho
          union all select 'v' || id, to_char(dia, 'YYYY-MM'), total, status, status = 'accepted' from veos where dia between p_de and p_ate),
  -- o desconto do orcamento vale para todas as linhas: a parte com custo recebe a mesma proporcao do total negociado
  vendas as (select e.mes, e.total, case when c.linhas > 0 then e.total * c.com_custo / c.linhas else 0 end as com_custo, case when c.linhas > 0 then c.custo else 0 end as custo
             from est e left join custos c on c.orc = e.orc where e.venda),
  inv as (select to_char((dados ->> 'date')::date, 'YYYY-MM') as mes, (dados ->> 'total')::numeric as total
          from public.zoho_registros where produto = 'books' and modulo = 'invoices' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
            and dados ->> 'date' between to_char(p_de, 'YYYY-MM-DD') and to_char(p_ate, 'YYYY-MM-DD') and coalesce(dados ->> 'status', '') not in ('void', 'draft')),
  nf as (select to_char(n.emitida_em, 'YYYY-MM') as mes, n.valor from public.notas_fiscais n join ped p on p.id = n.pedido_id
          where p.estado <> 'cancelado' and n.emitida_em::date between p_de and p_ate),
  par as (select x.* from public.parcelas x join ped p on p.id = x.pedido_id where p.estado <> 'cancelado' and x.estado <> 'cancelada'),
  -- periodo em aberto (termina hoje ou depois): o previsto vai ate o fim do ultimo mes
  prev as (select * from par where vencimento >= p_de and (vencimento <= p_ate or p_ate >= v_hoje)),
  rec as (select * from par where estado = 'recebida' and recebido_em::date between p_de and p_ate)
  select jsonb_build_object(
    'de', p_de, 'ate', p_ate,
    'meses', (select jsonb_agg(jsonb_build_object(
        'mes', m.mes,
        'vendas_qtd', (select count(*) from vendas where vendas.mes = m.mes),
        'vendas_total', (select sum(total) from vendas where vendas.mes = m.mes),
        'venda_com_custo', (select round(sum(com_custo), 2) from vendas where vendas.mes = m.mes),
        'custo_estimado', (select round(sum(custo), 2) from vendas where vendas.mes = m.mes),
        'nf_total', (select sum(valor) from nf where nf.mes = m.mes),
        'faturas_zoho_total', (select sum(total) from inv where inv.mes = m.mes),
        'caixa_previsto', (select sum(valor) from prev where to_char(vencimento, 'YYYY-MM') = m.mes),
        'caixa_recebido', (select sum(coalesce(valor_recebido, valor)) from rec where to_char(recebido_em, 'YYYY-MM') = m.mes)
      ) order by m.mes) from meses m),
    'tem_faturas_zoho', exists (select 1 from inv),
    'tem_nf', exists (select 1 from nf),
    'tem_parcelas', exists (select 1 from prev) or exists (select 1 from rec),
    'pedidos', (select jsonb_build_object('qtd', count(*), 'valor', sum(valor_total), 'custo', sum(custo_total) filter (where custo_total is not null),
        'qtd_com_custo', count(*) filter (where custo_total is not null),
        'margem_bruta_orcada_pct', case when sum(valor_total) filter (where custo_total is not null) > 0
          then round(100 * (sum(valor_total) filter (where custo_total is not null) - sum(custo_total) filter (where custo_total is not null)) / sum(valor_total) filter (where custo_total is not null), 2) end,
        'por_estado', (select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb) from (select estado, count(*) n from ped group by estado) e))
      from ped where estado <> 'cancelado' and (criado_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate),
    -- posicao de HOJE (nao do periodo): parcelas em aberto
    'a_receber', (select jsonb_build_object('aberto', sum(valor) filter (where estado = 'aberta'), 'vencido', sum(valor) filter (where estado = 'aberta' and vencimento < v_hoje)) from par),
    'orcamentos', (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'qtd', n, 'total', t) order by n desc), '[]'::jsonb)
      from (select status, count(*) n, sum(total) t from est group by status) s),
    'funil_crm', '[]'::jsonb,
    'alertas', (select coalesce(jsonb_agg(jsonb_build_object('setor', setor_id, 'severidade', severidade, 'qtd', n) order by setor_id, severidade desc), '[]'::jsonb)
      from (select a.setor_id, a.severidade, count(*) n from public.alertas a where a.estado = 'ativo' and not public.alerta_eh_teste(a.chave, a.registro_id) group by 1, 2) a)
  ) into r;
  return r;
end $$;
revoke execute on function public.painel_periodo(date, date, timestamptz) from public, anon, authenticated;
grant execute on function public.painel_periodo(date, date, timestamptz) to service_role;
