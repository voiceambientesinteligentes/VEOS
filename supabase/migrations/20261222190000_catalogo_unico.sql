-- CATALOGO UNICO (COO-04, BIB-0077): todos os itens do Zoho Books passam a ter UM produto no catalogo do VEOS, sem duplicar.
-- O espelho books/items continua igual (somente leitura). Custo e preco de venda NAO sao copiados (alcada propria; ficam na observacao).
-- O plano (quem liga, quem vira vinculo a revisar, quem vira produto novo) e calculado pela regra pura domain/catalogo_unico.js na API;
-- aqui so a gravacao, de uma vez (tudo ou nada), conferindo de novo para nao duplicar se duas pessoas clicarem juntas.
-- Reversivel: drop function public.catalogo_mesclar_zoho(jsonb, uuid); drop index public.produtos_zoho_item_unico;
--   (os produtos criados ficam com origem 'zoho' e a observacao "Trazido do Zoho Books"; podem ser marcados como excluidos na tela)

create unique index if not exists produtos_zoho_item_unico on public.produtos (zoho_item_id) where zoho_item_id is not null;

create or replace function public.catalogo_mesclar_zoho(p jsonb, p_usuario uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  x jsonb; r text; novo uuid; cod text; ligados int := 0; criados int := 0; vinculos int := 0; pulados int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('catalogo_mesclar_zoho'));
  -- 1) vinculo confirmado -> o produto passa a guardar o item do Zoho (estoque, compras e pedidos usam esse id)
  for x in select * from jsonb_array_elements(coalesce(p -> 'ligar', '[]'::jsonb)) loop
    update public.produtos set zoho_item_id = x ->> 'zoho_item_id', atualizado_em = now()
     where id = (x ->> 'produto_id')::uuid and zoho_item_id is null
       and not exists (select 1 from public.produtos o where o.zoho_item_id = x ->> 'zoho_item_id');
    if found then ligados := ligados + 1; else pulados := pulados + 1; end if;
  end loop;
  -- 2) item com o mesmo nome/SKU de um produto -> vinculo A REVISAR (decisao humana em Catalogo -> Revisar duplicados)
  for x in select * from jsonb_array_elements(coalesce(p -> 'parecidos', '[]'::jsonb)) loop
    insert into public.produto_vinculos_zoho (produto_id, zoho_item_id, relacao, evidencia, situacao)
    values ((x ->> 'produto_id')::uuid, x ->> 'zoho_item_id', 'possivel_duplicado', left(coalesce(x ->> 'evidencia', 'catálogo único'), 300), 'a_revisar')
    on conflict (produto_id, zoho_item_id) do nothing;
    if found then vinculos := vinculos + 1; end if;
  end loop;
  -- 3) item novo -> produto novo do VEOS (codigo na sequencia PRD-), sem custo nem preco; repetidos no Zoho viram vinculo a revisar dele
  for x in select * from jsonb_array_elements(coalesce(p -> 'novos', '[]'::jsonb)) loop
    if exists (select 1 from public.produtos where zoho_item_id = x ->> 'zoho_item_id')
       or exists (select 1 from public.produto_vinculos_zoho where zoho_item_id = x ->> 'zoho_item_id' and situacao in ('a_revisar', 'confirmado'))
       or length(coalesce(x ->> 'nome', '')) < 2 then
      pulados := pulados + 1; continue;
    end if;
    cod := 'PRD-' || lpad(nextval('public.produto_numero_seq')::text, 4, '0');
    insert into public.produtos (codigo, nome, marca, modelo, unidade, tipo, situacao, descricao, zoho_item_id, origem, observacao)
    values (cod, left(x ->> 'nome', 200), nullif(left(x ->> 'marca', 120), ''), nullif(left(x ->> 'modelo', 120), ''), coalesce(nullif(left(x ->> 'unidade', 20), ''), 'un'),
            case when x ->> 'tipo' = 'servico' then 'servico' else 'produto' end, case when x ->> 'situacao' = 'inativo' then 'inativo' else 'ativo' end,
            nullif(left(x ->> 'descricao', 5000), ''), x ->> 'zoho_item_id', 'zoho', left(x ->> 'observacao', 1000))
    returning id into novo;
    criados := criados + 1;
    for r in select jsonb_array_elements_text(coalesce(x -> 'repetidos', '[]'::jsonb)) loop
      insert into public.produto_vinculos_zoho (produto_id, zoho_item_id, relacao, evidencia, situacao)
      values (novo, r, 'possivel_duplicado', 'mesmo nome de outro item do Zoho (catálogo único)', 'a_revisar')
      on conflict (produto_id, zoho_item_id) do nothing;
      vinculos := vinculos + 1;
    end loop;
  end loop;
  return jsonb_build_object('ligados', ligados, 'criados', criados, 'vinculos_a_revisar', vinculos, 'pulados', pulados, 'por', p_usuario);
end $$;

revoke all on function public.catalogo_mesclar_zoho(jsonb, uuid) from public, anon, authenticated;
