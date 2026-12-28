-- ORCAMENTOS DO ZOHO EM VERSAO LEVE (28/12/2026). Seis telas (diagnostico, simulador, negociacao, estrategia, painel do dono,
-- saude do caixa) e seis perguntas da IA liam o documento inteiro de cada orcamento do espelho, com dezenas de campos por
-- linha que ninguem usa. O banco montava tudo na memoria a cada abertura: a tela levava 9 segundos e, somada as baterias
-- automaticas, ajudou a esgotar a memoria do plano gratis (banco fora do ar em 28/12, 17h33).
-- Aqui o banco entrega so os campos que as contas usam, com os MESMOS nomes do Zoho e os mesmos valores. Cada documento e
-- aberto uma vez so (jsonb_to_record). Leitura apenas do servidor: as telas continuam pedindo pela API, com a permissao delas.
create or replace function public.zoho_orcamentos_resumo() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'estimate_number', e.estimate_number, 'date', e.date, 'status', e.status, 'expiry_date', e.expiry_date,
    'customer_id', e.customer_id, 'customer_name', e.customer_name, 'contact_number', e.contact_number, 'salesperson_name', e.salesperson_name,
    'discount_total', e.discount_total, 'adjustment', e.adjustment, 'total', e.total, 'tax_total', e.tax_total,
    'subject_content', e.subject_content, 'terms', e.terms, 'notes', e.notes,
    'line_items', coalesce((
      select jsonb_agg(jsonb_build_object('item_id', l.item_id, 'item_order', l.item_order, 'name', left(l.name, 120), 'quantity', l.quantity,
        'rate', l.rate, 'item_total', l.item_total, 'unit', l.unit) order by l.n)
      from (select x.*, t.n from jsonb_array_elements(case when jsonb_typeof(e.line_items) = 'array' then e.line_items else '[]'::jsonb end) with ordinality as t(linha, n)
            cross join lateral jsonb_to_record(t.linha) as x(item_id text, item_order jsonb, name text, quantity jsonb, rate jsonb, item_total jsonb, unit text)) l
    ), '[]'::jsonb))), '[]'::jsonb)
  from public.zoho_registros r
  cross join lateral jsonb_to_record(r.dados) as e(estimate_number text, date text, status text, expiry_date text, customer_id text, customer_name text,
    contact_number text, salesperson_name text, discount_total jsonb, adjustment jsonb, total jsonb, tax_total jsonb, subject_content text, terms text, notes text, line_items jsonb)
  where r.produto = 'books' and r.modulo = 'estimates' and not r.excluido;
$$;
revoke all on function public.zoho_orcamentos_resumo() from public, anon, authenticated;
grant execute on function public.zoho_orcamentos_resumo() to service_role;
