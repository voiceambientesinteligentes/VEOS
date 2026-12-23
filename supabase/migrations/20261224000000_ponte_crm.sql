-- PONTE VEOS -> CRM VEOS (fase 1). Cliente e orcamento criados/alterados no VEOS aparecem sozinhos no CRM VEOS
-- (Conta + Contato + Cliente do Books; Orcamento do Books + Negocio no funil). O VEOS e o CRM dividem o mesmo banco:
-- a gravacao no CRM passa por veos_crm_web.aplicar (mesma porta do navegador), entao as telas do CRM recebem a mudanca.
-- Regra de ouro: espelhar NUNCA derruba o VEOS (qualquer erro vira linha em crm_ponte.erro).

create table if not exists public.crm_ponte (
  veos_tipo text not null,
  veos_id text not null,
  crm_ids jsonb not null default '{}'::jsonb,
  assinatura text,
  erro text,
  atualizado_em timestamptz not null default now(),
  primary key (veos_tipo, veos_id)
);
alter table public.crm_ponte enable row level security;
revoke all on public.crm_ponte from anon, authenticated;

-- grava no CRM: itens = [{origem,modulo,chave,dados,fonte}], ligacoes = [["origem/modulo/chave","origem/modulo/chave","tipo"]]
-- devolve {"origem/modulo/chave": id}. Mescla com o que ja existe (campos editados so no CRM sobrevivem).
create or replace function public.crm_espelhar(p_itens jsonb, p_ligacoes jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  it jsonb; lg jsonb; ch text; rid bigint; ex record; novo jsonb; merged jsonb;
  mud jsonb := '[]'::jsonb; ids jsonb := '{}'::jsonb;
  prox_r bigint; prox_h bigint; prox_v bigint; agora text; rev bigint; res bigint; tent int := 0;
  a bigint; b bigint; v_tipo text; existe boolean;
begin
  perform pg_advisory_xact_lock(7770001);
  agora := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS');
  select coalesce(max(id),0) into prox_r from veos_crm.registros;
  select coalesce(max(id),0) into prox_h from veos_crm.historico;
  select coalesce(max(id),0) into prox_v from veos_crm.vinculos;
  for it in select value from jsonb_array_elements(p_itens) loop
    ch := (it->>'origem') || '/' || (it->>'modulo') || '/' || (it->>'chave');
    novo := it->'dados';
    select id, dados into ex from veos_crm.registros where origem = it->>'origem' and modulo = it->>'modulo' and chave = it->>'chave';
    if found then
      rid := ex.id;
      merged := coalesce(ex.dados::jsonb, '{}'::jsonb) || novo;
      if merged is distinct from ex.dados::jsonb then
        prox_h := prox_h + 1;
        mud := mud || jsonb_build_array(
          jsonb_build_object('t','registros','op','s','r', jsonb_build_object('id',rid,'origem',it->>'origem','modulo',it->>'modulo','chave',it->>'chave','dados',merged::text,'atualizado',agora)),
          jsonb_build_object('t','historico','op','s','r', jsonb_build_object('id',prox_h,'registro_id',rid,'acao','alterado','dados_antes',ex.dados,'dados_depois',merged::text,'ocorrido',agora)));
      end if;
    else
      prox_r := prox_r + 1; rid := prox_r; prox_h := prox_h + 1;
      mud := mud || jsonb_build_array(
        jsonb_build_object('t','registros','op','s','r', jsonb_build_object('id',rid,'origem',it->>'origem','modulo',it->>'modulo','chave',it->>'chave','dados',novo::text,'atualizado',agora)),
        jsonb_build_object('t','fontes_registro','op','s','r', jsonb_build_object('registro_id',rid,'descricao',coalesce(it->>'fonte','Criado no VEOS'),'observado',agora)),
        jsonb_build_object('t','historico','op','s','r', jsonb_build_object('id',prox_h,'registro_id',rid,'acao','criado','dados_antes',null,'dados_depois',novo::text,'ocorrido',agora)));
    end if;
    ids := ids || jsonb_build_object(ch, rid);
  end loop;
  for lg in select value from jsonb_array_elements(p_ligacoes) loop
    a := (ids->>(lg->>0))::bigint; b := (ids->>(lg->>1))::bigint; v_tipo := lg->>2;
    if a is null then
      select id into a from veos_crm.registros where origem = split_part(lg->>0,'/',1) and modulo = split_part(lg->>0,'/',2) and chave = substr(lg->>0, length(split_part(lg->>0,'/',1)||'/'||split_part(lg->>0,'/',2))+2);
    end if;
    if b is null then
      select id into b from veos_crm.registros where origem = split_part(lg->>1,'/',1) and modulo = split_part(lg->>1,'/',2) and chave = substr(lg->>1, length(split_part(lg->>1,'/',1)||'/'||split_part(lg->>1,'/',2))+2);
    end if;
    if a is null or b is null or a = b then continue; end if;
    if a > b then rid := a; a := b; b := rid; end if;
    select exists(select 1 from veos_crm.vinculos where registro_a = a and registro_b = b and vinculos.tipo = v_tipo) into existe;
    if not existe and not exists (select 1 from jsonb_array_elements(mud) m where m->>'t' = 'vinculos' and (m->'r'->>'registro_a')::bigint = a and (m->'r'->>'registro_b')::bigint = b and m->'r'->>'tipo' = v_tipo) then
      prox_v := prox_v + 1;
      mud := mud || jsonb_build_array(jsonb_build_object('t','vinculos','op','s','r', jsonb_build_object('id',prox_v,'registro_a',a,'registro_b',b,'tipo',v_tipo,'criado',agora)));
    end if;
  end loop;
  if jsonb_array_length(mud) > 0 then
    loop
      select revisao into rev from veos_crm_web.estado where unico;
      res := veos_crm_web.aplicar(rev, gen_random_uuid(), mud);
      exit when res <> -1;
      tent := tent + 1;
      if tent > 8 then raise exception 'CRM ocupado: tente de novo'; end if;
      perform pg_sleep(0.2);
    end loop;
  end if;
  return ids;
end $$;
revoke all on function public.crm_espelhar(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crm_espelhar(jsonb, jsonb) to service_role;

-- cliente do VEOS -> Conta + Contato (CRM) + Cliente (Books)
create or replace function public.crm_espelhar_cliente(p_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare c record; nome_contato text; ids jsonb; k_conta text; k_cont text; k_cli text; assin text;
begin
  select * into c from public.clientes where id = p_id;
  if not found or coalesce(c.origem,'') = 'crm_veos' then return; end if;
  -- cliente que veio do Zoho ja existe no CRM (migrado): nao duplicar
  if c.zoho_contact_id is not null and exists (select 1 from veos_crm.registros where origem='books' and modulo='Clientes' and chave=c.zoho_contact_id) then return; end if;
  nome_contato := coalesce(nullif(trim(c.contato_nome),''), c.nome);
  assin := md5(concat_ws('|', c.nome, c.telefone, c.email, c.contato_nome, c.documento, c.estado));
  if exists (select 1 from public.crm_ponte where veos_tipo='cliente' and veos_id=p_id::text and assinatura = assin and erro is null) then return; end if;
  k_conta := 'crm/Contas/veos:conta:' || p_id; k_cont := 'crm/Contatos/veos:contato:' || p_id; k_cli := 'books/Clientes/veos:cli:' || p_id;
  ids := public.crm_espelhar(jsonb_build_array(
    jsonb_build_object('origem','crm','modulo','Contas','chave','veos:conta:'||p_id,'dados',jsonb_strip_nulls(jsonb_build_object('Account_Name',c.nome,'Phone',c.telefone,'Billing_City',c.cidade,'Billing_State',c.uf,'_veos_id',p_id,'_veos_codigo',c.codigo))),
    jsonb_build_object('origem','crm','modulo','Contatos','chave','veos:contato:'||p_id,'dados',jsonb_strip_nulls(jsonb_build_object('First_Name',split_part(nome_contato,' ',1),'Last_Name',coalesce(nullif(trim(substr(nome_contato,length(split_part(nome_contato,' ',1))+1)),''),split_part(nome_contato,' ',1)),'Email',c.email,'Phone',c.telefone,'_veos_id',p_id))),
    jsonb_build_object('origem','books','modulo','Clientes','chave','veos:cli:'||p_id,'dados',jsonb_strip_nulls(jsonb_build_object('contact_name',c.nome,'email',c.email,'phone',c.telefone,'status','active','_veos_id',p_id,'_veos_codigo',c.codigo,'cf_documento',c.documento)))),
    jsonb_build_array(jsonb_build_array(k_cont,k_conta,'conta do contato'), jsonb_build_array(k_cli,k_conta,'referência CRM no Books / zcrm_account_id')));
  insert into public.crm_ponte(veos_tipo,veos_id,crm_ids,assinatura,erro,atualizado_em) values ('cliente',p_id::text,ids,assin,null,now())
  on conflict (veos_tipo,veos_id) do update set crm_ids=excluded.crm_ids, assinatura=excluded.assinatura, erro=null, atualizado_em=now();
end $$;
revoke all on function public.crm_espelhar_cliente(uuid) from public, anon, authenticated;
grant execute on function public.crm_espelhar_cliente(uuid) to service_role;

-- orcamento do VEOS -> Orcamento (Books) + Negocio (CRM), ligados ao cliente. Uma ficha por serie (a versao vigente).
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
  select coalesce(jsonb_agg(jsonb_build_object('name',nome,'quantity',quantidade,'rate',preco_unit,'desconto_item',0,'imposto_item',0,'item_total',round(quantidade*preco_unit,2)) order by ordem),'[]'::jsonb),
         coalesce(sum(quantidade*preco_unit),0) into itens, sub from public.comercial_orcamento_itens where orcamento_id = p_id;
  st := case o.estado when 'rascunho' then 'rascunho' when 'enviado' then 'em revisão' when 'aceito' then 'aprovado' else 'recusado' end;
  estagio := case o.estado when 'aceito' then 'Ganho' when 'recusado' then 'Closed Lost' when 'expirado' then 'Closed Lost' else 'Orçamento' end;
  prob := case o.estado when 'aceito' then 100 when 'recusado' then 0 when 'expirado' then 0 else 60 end;
  assin := md5(concat_ws('|', o.numero, o.versao, o.estado, o.valor_total, o.desconto, o.cliente_nome, o.cliente_id, itens::text));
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
      'discount_amount',coalesce(o.desconto,0),'tax_amount',0,'shipping_charge',0,'reference_number',o.numero,'estimate_number',o.numero,'sub_total',round(sub,2),'total',o.valor_total,'status',st,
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

-- gatilhos adiados (rodam no COMMIT, quando os itens do orcamento ja estao gravados); erro nunca sobe
create or replace function public.crm_ponte_gatilho() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare tipo text := tg_argv[0]; chave text;
begin
  begin
    if tipo = 'cliente' then perform public.crm_espelhar_cliente(new.id); chave := new.id::text;
    else perform public.crm_espelhar_orcamento(new.id); chave := new.serie::text; end if;
  exception when others then
    begin
      insert into public.crm_ponte(veos_tipo,veos_id,erro,atualizado_em) values (tipo, coalesce(chave,new.id::text), left(sqlerrm,500), now())
      on conflict (veos_tipo,veos_id) do update set erro = left(sqlerrm,500), atualizado_em = now();
    exception when others then null; end;
  end;
  return null;
end $$;
revoke all on function public.crm_ponte_gatilho() from public, anon, authenticated;

drop trigger if exists crm_ponte_cliente on public.clientes;
create constraint trigger crm_ponte_cliente after insert or update on public.clientes
  deferrable initially deferred for each row execute function public.crm_ponte_gatilho('cliente');
drop trigger if exists crm_ponte_orcamento on public.comercial_orcamentos;
create constraint trigger crm_ponte_orcamento after insert or update on public.comercial_orcamentos
  deferrable initially deferred for each row execute function public.crm_ponte_gatilho('orcamento');
