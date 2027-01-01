-- CRM pelo VEOS (DEM-00083 e pedido do dono em 01/01/2027): as IAs leem, gravam e excluem no CRM VEOS,
-- e quem esta no VEOS abre o CRM sem digitar outra senha. Toda gravacao passa por veos_crm_web.aplicar
-- (a mesma porta do navegador). Excluir = lixeira, sempre reversivel. Copias de seguranca ficam fora.

create or replace function public.crm_consultar(p_modulo text default null, p_busca text default null, p_id bigint default null,
  p_excluidos boolean default false, p_limite int default 30) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare r jsonb; n bigint; lim int := least(greatest(coalesce(p_limite,30),1),200);
begin
  if p_id is not null then
    select jsonb_build_object('id',g.id,'origem',g.origem,'modulo',g.modulo,'excluido',l.registro_id is not null,'atualizado',g.atualizado,'campos',g.dados::jsonb)
      into r from veos_crm.registros g left join veos_crm.lixeira l on l.registro_id=g.id where g.id=p_id and g.origem not like '%backup%';
    return coalesce(r, jsonb_build_object('erro','registro nao encontrado no CRM'));
  end if;
  if p_modulo is null then
    select jsonb_agg(x order by x->>'modulo', x->>'origem') into r from (
      select jsonb_build_object('modulo',g.modulo,'origem',g.origem,'ativos',count(*) filter (where l.registro_id is null),'excluidos',count(l.registro_id)) x
      from veos_crm.registros g left join veos_crm.lixeira l on l.registro_id=g.id where g.origem not like '%backup%' group by g.modulo,g.origem) q;
    return jsonb_build_object('modulos',coalesce(r,'[]'::jsonb));
  end if;
  with achados as (
    select g.id,g.origem,g.dados from veos_crm.registros g left join veos_crm.lixeira l on l.registro_id=g.id
    where g.modulo=p_modulo and g.origem not like '%backup%' and (l.registro_id is not null) = coalesce(p_excluidos,false)
      and (p_busca is null or strpos(lower(g.dados), lower(p_busca)) > 0))
  select (select count(*) from achados),
         (select jsonb_agg(jsonb_build_object('id',id,'origem',origem,'resumo',left(dados,400)) order by id desc) from (select * from achados order by id desc limit lim) a)
    into n, r;
  return jsonb_build_object('modulo',p_modulo,'total',n,'registros',coalesce(r,'[]'::jsonb));
end $$;

-- cria (sem id) ou altera (com id) um registro; na alteracao so os campos enviados mudam
create or replace function public.crm_gravar(p_modulo text, p_campos jsonb, p_id bigint default null, p_autor text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare o text := 'crm'; m text := p_modulo; ch text; ids jsonb;
begin
  if jsonb_typeof(p_campos) is distinct from 'object' or p_campos = '{}'::jsonb then raise exception 'informe os campos'; end if;
  if p_id is not null then
    select origem, modulo, chave into o, m, ch from veos_crm.registros where id=p_id and origem not like '%backup%';
    if not found then raise exception 'registro nao encontrado no CRM'; end if;
  else
    if not exists (select 1 from veos_crm.registros where origem='crm' and modulo=m) then raise exception 'modulo desconhecido no CRM: %', m; end if;
    ch := 'veos:ia:' || gen_random_uuid();
  end if;
  ids := public.crm_espelhar(jsonb_build_array(jsonb_build_object('origem',o,'modulo',m,'chave',ch,'dados',p_campos,
    'fonte','Criado pelo VEOS' || coalesce(' ('||p_autor||')',''))), '[]'::jsonb);
  return jsonb_build_object('id',(ids->>(o||'/'||m||'/'||ch))::bigint,'modulo',m,'gravado',true);
end $$;

-- manda para a lixeira (ou traz de volta) os ids; no maximo 2000 por vez
create or replace function public.crm_lixeira_mudar(p_ids bigint[], p_restaurar boolean default false) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare mud jsonb; rev bigint; res bigint; tent int := 0; agora text;
begin
  if coalesce(array_length(p_ids,1),0) = 0 or array_length(p_ids,1) > 2000 then raise exception 'informe de 1 a 2000 ids'; end if;
  perform pg_advisory_xact_lock(7770001);
  agora := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI:SS');
  select jsonb_agg(jsonb_build_object('t','lixeira','op', case when p_restaurar then 'd' else 's' end,
           'r', jsonb_build_object('registro_id',g.id,'removido',coalesce(l.removido::text,agora))))
    into mud from veos_crm.registros g left join veos_crm.lixeira l on l.registro_id=g.id
    where g.id = any(p_ids) and g.origem not like '%backup%' and (l.registro_id is not null) = p_restaurar;
  if mud is null then return jsonb_build_object('mudados',0); end if;
  loop
    select revisao into rev from veos_crm_web.estado where unico;
    res := veos_crm_web.aplicar(rev, gen_random_uuid(), mud);
    exit when res <> -1;
    tent := tent + 1;
    if tent > 8 then raise exception 'CRM ocupado: tente de novo'; end if;
    perform pg_sleep(0.2);
  end loop;
  return jsonb_build_object('mudados',jsonb_array_length(mud));
end $$;

-- sessao do CRM para quem ja entrou no VEOS (a API confere o papel antes de chamar)
create or replace function public.crm_abrir_sessao(p_token text) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if p_token !~ '^[a-f0-9-]{72}$' then raise exception 'sessao invalida'; end if;
  delete from veos_crm_web.sessoes where expira <= now();
  insert into veos_crm_web.sessoes values (sha256(convert_to(p_token,'UTF8')), now() + interval '8 hours');
end $$;

revoke all on function public.crm_consultar(text,text,bigint,boolean,int) from public, anon, authenticated;
revoke all on function public.crm_gravar(text,jsonb,bigint,text) from public, anon, authenticated;
revoke all on function public.crm_lixeira_mudar(bigint[],boolean) from public, anon, authenticated;
revoke all on function public.crm_abrir_sessao(text) from public, anon, authenticated;
grant execute on function public.crm_consultar(text,text,bigint,boolean,int) to service_role;
grant execute on function public.crm_gravar(text,jsonb,bigint,text) to service_role;
grant execute on function public.crm_lixeira_mudar(bigint[],boolean) to service_role;
grant execute on function public.crm_abrir_sessao(text) to service_role;
