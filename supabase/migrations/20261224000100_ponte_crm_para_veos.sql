-- PONTE CRM VEOS -> VEOS (fase 2). Cliente e orcamento criados na tela do CRM aparecem sozinhos no VEOS.
-- Marca de origem: clientes.origem='crm_veos' e orcamento resumo.origem='crm_veos' (a ponte da fase 1 nao espelha de volta: sem laco).
-- Nunca derruba o CRM: qualquer erro vira linha em public.crm_ponte.erro.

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
      'resumo', jsonb_build_object('origem','crm_veos','alerta','criado no CRM: conferir a alçada'), 'observacao', 'Criado no CRM VEOS', 'itens', itens));
    insert into public.crm_ponte(veos_tipo, veos_id, crm_ids, assinatura) values ('orcamento_crm', p_registro::text, jsonb_build_object('orcamento_id', res->>'id', 'numero', res->>'numero'), 'crm')
      on conflict do nothing;
  end if;
end $$;
revoke all on function public.crm_trazer_para_veos(bigint) from public, anon, authenticated;
grant execute on function public.crm_trazer_para_veos(bigint) to service_role;

create or replace function veos_crm_web.trazer_para_veos() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  begin
    perform public.crm_trazer_para_veos(new.id);
  exception when others then
    begin
      insert into public.crm_ponte(veos_tipo, veos_id, erro) values ('crm_para_veos', new.id::text, left(sqlerrm, 500))
      on conflict (veos_tipo, veos_id) do update set erro = left(sqlerrm, 500), atualizado_em = now();
    exception when others then null; end;
  end;
  return null;
end $$;
revoke all on function veos_crm_web.trazer_para_veos() from public, anon, authenticated;

drop trigger if exists trazer_para_veos on veos_crm.registros;
create constraint trigger trazer_para_veos after insert on veos_crm.registros
  deferrable initially deferred for each row execute function veos_crm_web.trazer_para_veos();

-- a ponte da fase 1 nao espelha de volta o que veio do CRM
create or replace function public.crm_espelhar_orcamento_guarda(p_id uuid) returns boolean
language sql stable set search_path = pg_catalog, public as $$
  select exists (select 1 from public.comercial_orcamentos where id = p_id and resumo->>'origem' = 'crm_veos');
$$;
