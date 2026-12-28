-- ORCAMENTO IGUAL AO DO ZOHO, CENTAVO POR CENTAVO (28/12/2026, pedido do Fernando):
-- imposto destacado e ajuste entram no total; item listado com quantidade 0 e aceito; o CRM recebe tudo.
alter table public.comercial_orcamentos
  add column if not exists impostos numeric(14, 2) not null default 0,
  add column if not exists ajuste numeric(14, 2) not null default 0;
alter table public.comercial_orcamento_itens drop constraint comercial_orcamento_itens_quantidade_check;
alter table public.comercial_orcamento_itens add constraint comercial_orcamento_itens_quantidade_check check (quantidade >= 0);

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
  insert into public.comercial_orcamentos (serie, versao, chave, cliente_nome, cliente_zoho_id, cliente_id, referencia, condicao, valor_total, desconto, impostos, ajuste, resumo, observacao, validade, prazo_execucao, substitui, registro_id, criado_por)
  values (v_serie, v_versao, p ->> 'chave', p ->> 'cliente_nome', nullif(p ->> 'cliente_zoho_id', ''), nullif(p ->> 'cliente_id', '')::uuid, nullif(p ->> 'referencia', ''), nullif(p ->> 'condicao', ''),
          (p ->> 'valor_total')::numeric, nullif(p ->> 'desconto', '')::numeric, coalesce(nullif(p ->> 'impostos', '')::numeric, 0), coalesce(nullif(p ->> 'ajuste', '')::numeric, 0), coalesce(p -> 'resumo', '{}'::jsonb), nullif(p ->> 'observacao', ''),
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

create or replace function public.crm_espelhar_orcamento(p_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare o record; itens jsonb; sub numeric; st text; estagio text; prob int; ids jsonb; k_orc text; k_neg text; k_cli text; k_conta text; k_cont text;
  assin text; liga jsonb := '[]'::jsonb; reg jsonb := '[]'::jsonb; dados_neg jsonb; cli record;
begin
  select * into o from public.comercial_orcamentos where id = p_id;
  if not found or o.estado = 'substituido' or coalesce(o.resumo->>'origem','') = 'crm_veos' then return; end if;
  if o.cliente_id is not null then
    select * into cli from public.clientes where id = o.cliente_id;
    if found and coalesce(cli.origem,'') <> 'crm_veos' then perform public.crm_espelhar_cliente(o.cliente_id); end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name',nome,'description',coalesce(descricao,''),'unit',coalesce(unidade,''),'header_name',coalesce(nullif(secao,'Geral'),''),'item_id',item_id,'quantity',quantidade,'rate',preco_unit,'desconto_item',0,'imposto_item',0,'item_total',round(quantidade*preco_unit,2)) order by ordem),'[]'::jsonb),
         coalesce(sum(quantidade*preco_unit),0) into itens, sub from public.comercial_orcamento_itens where orcamento_id = p_id;
  st := case o.estado when 'rascunho' then 'rascunho' when 'enviado' then 'em revisão' when 'aceito' then 'aprovado' else 'recusado' end;
  estagio := case o.estado when 'aceito' then 'Ganho' when 'recusado' then 'Closed Lost' when 'expirado' then 'Closed Lost' else 'Orçamento' end;
  prob := case o.estado when 'aceito' then 100 when 'recusado' then 0 when 'expirado' then 0 else 60 end;
  assin := md5(concat_ws('|', o.numero, o.versao, o.estado, o.valor_total, o.desconto, o.cliente_nome, o.cliente_id, o.impostos, o.ajuste, o.observacao, o.validade, itens::text));
  if exists (select 1 from public.crm_ponte where veos_tipo='orcamento' and veos_id=o.serie::text and assinatura = assin and erro is null) then return; end if;
  k_orc := 'books/Orçamentos/veos:orc:' || o.serie; k_neg := 'crm/Negócios/veos:neg:' || o.serie;
  k_cli := 'books/Clientes/veos:cli:' || o.cliente_id;
  if o.cliente_id is not null then
    if cli.zoho_contact_id is not null and exists (select 1 from veos_crm.registros where origem='books' and modulo='Clientes' and chave=cli.zoho_contact_id) then k_cli := 'books/Clientes/' || cli.zoho_contact_id; end if;
  end if; k_conta := 'crm/Contas/veos:conta:' || o.cliente_id; k_cont := 'crm/Contatos/veos:contato:' || o.cliente_id;
  dados_neg := jsonb_strip_nulls(jsonb_build_object('Deal_Name', coalesce(o.cliente_nome,'Cliente') || ' - ' || o.numero, 'Stage', estagio, 'Probability', prob, 'Amount', o.valor_total::text,
    'Closing_Date', coalesce(o.validade::text,''), '_vos_tipo','negocio','_veos_orcamento',o.numero));
  if o.cliente_id is not null and cli.id is not null then
    dados_neg := dados_neg || jsonb_build_object('Account_Name', jsonb_build_object('id','veos:conta:'||o.cliente_id,'name',cli.nome), 'Contact_Name', jsonb_build_object('id','veos:contato:'||o.cliente_id,'name',coalesce(nullif(trim(cli.contato_nome),''),cli.nome)));
  end if;
  ids := public.crm_espelhar(jsonb_build_array(
    jsonb_build_object('origem','books','modulo','Orçamentos','chave','veos:orc:'||o.serie,'dados',jsonb_strip_nulls(jsonb_build_object('_vos_tipo','orcamento','customer_name',o.cliente_nome,'line_items',itens,
      'discount_amount',coalesce(o.desconto,0),'discount_total',coalesce(o.desconto,0),'tax_amount',o.impostos,'tax_total',o.impostos,'adjustment',o.ajuste,'shipping_charge',0,'date',(o.criado_em at time zone 'America/Sao_Paulo')::date,'reference_number',o.numero,'estimate_number',o.numero,'sub_total',round(sub,2),'total',o.valor_total,'status',st,
      'expiry_date',o.validade,'_veos_versao',o.versao,'_veos_estado',o.estado,'notes',o.observacao))),
    jsonb_build_object('origem','crm','modulo','Negócios','chave','veos:neg:'||o.serie,'dados',dados_neg)),
    case when o.cliente_id is not null then jsonb_build_array(
      jsonb_build_array(k_cli,k_orc,'cadastro comercial selecionado'), jsonb_build_array(k_neg,k_cont,'contato do negócio'), jsonb_build_array(k_neg,k_conta,'conta do negócio'), jsonb_build_array(k_neg,k_orc,'orçamento do negócio'))
    else jsonb_build_array(jsonb_build_array(k_neg,k_orc,'orçamento do negócio')) end);
  insert into public.crm_ponte(veos_tipo,veos_id,crm_ids,assinatura,erro,atualizado_em) values ('orcamento',o.serie::text,ids,assin,null,now())
  on conflict (veos_tipo,veos_id) do update set crm_ids=excluded.crm_ids, assinatura=excluded.assinatura, erro=null, atualizado_em=now();
end $$;
revoke all on function public.crm_espelhar_orcamento(uuid) from public, anon, authenticated;
grant execute on function public.crm_espelhar_orcamento(uuid) to service_role;

create or replace function public.crm_trazer_para_veos(p_registro bigint) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare r record; d jsonb; dono uuid; cid uuid; res jsonb; it jsonb; itens jsonb; cli_reg bigint; cli_id uuid; nome text; serie uuid;
begin
  select * into r from veos_crm.registros where id = p_registro;
  if not found or r.chave !~ '^vos:' or r.chave ~ '^vos:negocio:' then return; end if;
  d := r.dados::jsonb;
  select user_id into dono from public.membros where papel = 'direcao' order by 1 limit 1;
  if dono is null then return; end if;
  if r.origem = 'books' and r.modulo = 'Clientes' and coalesce(d->>'contact_name','') <> '' then
    if exists (select 1 from public.crm_ponte where veos_tipo = 'cliente_crm' and veos_id = p_registro::text) then return; end if;
    res := public.cliente_salvar(jsonb_build_object('chave', 'crm:' || r.chave, 'usuario', dono, 'dados', jsonb_strip_nulls(jsonb_build_object(
      'nome', d->>'contact_name', 'email', nullif(d->>'email',''), 'telefone', nullif(d->>'phone',''), 'origem', 'crm_veos'))));
    insert into public.crm_ponte(veos_tipo, veos_id, crm_ids, assinatura) values ('cliente_crm', p_registro::text, jsonb_build_object('cliente_id', res->>'id'), 'crm')
      on conflict do nothing;
  elsif r.origem = 'books' and r.modulo = 'Orçamentos' and d->>'_vos_tipo' = 'orcamento' then
    if exists (select 1 from public.crm_ponte where veos_tipo = 'orcamento_crm' and veos_id = p_registro::text) then return; end if;
    cli_reg := nullif(d->>'party_local_id','')::bigint; cli_id := null;
    if cli_reg is not null then
      select (crm_ids->>'cliente_id')::uuid into cli_id from public.crm_ponte where veos_tipo = 'cliente_crm' and veos_id = cli_reg::text;
    end if;
    nome := coalesce(nullif(d->>'customer_name',''), 'Cliente do CRM');
    select coalesce(jsonb_agg(jsonb_build_object('tipo','servico','nome',coalesce(nullif(x->>'name',''),'Item'),'quantidade',coalesce(nullif(x->>'quantity','')::numeric,1)::text,'preco_unit',coalesce(nullif(x->>'rate','')::numeric,0)::text)),'[]'::jsonb)
      into itens from jsonb_array_elements(coalesce(d->'line_items','[]'::jsonb)) x;
    if jsonb_array_length(itens) = 0 or coalesce((d->>'total')::numeric,0) <= 0 then return; end if;
    res := public.orcamento_veos_criar(jsonb_build_object('chave', 'crm:' || r.chave, 'usuario', dono, 'cliente_id', cli_id, 'cliente_nome', nome,
      'valor_total', round((d->>'total')::numeric,2)::text, 'desconto', nullif(round(coalesce((d->>'discount_amount')::numeric,0),2),0)::text,
      'impostos', round(coalesce(nullif(d->>'tax_amount','')::numeric,0),2)::text, 'ajuste', round(coalesce(nullif(d->>'adjustment','')::numeric,0)+coalesce(nullif(d->>'shipping_charge','')::numeric,0),2)::text,
      'resumo', jsonb_build_object('origem','crm_veos','alerta','criado no CRM: conferir a alçada'), 'observacao', 'Criado no CRM VEOS', 'itens', itens));
    insert into public.crm_ponte(veos_tipo, veos_id, crm_ids, assinatura) values ('orcamento_crm', p_registro::text, jsonb_build_object('orcamento_id', res->>'id', 'numero', res->>'numero'), 'crm')
      on conflict do nothing;
  end if;
end $$;
revoke all on function public.crm_trazer_para_veos(bigint) from public, anon, authenticated;
grant execute on function public.crm_trazer_para_veos(bigint) to service_role;

