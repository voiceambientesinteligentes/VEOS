-- Ponte CRM: o orcamento espelhado tambem aparece em CRM > Orcamentos (antes so em VEOS Books e no funil).
create or replace function public.crm_orcamento_no_modulo() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare d jsonb; conta record; k text := 'veos:orc:' || new.veos_id;
begin
  begin
    select r.dados::jsonb into d from veos_crm.registros r where r.origem='books' and r.modulo='Orçamentos' and r.chave = k
      and not exists(select 1 from veos_crm.lixeira l where l.registro_id=r.id);
    if d is null then return null; end if;
    select a.chave, a.dados::jsonb->>'Account_Name' as nome into conta
      from veos_crm.registros o join veos_crm.vinculos v on (v.registro_a=o.id or v.registro_b=o.id)
      join veos_crm.registros n on n.id = case when v.registro_a=o.id then v.registro_b else v.registro_a end and n.origem='crm' and n.modulo='Negócios'
      join veos_crm.vinculos w on (w.registro_a=n.id or w.registro_b=n.id) and w.tipo='conta do negócio'
      join veos_crm.registros a on a.id = case when w.registro_a=n.id then w.registro_b else w.registro_a end and a.origem='crm' and a.modulo='Contas'
      where o.origem='books' and o.modulo='Orçamentos' and o.chave=k limit 1;
    perform public.crm_espelhar(
      jsonb_build_array(jsonb_build_object('origem','crm','modulo','Orçamentos','chave','books:'||k,'dados', d || jsonb_strip_nulls(jsonb_build_object(
        'Subject', concat_ws(' - ', d->>'estimate_number', d->>'customer_name'), 'Quote_Number', d->>'estimate_number',
        'Quote_Stage', case d->>'status' when 'rascunho' then 'Rascunho' when 'em revisão' then 'Enviado' when 'aprovado' then 'Aprovado' when 'recusado' then 'Recusado' else d->>'status' end,
        'Grand_Total', d->'total', 'Sub_Total', d->'sub_total', 'Valid_Till', nullif(d->>'expiry_date',''),
        'Account_Name', case when conta.chave is not null then jsonb_build_object('id', conta.chave, 'name', conta.nome) end)))),
      jsonb_build_array(jsonb_build_array('books/Orçamentos/'||k, 'crm/Orçamentos/books:'||k, 'mesmo documento no Books'))
        || case when conta.chave is not null then jsonb_build_array(jsonb_build_array('crm/Orçamentos/books:'||k, 'crm/Contas/'||conta.chave, 'conta do orçamento')) else '[]'::jsonb end);
  exception when others then
    raise warning 'crm_orcamento_no_modulo: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function public.crm_orcamento_no_modulo() from public, anon, authenticated;

drop trigger if exists crm_orcamento_no_modulo on public.crm_ponte;
create trigger crm_orcamento_no_modulo after insert or update on public.crm_ponte
  for each row when (new.veos_tipo = 'orcamento' and new.erro is null) execute function public.crm_orcamento_no_modulo();
