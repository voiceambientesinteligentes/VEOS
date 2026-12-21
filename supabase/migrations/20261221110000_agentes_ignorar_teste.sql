-- Os robos de teste (series ORV-T / PED-T) nao acordam os diretores: evita gastar tokens e poluir o Radar.
create or replace function public.evento_orcamento_comercial() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'rascunho' and new.numero not like 'ORV-T%' then
    perform public.evento_negocio_registrar('orcamento.criado', 'comercial_orcamentos', new.id,
      jsonb_build_object('numero', new.numero, 'versao', new.versao, 'valor_total', new.valor_total));
  end if;
  return new;
end $$;

create or replace function public.evento_pedido() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.numero not like 'PED-T%' then
    perform public.evento_negocio_registrar('pedido.criado', 'pedidos', new.id,
      jsonb_build_object('numero', new.numero, 'valor_total', new.valor_total));
  end if;
  return new;
end $$;
