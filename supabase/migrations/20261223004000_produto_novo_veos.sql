-- PRODUTO NOVO DIRETO NO VEOS (22/12/2026): operacoes e direcao cadastram um produto sem passar pelo Zoho nem pela fila de
-- pendentes. Codigo PRD automatico (mesma sequencia produto_numero_seq dos outros cadastros), marca, modelo, unidade, tipo,
-- categoria (os nomes do catalogo unico), descricao, custo e preco de venda (pela funcao produto_preco, com historico) e a
-- ficha tecnica como uma "fonte" do produto (produto_fontes, sku_interno VEOS-<codigo>), igual a mesclagem do Zoho.
-- A foto vai pela rota do servidor (POST /produtos/:id/foto) para o bucket privado "produtos".
-- Robos de teste: criado_por guarda quem cadastrou; a API esconde dos usuarios reais o que um robo cadastrou.
-- Idempotencia: chave_criacao (usuario:Idempotency-Key); repetir a mesma chamada devolve o mesmo produto.
alter table public.produtos add column if not exists criado_por uuid;
alter table public.produtos add column if not exists chave_criacao text;
create unique index if not exists produtos_chave_criacao on public.produtos (chave_criacao) where chave_criacao is not null;

create or replace function public.produto_criar(p jsonb, p_usuario uuid) returns jsonb language plpgsql set search_path = '' as $$
declare
  ja public.produtos; novo uuid; cod text; v_nome text; v_tipo text; v_custo numeric; v_preco numeric; v_ficha jsonb;
begin
  if coalesce(p ->> 'chave', '') <> '' then
    select * into ja from public.produtos where chave_criacao = p ->> 'chave';
    if ja.id is not null then return jsonb_build_object('ok', true, 'produto_id', ja.id, 'codigo', ja.codigo, 'repetido', true); end if;
  end if;
  v_nome := left(trim(coalesce(p ->> 'nome', '')), 200);
  if length(v_nome) < 2 then raise exception 'informe o nome do produto'; end if;
  v_tipo := case when p ->> 'tipo' = 'servico' then 'servico' else 'produto' end;
  v_custo := nullif(p ->> 'custo', '')::numeric;
  v_preco := nullif(p ->> 'preco_venda', '')::numeric;
  if v_custo is not null and v_custo <= 0 then raise exception 'custo deve ser maior que zero (sem valor = lacuna)'; end if;
  if v_preco is not null and v_preco <= 0 then raise exception 'preço de venda deve ser maior que zero (sem valor = lacuna)'; end if;
  v_ficha := case when jsonb_typeof(p -> 'ficha') = 'array' then p -> 'ficha' else '[]'::jsonb end;

  -- proximo codigo livre (a sequencia ja segue o maior PRD; o laco so protege de codigo digitado a mao)
  loop
    cod := 'PRD-' || lpad(nextval('public.produto_numero_seq')::text, 4, '0');
    exit when not exists (select 1 from public.produtos where codigo = cod);
  end loop;

  insert into public.produtos (codigo, nome, marca, modelo, unidade, tipo, categoria, situacao, descricao, origem, observacao, criado_por, chave_criacao)
  values (cod, v_nome, nullif(left(trim(p ->> 'marca'), 120), ''), nullif(left(trim(p ->> 'modelo'), 120), ''),
          coalesce(nullif(left(trim(p ->> 'unidade'), 20), ''), 'un'), v_tipo, nullif(left(trim(p ->> 'categoria'), 80), ''), 'ativo',
          nullif(left(trim(p ->> 'descricao'), 5000), ''), 'manual',
          'Cadastrado direto no VEOS em ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || '.', p_usuario, nullif(p ->> 'chave', ''))
  returning id into novo;

  -- custo e preco pela funcao de sempre (historico com quem e por que)
  if v_custo is not null then perform public.produto_preco(novo, 'custo_ultimo', v_custo, 'Cadastro do produto no VEOS', p_usuario); end if;
  if v_preco is not null then perform public.produto_preco(novo, 'preco_venda', v_preco, 'Preço definido no cadastro do produto no VEOS', p_usuario); end if;

  -- ficha tecnica como fonte do produto (a tela do produto junta as fichas das fontes)
  if jsonb_array_length(v_ficha) > 0 then
    insert into public.produto_fontes (produto_id, sku_interno, nome_fornecedor, titulo_atual, marca, modelo, ficha, fonte_ficha)
    values (novo, 'VEOS-' || cod, v_nome, v_nome, nullif(left(trim(p ->> 'marca'), 120), ''), nullif(left(trim(p ->> 'modelo'), 120), ''), v_ficha, 'cadastro no VEOS')
    on conflict (sku_interno) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'produto_id', novo, 'codigo', cod, 'repetido', false);
end $$;
revoke execute on function public.produto_criar(jsonb, uuid) from public, anon, authenticated;
