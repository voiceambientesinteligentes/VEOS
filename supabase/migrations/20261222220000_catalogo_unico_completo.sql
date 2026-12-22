-- CATALOGO UNICO COMPLETO (COO-04, pedido do Fernando em 22/12/2026: "nao pode duplicar com o que puxamos do AliExpress e precisa ser
-- completo com ficha tecnica e tudo"). Nova versao da gravacao da mesclagem: alem do produto, grava
--   - categoria, marca e descricao;
--   - a ficha tecnica como uma "fonte" do produto (produto_fontes, sku_interno ZB-<item do Zoho>), com o link do anuncio quando o Zoho guarda;
--   - custo e preco de venda do Zoho (valores reais; R$ 1 ou menos e marcador provisorio e fica como lacuna), com historico de precos;
--   - itens repetidos no proprio Zoho (mesmo nome e SKU compativel) como vinculo CONFIRMADO ao mesmo produto (nao duplica).
-- O plano continua calculado pela regra pura domain/catalogo_unico.js (API e script usam a mesma regra).
-- Reversivel: os produtos criados tem origem 'zoho' e a observacao "Trazido do Zoho Books"; as fontes tem sku_interno 'ZB-%'.

create or replace function public.catalogo_mesclar_zoho(p jsonb, p_usuario uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  x jsonb; f jsonb; r text; novo uuid; cod text; ligados int := 0; criados int := 0; vinculos int := 0; pulados int := 0; fichas int := 0;
  v_custo numeric; v_venda numeric; v_data date;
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
  -- 3) item novo -> produto novo do VEOS completo (ficha, categoria, custo e preco do Zoho)
  for x in select * from jsonb_array_elements(coalesce(p -> 'novos', '[]'::jsonb)) loop
    if exists (select 1 from public.produtos where zoho_item_id = x ->> 'zoho_item_id')
       or exists (select 1 from public.produto_vinculos_zoho where zoho_item_id = x ->> 'zoho_item_id' and situacao in ('a_revisar', 'confirmado'))
       or length(coalesce(x ->> 'nome', '')) < 2 then
      pulados := pulados + 1; continue;
    end if;
    v_custo := nullif(x ->> 'custo', '')::numeric; v_venda := nullif(x ->> 'venda', '')::numeric;
    if v_custo is not null and v_custo <= 1 then v_custo := null; end if;
    if v_venda is not null and v_venda <= 1 then v_venda := null; end if;
    v_data := case when coalesce(x ->> 'data_zoho', '') ~ '^\d{4}-\d{2}-\d{2}$' then (x ->> 'data_zoho')::date else current_date end;
    cod := 'PRD-' || lpad(nextval('public.produto_numero_seq')::text, 4, '0');
    insert into public.produtos (codigo, nome, marca, modelo, unidade, tipo, categoria, situacao, descricao, zoho_item_id, origem, observacao,
                                 custo_ultimo, custo_data, preco_venda)
    values (cod, left(x ->> 'nome', 200), nullif(left(x ->> 'marca', 120), ''), nullif(left(x ->> 'modelo', 120), ''), coalesce(nullif(left(x ->> 'unidade', 20), ''), 'un'),
            case when x ->> 'tipo' = 'servico' then 'servico' else 'produto' end, nullif(left(x ->> 'categoria', 80), ''),
            case when x ->> 'situacao' = 'inativo' then 'inativo' else 'ativo' end,
            nullif(left(x ->> 'descricao', 5000), ''), x ->> 'zoho_item_id', 'zoho', left(x ->> 'observacao', 1000),
            v_custo, case when v_custo is not null then v_data end, v_venda)
    returning id into novo;
    criados := criados + 1;
    if v_custo is not null then
      insert into public.produto_precos_historico (produto_id, campo, de, para, motivo, origem, usuario)
      values (novo, 'custo_ultimo', null, v_custo, 'Último custo registrado no Zoho Books (item ' || (x ->> 'zoho_item_id') || ')', 'zoho', p_usuario);
    end if;
    if v_venda is not null then
      insert into public.produto_precos_historico (produto_id, campo, de, para, motivo, origem, usuario)
      values (novo, 'preco_venda', null, v_venda, 'Preço de venda praticado no Zoho Books (item ' || (x ->> 'zoho_item_id') || '), trazido no catálogo único', 'zoho', p_usuario);
    end if;
    -- ficha tecnica como fonte do produto
    f := coalesce(x -> 'fonte', '{}'::jsonb);
    insert into public.produto_fontes (produto_id, sku_interno, fornecedor, nome_fornecedor, titulo_atual, marca, modelo, aliexpress_id, link,
                                       ficha, ficha_texto, fonte_ficha, descricao, ultimo_preco)
    values (novo, 'ZB-' || (x ->> 'zoho_item_id'), nullif(left(f ->> 'fornecedor', 200), ''), left(coalesce(f ->> 'nome_fornecedor', x ->> 'nome'), 500), left(x ->> 'nome', 500),
            nullif(left(x ->> 'marca', 120), ''), nullif(left(x ->> 'modelo', 120), ''), nullif(f ->> 'aliexpress_id', ''), nullif(left(f ->> 'link', 500), ''),
            case when jsonb_typeof(f -> 'ficha') = 'array' then f -> 'ficha' else '[]'::jsonb end, nullif(left(f ->> 'ficha_texto', 5000), ''),
            nullif(left(f ->> 'fonte_ficha', 300), ''), nullif(left(f ->> 'descricao', 8000), ''), v_custo)
    on conflict (sku_interno) do nothing;
    if found then fichas := fichas + 1; end if;
    -- repetidos no proprio Zoho (mesmo nome, SKU compativel): mesmo produto, ja confirmado
    for r in select jsonb_array_elements_text(coalesce(x -> 'repetidos', '[]'::jsonb)) loop
      insert into public.produto_vinculos_zoho (produto_id, zoho_item_id, relacao, evidencia, situacao, preferencia, decidido_por, decidido_em)
      values (novo, r, 'mesmo_produto', 'mesmo nome (e SKU compatível) de outro item do Zoho; um só produto no catálogo único', 'confirmado', 'novo', p_usuario, now())
      on conflict (produto_id, zoho_item_id) do nothing;
      vinculos := vinculos + 1;
    end loop;
  end loop;
  return jsonb_build_object('ligados', ligados, 'criados', criados, 'fichas', fichas, 'vinculos', vinculos, 'pulados', pulados, 'por', p_usuario);
end $$;

revoke all on function public.catalogo_mesclar_zoho(jsonb, uuid) from public, anon, authenticated;
