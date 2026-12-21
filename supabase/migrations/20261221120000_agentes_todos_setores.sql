-- Mais acontecimentos que acordam os diretores-agentes (todos os setores): compra, cliente novo, contrato de
-- suporte e e-mail com problema. Robos de teste (usuario .invalid) nao acordam ninguem.
create function public.evento_compra() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_usuario_teste(new.criado_por) then
    perform public.evento_negocio_registrar('compra.criada', 'compras', new.id,
      jsonb_build_object('numero', new.numero, 'valor', new.valor_total));
  end if;
  return new;
end $$;
create trigger compras_evento after insert on public.compras
  for each row execute function public.evento_compra();

create function public.evento_cliente() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_usuario_teste(new.criado_por) then
    perform public.evento_negocio_registrar('cliente.criado', 'clientes', new.id,
      jsonb_build_object('codigo', new.codigo));
  end if;
  return new;
end $$;
create trigger clientes_evento after insert on public.clientes
  for each row execute function public.evento_cliente();

create function public.evento_contrato_suporte() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_usuario_teste(new.criado_por) then
    perform public.evento_negocio_registrar('contrato_suporte.criado', 'contratos_suporte', new.id,
      jsonb_build_object('codigo', new.codigo, 'valor_mensal', new.valor_mensal));
  end if;
  return new;
end $$;
create trigger contratos_suporte_evento after insert on public.contratos_suporte
  for each row execute function public.evento_contrato_suporte();

create function public.evento_email_problema() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.evento in ('voltou', 'bloqueado', 'spam', 'descadastro') and new.mensagem_id is not null then
    perform public.evento_negocio_registrar('email.problema', 'mensagens_saida', new.mensagem_id,
      jsonb_build_object('tipo', new.evento));
  end if;
  return new;
end $$;
create trigger email_eventos_agentes after insert on public.email_eventos
  for each row execute function public.evento_email_problema();
