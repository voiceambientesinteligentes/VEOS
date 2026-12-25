-- PAINEL DE QUALQUER PERIODO (DEM-00012) e BASE DE MERCADO ACUMULATIVA (DEM-00009 e DEM-00010).
-- 1) painel_periodo(de, ate): o mesmo painel executivo para um ano ou intervalo. painel_executivo(meses) passa a chama-lo.
--    Correcao: orcamento "Faturado" (invoiced) do Zoho tambem e venda fechada; antes so "Aceito" contava em vendas.
--    Margem por mes: venda menos o custo cadastrado nos itens (so a parte da venda com custo), para nao inventar.
-- 2) mercado_achados: empresas encontradas em pesquisa (com fonte e data), somadas a base do CNPJ da Receita.
-- Aditiva e reversivel: drop function painel_periodo, mercado_resumo; drop table mercado_achados; reaplicar 20261222200000.

create or replace function public.painel_periodo(p_de date, p_ate date, p_agora timestamptz default now()) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_hoje date := (p_agora at time zone 'America/Sao_Paulo')::date; r jsonb;
begin
  if p_de is null or p_ate is null or p_ate < p_de then raise exception 'periodo invalido'; end if;
  with meses as (select to_char(m, 'YYYY-MM') as mes from generate_series(date_trunc('month', p_de)::timestamp, date_trunc('month', p_ate)::timestamp, interval '1 month') m),
  zoho as (select zoho_id, (dados ->> 'date')::date as dia, (dados ->> 'total')::numeric as total, dados ->> 'status' as status,
                  case when jsonb_typeof(dados -> 'line_items') = 'array' then dados -> 'line_items' else '[]'::jsonb end as itens
           from public.zoho_registros where produto = 'books' and modulo = 'estimates' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
             and dados ->> 'date' between to_char(p_de, 'YYYY-MM-DD') and to_char(p_ate, 'YYYY-MM-DD')),
  veos as (select o.id, (coalesce(case when o.estado in ('aceito', 'recusado') then o.decidido_em end, o.criado_em) at time zone 'America/Sao_Paulo')::date as dia, o.valor_total as total,
                  case o.estado when 'aceito' then 'accepted' when 'recusado' then 'declined' when 'enviado' then 'sent' when 'expirado' then 'expired' else 'draft' end as status
           from public.comercial_orcamentos o where o.estado <> 'substituido' and o.criado_por not in (select public.usuarios_teste())),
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
  nf as (select to_char(n.emitida_em, 'YYYY-MM') as mes, n.valor from public.notas_fiscais n join public.pedidos p on p.id = n.pedido_id
          where p.estado <> 'cancelado' and n.emitida_em::date between p_de and p_ate),
  par as (select x.* from public.parcelas x join public.pedidos p on p.id = x.pedido_id where p.estado <> 'cancelado' and x.estado <> 'cancelada'),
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
        'por_estado', (select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb) from (select estado, count(*) n from public.pedidos group by estado) e))
      from public.pedidos where estado <> 'cancelado' and (criado_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate),
    -- posicao de HOJE (nao do periodo): parcelas em aberto
    'a_receber', (select jsonb_build_object('aberto', sum(valor) filter (where estado = 'aberta'), 'vencido', sum(valor) filter (where estado = 'aberta' and vencimento < v_hoje)) from par),
    'orcamentos', (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'qtd', n, 'total', t) order by n desc), '[]'::jsonb)
      from (select status, count(*) n, sum(total) t from est group by status) s),
    'funil_crm', '[]'::jsonb,
    'alertas', (select coalesce(jsonb_agg(jsonb_build_object('setor', setor_id, 'severidade', severidade, 'qtd', n) order by setor_id, severidade desc), '[]'::jsonb)
      from (select setor_id, severidade, count(*) n from public.alertas where estado = 'ativo' group by 1, 2) a)
  ) into r;
  return r;
end $$;
revoke execute on function public.painel_periodo(date, date, timestamptz) from public, anon, authenticated;
grant execute on function public.painel_periodo(date, date, timestamptz) to service_role;

create or replace function public.painel_executivo(p_meses int default 12, p_agora timestamptz default now()) returns jsonb
language sql stable set search_path = '' as $$
  select public.painel_periodo(
    (date_trunc('month', p_agora at time zone 'America/Sao_Paulo') - make_interval(months => greatest(p_meses, 1) - 1))::date,
    (p_agora at time zone 'America/Sao_Paulo')::date, p_agora);
