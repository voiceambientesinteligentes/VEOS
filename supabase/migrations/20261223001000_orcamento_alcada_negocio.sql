-- ORCAMENTO DO VEOS: alcada aplicada no servidor e ligacao com o negocio do funil (22/12/2026).
-- (1) aprovado_por/aprovado_em: quando a alcada da Politica V1 exige a direcao (calculada pela API e gravada em
--     resumo.alcada / resumo.precisa_direcao), so a direcao marca "enviado" e gera o pedido, OU um usuario de papel
--     direcao aprova o orcamento antes (POST comercial/orcamentos/:id/aprovar). Cada versao nova precisa de nova aprovacao.
-- (2) registro_id: negocio (oportunidade do Comercial) ligado ao orcamento; nova versao herda o negocio da anterior.
--     No aceite (pedido gerado) a API move o negocio para "ganha" com a data do ganho.
alter table public.comercial_orcamentos
  add column if not exists registro_id uuid references public.registros (id),
  add column if not exists aprovado_por uuid references auth.users (id),
  add column if not exists aprovado_em timestamptz;
create index if not exists comercial_orcamentos_registro on public.comercial_orcamentos (registro_id) where registro_id is not null;

-- Mesma funcao de 20261104120000 + registro_id (herdado da versao anterior quando nao vier).
create or replace function public.orcamento_veos_criar(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_id uuid; v_ex uuid; v_serie uuid; v_versao integer := 1; v_anterior public.comercial_orcamentos;
  i jsonb; n integer := 0; v_registro uuid := nullif(p ->> 'registro_id', '')::uuid;
begin
  select id into v_ex from public.comercial_orcamentos where chave = p ->> 'chave';
  if v_ex is not null then return jsonb_build_object('id', v_ex, 'repetido', true, 'numero', (select numero from public.comercial_orcamentos where id = v_ex)); end if;
  if jsonb_array_length(coalesce(p -> 'itens', '[]')) = 0 then raise exception 'orçamento sem itens'; end if;
  if jsonb_array_length(coalesce(p -> 'itens', '[]')) > 300 then raise exception 'o orçamento precisa de até 300 itens'; end if;
  if p ->> 'cliente_id' is not null and not exists (select 1 from public.clientes where id = (p ->> 'cliente_id')::uuid) then raise exception 'cliente inexistente'; end if;
  if v_registro is not null and not exists (select 1 from public.registros where id = v_registro and setor_id = 'vendas' and tipo = 'oportunidade') then raise exception 'negócio do funil inexistente'; end if;
  if p ->> 'substitui' is not null then
    select * into v_anterior from public.comercial_orcamentos where id = (p ->> 'substitui')::uuid for update;
    if v_anterior.id is null then raise exception 'orçamento anterior inexistente'; end if;
    if v_anterior.estado = 'substituido' then raise exception 'este orçamento já foi substituído por outra versão'; end if;
    if v_anterior.estado not in ('rascunho', 'enviado', 'expirado') then raise exception 'orçamento % não pode ganhar nova versão', v_anterior.estado; end if;
    v_serie := v_anterior.serie; v_versao := v_anterior.versao + 1;
    v_registro := coalesce(v_registro, v_anterior.registro_id);
  else
    v_serie := gen_random_uuid();
  end if;
  insert into public.comercial_orcamentos (serie, versao, chave, cliente_nome, cliente_zoho_id, cliente_id, referencia, condicao, valor_total, desconto, resumo, observacao, validade, prazo_execucao, substitui, registro_id, criado_por)
  values (v_serie, v_versao, p ->> 'chave', p ->> 'cliente_nome', nullif(p ->> 'cliente_zoho_id', ''), nullif(p ->> 'cliente_id', '')::uuid, nullif(p ->> 'referencia', ''), nullif(p ->> 'condicao', ''),
          (p ->> 'valor_total')::numeric, nullif(p ->> 'desconto', '')::numeric, coalesce(p -> 'resumo', '{}'::jsonb), nullif(p ->> 'observacao', ''),
          nullif(p ->> 'validade', '')::date, nullif(p ->> 'prazo_execucao', ''), v_anterior.id, v_registro, (p ->> 'usuario')::uuid)
  returning id into v_id;
  for i in select * from jsonb_array_elements(p -> 'itens') loop
    n := n + 1;
    insert into public.comercial_orcamento_itens (orcamento_id, ordem, secao, item_id, produto_id, nome, descricao, tipo, quantidade, unidade, preco_unit, custo_unit)
    values (v_id, n, nullif(i ->> 'secao', ''), nullif(i ->> 'item_id', ''), nullif(i ->> 'produto_id', '')::uuid, i ->> 'nome', nullif(i ->> 'descricao', ''), i ->> 'tipo',
            (i ->> 'quantidade')::numeric, nullif(i ->> 'unidade', ''), (i ->> 'preco_unit')::numeric, nullif(i ->> 'custo_unit', '')::numeric);
  end loop;
  if v_anterior.id is not null then
    update public.comercial_orcamentos set estado = 'substituido', atualizado_em = now() where id = v_anterior.id;
    insert into public.comercial_orcamentos_historico (orcamento_id, acao, detalhe, usuario) values (v_anterior.id, 'substituido', jsonb_build_object('por', v_id), (p ->> 'usuario')::uuid);
  end if;
  insert into public.comercial_orcamentos_historico (orcamento_id, acao, detalhe, usuario)
  values (v_id, case when v_anterior.id is null then 'criado' else 'nova_versao' end,
          jsonb_strip_nulls(jsonb_build_object('versao', v_versao, 'total', p ->> 'valor_total', 'alcada', p -> 'resumo' ->> 'alcada')), (p ->> 'usuario')::uuid);
  return jsonb_build_object('id', v_id, 'numero', (select numero from public.comercial_orcamentos where id = v_id), 'versao', v_versao, 'repetido', false);
end $$;
revoke execute on function public.orcamento_veos_criar(jsonb) from public, anon, authenticated;

-- Aprovacao da direcao (alcada): grava quem e quando, uma vez por versao, com historico. So membro ativo de papel direcao.
create or replace function public.orcamento_veos_aprovar(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare o public.comercial_orcamentos; v_usuario uuid := (p ->> 'usuario')::uuid;
begin
  if not exists (select 1 from public.membros where user_id = v_usuario and papel = 'direcao' and ativo) then
    raise exception 'só a direção aprova a alçada do orçamento';
  end if;
  select * into o from public.comercial_orcamentos where id = (p ->> 'id')::uuid for update;
  if o.id is null then raise exception 'orçamento inexistente'; end if;
  if o.aprovado_em is not null then return jsonb_build_object('id', o.id, 'aprovado_em', o.aprovado_em, 'repetido', true); end if;
  if o.estado not in ('rascunho', 'enviado', 'expirado') then raise exception 'orçamento % não precisa mais de aprovação', o.estado; end if;
  update public.comercial_orcamentos set aprovado_por = v_usuario, aprovado_em = now(), atualizado_em = now() where id = o.id;
  insert into public.comercial_orcamentos_historico (orcamento_id, acao, detalhe, usuario)
  values (o.id, 'aprovado_direcao', jsonb_strip_nulls(jsonb_build_object('alcada', o.resumo ->> 'alcada', 'motivo', nullif(p ->> 'observacao', ''))), v_usuario);
  return jsonb_build_object('id', o.id, 'aprovado_em', now(), 'repetido', false);
end $$;
revoke execute on function public.orcamento_veos_aprovar(jsonb) from public, anon, authenticated;
