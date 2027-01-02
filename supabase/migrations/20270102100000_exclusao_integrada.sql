-- EXCLUSAO INTEGRADA (pedido do dono em 02/01/2027): VEOS e CRM VEOS/Books sao um sistema so.
-- Excluir no CRM tira do VEOS; cancelar ou inativar no VEOS manda para a lixeira do CRM; restaurar desfaz os dois.
-- Vale para orcamento, cliente e fornecedor (o que existe dos dois lados). Nada e apagado e o Zoho nao e tocado.
-- Nunca derruba a gravacao original: qualquer erro vira linha em public.crm_ponte.erro.

-- 1) Exclusoes antigas gravadas direto no banco (ex.: limpeza de 01/01) nao chegaram a tela do CRM: publicar.
do $$
declare mud jsonb; rev bigint; res bigint; tent int := 0;
begin
  perform pg_advisory_xact_lock(7770001);
  select jsonb_agg(jsonb_build_object('t','lixeira','op','s','r',jsonb_build_object('registro_id',l.registro_id,'removido',l.removido)))
    into mud from veos_crm.lixeira l
    where not exists (select 1 from veos_crm_web.alteracoes a, jsonb_array_elements(a.dados) m
      where m->>'t'='lixeira' and m->>'op'='s' and (m->'r'->>'registro_id')::bigint = l.registro_id);
  if mud is null then return; end if;
  loop
    select revisao into rev from veos_crm_web.estado where unico;
    res := veos_crm_web.aplicar(rev, gen_random_uuid(), mud);
    exit when res <> -1;
    tent := tent + 1;
    if tent > 8 then raise exception 'CRM ocupado: tente de novo'; end if;
    perform pg_sleep(0.2);
  end loop;
end $$;

create or replace function public.integrado_erro(p_tipo text, p_id text, p_erro text) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  insert into public.crm_ponte(veos_tipo, veos_id, erro) values (p_tipo, p_id, left(p_erro, 500))
  on conflict (veos_tipo, veos_id) do update set erro = left(p_erro, 500), atualizado_em = now();
exception when others then null;
end $$;

-- 2) CRM -> VEOS
create or replace function public.crm_lixeira_para_veos(p_registro bigint, p_excluido boolean) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare r record; dono uuid; v_serie text; v_orc uuid; o record; cli uuid; v_estado text;
begin
  select * into r from veos_crm.registros where id = p_registro;
  if not found then return; end if;
  select user_id into dono from public.membros where papel = 'direcao' order by 1 limit 1;
  if dono is null then return; end if;

  -- orcamento (o mesmo documento aparece no Books, no CRM e no funil)
  if r.chave ~ '^(veos:orc:|books:veos:orc:|veos:neg:)' then
    v_serie := regexp_replace(r.chave, '^.*:', '');
  else
    select s.serie::text into v_serie from public.crm_ponte p join public.comercial_orcamentos s on s.id::text = p.crm_ids->>'orcamento_id'
      where p.veos_tipo = 'orcamento_crm' and p.veos_id = p_registro::text;
  end if;
  if v_serie is not null then
    select id, estado, motivo_recusa into o from public.comercial_orcamentos
      where serie::text = v_serie and estado <> 'substituido' order by versao desc limit 1;
    if not found then return; end if;
    if p_excluido and o.estado <> 'cancelado' then
      perform public.orcamento_veos_situacao(jsonb_build_object('id', o.id, 'estado', 'cancelado', 'motivo', 'excluído no CRM VEOS', 'usuario', dono));
    elsif not p_excluido and o.estado = 'cancelado' then
      perform public.orcamento_veos_situacao(jsonb_build_object('id', o.id, 'estado', 'rascunho', 'usuario', dono));
    end if;
    return;
  end if;

  v_estado := case when p_excluido then 'inativo' else 'ativo' end;

  -- cliente: Conta do CRM ou Cliente do Books
  if (r.origem = 'books' and r.modulo = 'Clientes') or (r.origem = 'crm' and r.modulo = 'Contas') then
    if r.chave ~ '^veos:(cli|conta):' then
      select id into cli from public.clientes where id::text = regexp_replace(r.chave, '^.*:', '');
    else
      select (crm_ids->>'cliente_id')::uuid into cli from public.crm_ponte where veos_tipo = 'cliente_crm' and veos_id = p_registro::text;
      if cli is null and r.origem = 'books' then select id into cli from public.clientes where zoho_contact_id = r.chave limit 1; end if;
      if cli is null and r.origem = 'crm' then
        select c.id into cli from veos_crm.vinculos v
          join veos_crm.registros b on b.id = case when v.registro_a = r.id then v.registro_b else v.registro_a end and b.origem = 'books' and b.modulo = 'Clientes'
          join public.clientes c on c.zoho_contact_id = b.chave
          where v.registro_a = r.id or v.registro_b = r.id limit 1;
      end if;
    end if;
    if cli is not null then
      update public.clientes set estado = v_estado, atualizado_em = now() where id = cli and estado <> v_estado;
    end if;
    return;
  end if;

  if r.origem = 'books' and r.modulo = 'Fornecedores' then
    update public.fornecedores set estado = v_estado, atualizado_em = now() where zoho_vendor_id = r.chave and estado <> v_estado;
  end if;
