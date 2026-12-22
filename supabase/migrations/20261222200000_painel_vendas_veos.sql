-- VISAO GERAL SEM DEPENDER DO ZOHO (CIO-05): "vendas aceitas" e "orcamentos por situacao" passam a somar tambem os orcamentos
-- criados no VEOS (antes so os do Zoho Books); o funil do CRM do Zoho (fora do espelho desde 21/12/2026) sai do painel.
-- Mesma assinatura e mesmas chaves (funil_crm volta lista vazia). Reversivel: reaplicar 20261001160000_painel_executivo.sql.
create or replace function public.painel_executivo(p_meses int default 12, p_agora timestamptz default now()) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_de date := (date_trunc('month', p_agora) - make_interval(months => greatest(p_meses, 1) - 1))::date; r jsonb;
begin
  with meses as (select to_char(m, 'YYYY-MM') as mes from generate_series(v_de, date_trunc('month', p_agora)::date, interval '1 month') m),
  est as (select to_char((dados ->> 'date')::date, 'YYYY-MM') as mes, (dados ->> 'total')::numeric as total, dados ->> 'status' as status
          from public.zoho_registros where produto = 'books' and modulo = 'estimates' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
          union all
          -- orcamentos criados no VEOS (versao vigente; robos de teste fora): aceito conta no mes da decisao
          select to_char(coalesce(case when o.estado in ('aceito', 'recusado') then o.decidido_em end, o.criado_em) at time zone 'America/Sao_Paulo', 'YYYY-MM'), o.valor_total,
                 case o.estado when 'aceito' then 'accepted' when 'recusado' then 'declined' when 'enviado' then 'sent' when 'expirado' then 'expired' else 'draft' end
          from public.comercial_orcamentos o
          where o.estado <> 'substituido' and o.criado_por not in (select public.usuarios_teste())),
  inv as (select to_char((dados ->> 'date')::date, 'YYYY-MM') as mes, (dados ->> 'total')::numeric as total
          from public.zoho_registros where produto = 'books' and modulo = 'invoices' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
            and coalesce(dados ->> 'status', '') not in ('void', 'draft')),
  nf as (select to_char(n.emitida_em, 'YYYY-MM') as mes, n.valor from public.notas_fiscais n join public.pedidos p on p.id = n.pedido_id where p.estado <> 'cancelado'),
  par as (select x.* from public.parcelas x join public.pedidos p on p.id = x.pedido_id where p.estado <> 'cancelado' and x.estado <> 'cancelada')
  select jsonb_build_object(
    'de', v_de, 'ate', p_agora::date,
    'meses', (select jsonb_agg(jsonb_build_object(
        'mes', m.mes,
        'vendas_qtd', (select count(*) from est where est.mes = m.mes and status = 'accepted'),
        'vendas_total', (select sum(total) from est where est.mes = m.mes and status = 'accepted'),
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
        'por_estado', (select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb) from (select estado, count(*) n from public.pedidos group by estado) e))
      from public.pedidos where estado <> 'cancelado' and criado_em::date >= v_de),
    'a_receber', (select jsonb_build_object('aberto', sum(valor) filter (where estado = 'aberta'), 'vencido', sum(valor) filter (where estado = 'aberta' and vencimento < p_agora::date)) from par),
    'orcamentos', (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'qtd', n, 'total', t) order by n desc), '[]'::jsonb)
      from (select status, count(*) n, sum(total) t from est where mes >= to_char(v_de, 'YYYY-MM') group by status) s),
    'funil_crm', '[]'::jsonb, -- o funil agora e o do VEOS (tela Funil); o CRM do Zoho saiu do espelho em 21/12/2026
    'alertas', (select coalesce(jsonb_agg(jsonb_build_object('setor', setor_id, 'severidade', severidade, 'qtd', n) order by setor_id, severidade desc), '[]'::jsonb)
      from (select setor_id, severidade, count(*) n from public.alertas where estado = 'ativo' group by 1, 2) a)
  ) into r;
  return r;
end $$;
revoke execute on function public.painel_executivo(int, timestamptz) from public, anon, authenticated;
