-- NAO APLICADO. Ponte CRM: orcamento sem cliente cadastrado falha ("record cli is not assigned yet") e nao aparece no CRM.
create or replace function public.crm_espelhar_orcamento(p_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare o record; itens jsonb; sub numeric; st text; estagio text; prob int; ids jsonb; k_orc text; k_neg text; k_cli text; k_conta text; k_cont text;
  assin text; liga jsonb := '[]'::jsonb; reg jsonb := '[]'::jsonb; dados_neg jsonb; cli record;
begin
  select null::uuid as id, null::text as nome, null::text as contato_nome, null::text as origem, null::text as zoho_contact_id into cli;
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
  if o.cliente_id is not null then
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