end $$;
revoke all on function public.crm_lixeira_para_veos(bigint, boolean) from public, anon, authenticated;

create or replace function veos_crm_web.lixeira_para_veos() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare rid bigint := case when tg_op = 'DELETE' then old.registro_id else new.registro_id end;
begin
  begin
    perform public.crm_lixeira_para_veos(rid, tg_op <> 'DELETE');
  exception when others then
    perform public.integrado_erro('lixeira_para_veos', rid::text, sqlerrm);
  end;
  return null;
end $$;
revoke all on function veos_crm_web.lixeira_para_veos() from public, anon, authenticated;

drop trigger if exists lixeira_para_veos on veos_crm.lixeira;
create constraint trigger lixeira_para_veos after insert or delete on veos_crm.lixeira
  deferrable initially deferred for each row execute function veos_crm_web.lixeira_para_veos();

-- 3) VEOS -> CRM (roda depois da ponte que espelha: os gatilhos adiados seguem a ordem do nome)
create or replace function public.veos_para_lixeira_crm() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare tipo text := tg_argv[0]; ids bigint[]; sair boolean; voltar boolean; chave_id text := new.id::text;
begin
  begin
    if tipo = 'orcamento' then
      sair := new.estado = 'cancelado'; voltar := old.estado = 'cancelado' and new.estado not in ('cancelado', 'substituido');
    else
      sair := new.estado = 'inativo'; voltar := old.estado = 'inativo' and new.estado = 'ativo';
    end if;
    if not (sair or voltar) then return null; end if;

    if tipo = 'orcamento' then
      select array_agg(g.id) into ids from veos_crm.registros g where
        (g.origem = 'books' and g.modulo = 'Orçamentos' and g.chave = 'veos:orc:' || new.serie)
        or (g.origem = 'crm' and g.modulo = 'Orçamentos' and g.chave = 'books:veos:orc:' || new.serie)
        or (g.origem = 'crm' and g.modulo = 'Negócios' and g.chave = 'veos:neg:' || new.serie)
        or g.id::text in (select p.veos_id from public.crm_ponte p join public.comercial_orcamentos s on s.id::text = p.crm_ids->>'orcamento_id'
             where p.veos_tipo = 'orcamento_crm' and s.serie = new.serie);
    elsif tipo = 'cliente' then
      select array_agg(g.id) into ids from veos_crm.registros g where
        (g.origem = 'books' and g.modulo = 'Clientes' and (g.chave = 'veos:cli:' || new.id or g.chave = to_jsonb(new)->>'zoho_contact_id'))
        or (g.origem = 'crm' and g.modulo = 'Contas' and g.chave = 'veos:conta:' || new.id)
        or (g.origem = 'crm' and g.modulo = 'Contatos' and g.chave = 'veos:contato:' || new.id)
        or g.id::text in (select p.veos_id from public.crm_ponte p where p.veos_tipo = 'cliente_crm' and p.crm_ids->>'cliente_id' = new.id::text);
    else
      select array_agg(g.id) into ids from veos_crm.registros g
        where g.origem = 'books' and g.modulo = 'Fornecedores' and g.chave = to_jsonb(new)->>'zoho_vendor_id';
    end if;
    if ids is not null then perform public.crm_lixeira_mudar(ids, voltar); end if;
  exception when others then
    perform public.integrado_erro('veos_para_lixeira_' || tipo, chave_id, sqlerrm);
  end;
  return null;
end $$;
revoke all on function public.veos_para_lixeira_crm() from public, anon, authenticated;

drop trigger if exists zz_lixeira_crm_orcamento on public.comercial_orcamentos;
create constraint trigger zz_lixeira_crm_orcamento after update on public.comercial_orcamentos
  deferrable initially deferred for each row execute function public.veos_para_lixeira_crm('orcamento');
drop trigger if exists zz_lixeira_crm_cliente on public.clientes;
create constraint trigger zz_lixeira_crm_cliente after update on public.clientes
  deferrable initially deferred for each row execute function public.veos_para_lixeira_crm('cliente');
drop trigger if exists zz_lixeira_crm_fornecedor on public.fornecedores;
create constraint trigger zz_lixeira_crm_fornecedor after update on public.fornecedores
  deferrable initially deferred for each row execute function public.veos_para_lixeira_crm('fornecedor');
