-- Testes do PAINEL EXECUTIVO (agregados). Dados TESTE isolados; tudo desfeito no fim.
-- Uso: npx supabase db query --linked -f tests/banco/painel.sql
begin;
create temp table resultado (n serial, passo text, ok boolean, detalhe text) on commit drop;

do $$
declare u uuid := '00000000-0000-0000-0000-0000000d0001'; p1 uuid; p2 uuid; antes jsonb; r jsonb; mes text := to_char(now(), 'YYYY-MM'); m jsonb;
begin
  antes := public.painel_executivo(12);
  insert into resultado (passo, ok, detalhe) values ('1. 12 meses em ordem, terminando no mês atual',
    jsonb_array_length(antes -> 'meses') = 12 and antes -> 'meses' -> 11 ->> 'mes' = mes and antes -> 'meses' -> 0 ->> 'mes' < mes, null);

  insert into public.pedidos (chave, cliente_nome, estado, valor_total, custo_total, criado_por) values ('TESTE-PAINEL-1', 'Cliente TESTE', 'entregue', 10000, 6000, u) returning id into p1;
  insert into public.pedidos (chave, cliente_nome, estado, valor_total, custo_total, criado_por) values ('TESTE-PAINEL-2', 'Cliente TESTE', 'cancelado', 50000, 1000, u) returning id into p2;
  insert into public.parcelas (pedido_id, numero, vencimento, valor, estado, recebido_em, valor_recebido) values
    (p1, 1, current_date, 4000, 'recebida', current_date, 4000), (p1, 2, current_date + 1, 6000, 'aberta', null, null), (p2, 1, current_date, 50000, 'aberta', null, null);
  insert into public.notas_fiscais (pedido_id, tipo, numero, emitida_em, valor, registrada_por) values (p1, 'NF-e', 'TESTE9001', current_date, 10000, u), (p2, 'NF-e', 'TESTE9002', current_date, 50000, u);
  r := public.painel_executivo(12);
  m := r -> 'meses' -> 11;
  insert into resultado (passo, ok, detalhe) values ('2. NF do mês soma só pedidos não cancelados',
    coalesce((m ->> 'nf_total')::numeric, 0) - coalesce((antes -> 'meses' -> 11 ->> 'nf_total')::numeric, 0) = 10000, m::text);
  insert into resultado (passo, ok, detalhe) values ('3. caixa previsto x recebido no mês (cancelado fora)',
    coalesce((m ->> 'caixa_recebido')::numeric, 0) - coalesce((antes -> 'meses' -> 11 ->> 'caixa_recebido')::numeric, 0) = 4000
    and coalesce((m ->> 'caixa_previsto')::numeric, 0) - coalesce((antes -> 'meses' -> 11 ->> 'caixa_previsto')::numeric, 0) = 10000, m::text);
  insert into resultado (passo, ok, detalhe) values ('4. margem bruta orçada = (valor - custo) / valor dos pedidos não cancelados',
    (r -> 'pedidos' ->> 'margem_bruta_orcada_pct')::numeric = round(100 * ((r -> 'pedidos' ->> 'valor')::numeric - (r -> 'pedidos' ->> 'custo')::numeric) / (r -> 'pedidos' ->> 'valor')::numeric, 2)
    and (r -> 'pedidos' ->> 'qtd')::int = coalesce((antes -> 'pedidos' ->> 'qtd')::int, 0) + 1, (r -> 'pedidos')::text);
  insert into resultado (passo, ok, detalhe) values ('5. a receber em aberto inclui a parcela aberta do pedido ativo',
    coalesce((r -> 'a_receber' ->> 'aberto')::numeric, 0) - coalesce((antes -> 'a_receber' ->> 'aberto')::numeric, 0) = 6000, (r -> 'a_receber')::text);
  insert into resultado (passo, ok, detalhe) values ('6. sem faturas no Zoho Books: sinalizado (lacuna, não zero)',
    (r ->> 'tem_faturas_zoho')::boolean = exists (select 1 from public.zoho_registros where produto = 'books' and modulo = 'invoices' and not excluido) and (r ->> 'tem_nf')::boolean, null);
  insert into resultado (passo, ok, detalhe) values ('7. funil do CRM e orçamentos por situação vêm do espelho',
    jsonb_typeof(r -> 'funil_crm') = 'array' and jsonb_typeof(r -> 'orcamentos') = 'array', left((r -> 'funil_crm')::text, 150));
  insert into resultado (passo, ok, detalhe) values ('8. só o servidor executa', not has_function_privilege('authenticated', 'public.painel_executivo(int, timestamptz)', 'execute'), null);
end $$;

