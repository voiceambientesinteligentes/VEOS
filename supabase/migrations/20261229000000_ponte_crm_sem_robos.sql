-- Ponte CRM: o que os robos dos testes online criam (usuarios @veos-teste.invalid) nao e copiado para o CRM.
create or replace function public.crm_ponte_gatilho() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare tipo text := tg_argv[0]; chave text;
begin
  begin
    if new.criado_por in (select public.usuarios_teste()) then return null; end if;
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