$$;
revoke execute on function public.painel_executivo(int, timestamptz) from public, anon, authenticated;
grant execute on function public.painel_executivo(int, timestamptz) to service_role;

-- ---------------------------------------------------------------- base de mercado
create table public.mercado_achados (
  id uuid primary key default gen_random_uuid(),
  segmento text not null default 'arquitetura' check (segmento in ('arquitetura', 'interiores', 'construtora', 'incorporadora', 'loja', 'outro')),
  nome text not null check (char_length(nome) between 2 and 200),
  nome_busca text not null check (char_length(nome_busca) between 2 and 200),
  municipio text not null check (municipio ~ '^[A-Z][A-Z ]{1,79}$'),     -- como a Receita escreve: maiusculas, sem acento
  uf text not null default 'SC' check (uf ~ '^[A-Z]{2}$'),
  base_confirmada boolean not null default true,                          -- false = atua na cidade, sede nao confirmada
  cnpj text check (cnpj is null or cnpj ~ '^\d{14}$'),                    -- quando se sabe (informado ou casado com a lista da Receita)
  instagram text, site text, email text, telefone text, bairro text,
  fonte text not null check (char_length(fonte) between 2 and 200),
  fonte_url text,
  visto_em date not null default (now() at time zone 'America/Sao_Paulo')::date,
  teste boolean not null default false,                                   -- robo de teste: nunca aparece para quem usa de verdade
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (teste, uf, municipio, segmento, nome_busca)
);
alter table public.mercado_achados enable row level security;
revoke all on table public.mercado_achados from anon, authenticated;

-- Contagem por cidade: Receita (CNPJ ativo; atividade principal separada da secundaria) + achados das pesquisas.
create function public.mercado_resumo(p_municipios text[], p_segmento text default 'arquitetura', p_teste boolean default false) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'municipio', m.nome,
    'receita', (select jsonb_build_object(
        'principal', count(*) filter (where e.cnae_principal = a.cnae),
        'secundaria', count(*) filter (where e.cnae_principal <> a.cnae),
        'com_email', count(*) filter (where e.cnae_principal = a.cnae and e.tem_email),
        'com_telefone', count(*) filter (where e.cnae_principal = a.cnae and e.tem_telefone),
        'ja_parceiros', count(*) filter (where e.lead_registro_id is not null),
        'competencia', max(e.competencia))
      from public.escritorios_cnpj e where e.situacao = 'ativa' and e.municipio = m.nome and a.cnae is not null and (e.cnae_principal = a.cnae or a.cnae = any (e.cnaes_secundarios))),
    'achados', (select jsonb_build_object('total', count(*), 'na_receita', count(*) filter (where x.na_lista), 'fora_da_receita', count(*) filter (where not x.na_lista and x.base_confirmada),
        'sede_nao_confirmada', count(*) filter (where not x.base_confirmada), 'ultima', max(x.visto_em))
      from (select y.*, exists (select 1 from public.escritorios_cnpj e where e.cnpj = y.cnpj and e.situacao = 'ativa') as na_lista
              from public.mercado_achados y where y.municipio = m.nome and y.segmento = p_segmento and y.teste = p_teste) x)
  ) order by m.ordem), '[]'::jsonb)
  from unnest(p_municipios) with ordinality m (nome, ordem)
  cross join (select case p_segmento when 'arquitetura' then '7111100' when 'interiores' then '7410202' end as cnae) a;
$$;
revoke execute on function public.mercado_resumo(text[], text, boolean) from public, anon, authenticated;
grant execute on function public.mercado_resumo(text[], text, boolean) to service_role;

-- ------------------------------------------------ cliente antigo importado nao e "cliente novo"
-- A importacao do cadastro do Zoho (scripts/importar-clientes-zoho.mjs, chave 'zoho-backup:<id>') traz quem ja era cliente:
-- nao acorda os diretores-agentes de vendas, marketing e secretaria a cada linha.
create or replace function public.evento_cliente() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_usuario_teste(new.criado_por) and new.chave not like 'zoho-backup:%' then
    perform public.evento_negocio_registrar('cliente.criado', 'clientes', new.id,
      jsonb_build_object('codigo', new.codigo));
  end if;
  return new;
end $$;