-- Painel de um periodo (1998: ano sem nenhum dado real), base de mercado e cliente antigo importado
do $$
declare u uuid := '00000000-0000-0000-0000-0000000d0001'; r jsonb; j jsonb; m jsonb; c1 uuid; c2 uuid;
begin
  insert into public.zoho_registros (produto, modulo, zoho_id, nome, dados) values
    ('books', 'items', 'TESTE-IT1', 'item', '{"purchase_rate": 600}'), ('books', 'items', 'TESTE-IT2', 'servico', '{"purchase_rate": 1}'),
    ('books', 'estimates', 'TESTE-E1', 'a', '{"date":"1998-01-10","total":900,"status":"accepted","line_items":[{"item_id":"TESTE-IT1","quantity":1,"item_total":1000}]}'),
    ('books', 'estimates', 'TESTE-E2', 'b', '{"date":"1998-03-31","total":500,"status":"invoiced","line_items":[{"item_id":"TESTE-IT2","quantity":1,"item_total":500}]}'),
    ('books', 'estimates', 'TESTE-E3', 'c', '{"date":"1998-03-05","total":700,"status":"declined","line_items":[]}'),
    ('books', 'estimates', 'TESTE-E4', 'd', '{"date":"1999-01-01","total":9999,"status":"accepted","line_items":[]}'),
    ('books', 'estimates', 'TESTE-E5', 'e', '{"date":"","total":9999,"status":"accepted"}');
  r := public.painel_periodo('1998-01-01', '1998-12-31'); j := r -> 'meses' -> 0; m := r -> 'meses' -> 2;
  insert into resultado (passo, ok, detalhe) values ('9. período fechado: 12 meses só daquele ano; faturado conta como venda',
    jsonb_array_length(r -> 'meses') = 12 and (j ->> 'vendas_total')::numeric = 900 and (m ->> 'vendas_qtd')::int = 1 and (m ->> 'vendas_total')::numeric = 500 and r -> 'meses' -> 11 ->> 'mes' = '1998-12', (r -> 'meses')::text);
  insert into resultado (passo, ok, detalhe) values ('10. margem: desconto proporcional e serviço sem custo (R$ 1) fora da base',
    (j ->> 'venda_com_custo')::numeric = 900 and (j ->> 'custo_estimado')::numeric = 600 and coalesce((m ->> 'venda_com_custo')::numeric, 0) = 0, j::text || m::text);
  insert into resultado (passo, ok, detalhe) values ('11. período sem dado fica nulo, não zero; orçamentos só do período',
    r -> 'meses' -> 5 ->> 'vendas_total' is null and not (r ->> 'tem_nf')::boolean and not (r ->> 'tem_parcelas')::boolean and (select sum((o ->> 'qtd')::int) from jsonb_array_elements(r -> 'orcamentos') o) = 3, (r -> 'orcamentos')::text);
  begin perform public.painel_periodo('1998-12-31', '1998-01-01'); insert into resultado (passo, ok) values ('12. fim antes do início é recusado', false);
  exception when raise_exception then insert into resultado (passo, ok) values ('12. fim antes do início é recusado', true); end;

  insert into public.escritorios_cnpj (cnpj, cnpj_basico, area, cnae_principal, cnaes_secundarios, uf, municipio, competencia, email, situacao) values
    ('99999999000101', '99999999', 'arquitetura', '7111100', '{}', 'SC', 'CIDADE TESTE', '2026-12', 'a@teste.invalid', 'ativa'), ('99999999000102', '99999999', 'arquitetura', '7410202', '{7111100}', 'SC', 'CIDADE TESTE', '2026-12', null, 'ativa'),
    ('99999999000103', '99999999', 'arquitetura', '7111100', '{}', 'SC', 'CIDADE TESTE', '2026-12', null, 'fora_da_lista');
  insert into public.mercado_achados (nome, nome_busca, municipio, fonte, cnpj, base_confirmada, teste, criado_por) values
    ('Aa', 'aa', 'CIDADE TESTE', 'TESTE', '99999999000101', true, true, u), ('Bb', 'bb', 'CIDADE TESTE', 'TESTE', '99999999000199', true, true, u), ('Cc', 'cc', 'CIDADE TESTE', 'TESTE', null, false, true, u), ('Dd', 'dd', 'CIDADE TESTE', 'TESTE', null, true, false, u);
  r := public.mercado_resumo(array['CIDADE TESTE'], 'arquitetura', true) -> 0;
  insert into resultado (passo, ok, detalhe) values ('13. mercado: Receita (principal e secundária) e achados separados; dado de teste não se mistura',
    r -> 'receita' ->> 'principal' = '1' and r -> 'receita' ->> 'secundaria' = '1' and r -> 'achados' ->> 'total' = '3' and r -> 'achados' ->> 'na_receita' = '1' and r -> 'achados' ->> 'fora_da_receita' = '1' and r -> 'achados' ->> 'sede_nao_confirmada' = '1'
    and public.mercado_resumo(array['CIDADE TESTE'], 'arquitetura', false) -> 0 -> 'achados' ->> 'total' = '1', r::text);
  insert into resultado (passo, ok) values ('14. só o servidor executa e lê (período e mercado)',
    not has_function_privilege('authenticated', 'public.painel_periodo(date, date, timestamptz)', 'execute') and not has_function_privilege('anon', 'public.mercado_resumo(text[], text, boolean)', 'execute')
    and not has_table_privilege('authenticated', 'public.mercado_achados', 'select') and (select relrowsecurity from pg_class where oid = 'public.mercado_achados'::regclass));

  insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0000-0000000d0002', 'pessoa.painel@exemplo.com', 'authenticated', 'authenticated'); u := '00000000-0000-0000-0000-0000000d0002';
  insert into public.clientes (chave, nome, criado_por) values ('zoho-backup:TESTE1', 'Cliente antigo TESTE', u) returning id into c1;
  insert into public.clientes (chave, nome, criado_por) values ('TESTE-PAINEL-CLI', 'Cliente novo TESTE', u) returning id into c2;
  insert into resultado (passo, ok) values ('15. cliente antigo importado do Zoho não acorda os diretores; cliente novo acorda',
    not exists (select 1 from public.eventos_negocio where registro_id = c1) and exists (select 1 from public.eventos_negocio where registro_id = c2));
end $$;

select n, passo, ok, left(detalhe, 200) as detalhe from resultado order by n;
rollback;
