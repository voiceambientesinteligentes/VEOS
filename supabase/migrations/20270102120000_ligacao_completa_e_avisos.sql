-- LIGACAO COMPLETA VEOS <-> CRM VEOS E AVISOS (pedido do dono em 02/01/2027).
-- Pedidos, compras, notas fiscais (faturas) e projetos passam a existir dos dois lados; excluir/cancelar vale nos dois.
-- Tudo o que e feito sozinho (ponte, IA, pedido de funcao concluido) vira aviso na tela e no aparelho.
-- Regra de ouro: ponte e aviso NUNCA derrubam a gravacao original.

-- ───────── AVISOS ─────────
-- Um aviso e um alerta da direcao (sentinela AVISO_FEITO). Varios do mesmo grupo em poucos minutos viram um so.
create or replace function public.avisar_dono(p_grupo text, p_titulo text, p_linha text default null) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare a record;
begin
  update public.alertas set estado = 'resolvido', resolvido_em = now()
    where sentinela = 'AVISO_FEITO' and estado = 'ativo' and criado_em < now() - interval '48 hours';
  select id, mensagem into a from public.alertas
    where sentinela = 'AVISO_FEITO' and estado = 'ativo' and push_enviado_em is null and chave like 'aviso:' || p_grupo || ':%'
      and criado_em > now() - interval '10 minutes' order by criado_em desc limit 1 for update;
  if found then
    update public.alertas set atualizado_em = now(), mensagem = left(a.mensagem || E'\n' || coalesce(p_linha, p_titulo), 3000) where id = a.id;
  else
    insert into public.alertas (chave, setor_id, sentinela, severidade, titulo, mensagem, fonte)
    values ('aviso:' || p_grupo || ':' || gen_random_uuid(), 'direcao', 'AVISO_FEITO', 'MEDIO', left(p_titulo, 200), left(coalesce(p_linha, p_titulo), 3000), 'VEOS');
  end if;
exception when others then
  raise warning 'avisar_dono: %', sqlerrm;
end $$;
revoke all on function public.avisar_dono(text, text, text) from public, anon, authenticated;
grant execute on function public.avisar_dono(text, text, text) to service_role;

-- o que uma IA gravou pelo conector
create or replace function public.avisar_ia_fez() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare l record; acao text;
begin
  begin
    if not new.ok or new.ferramenta !~ '(criar|atualizar|excluir|cancelar|lancar|concluir|guardar|enviar|agendar|remarcar|ligar|importar|arrumar|responder|registrar|onboarding|email_conta|preparar_entrega)' then return null; end if;
    select rotulo, criado_por into l from public.mcp_links where id = new.link_id;
    if l.criado_por in (select public.usuarios_teste()) then return null; end if;
    acao := replace(regexp_replace(new.ferramenta, '^veos_', ''), '_', ' ');
    perform public.avisar_dono('ia', 'Feito pela IA: ' || acao || coalesce(' · ' || nullif(left(to_jsonb(new) ->> 'pedido', 120), ''), ''),
      concat_ws(' · ', nullif(l.rotulo, ''), acao, left(to_jsonb(new) ->> 'pedido', 200)));
  exception when others then raise warning 'avisar_ia_fez: %', sqlerrm; end;
  return null;
end $$;
revoke all on function public.avisar_ia_fez() from public, anon, authenticated;
drop trigger if exists avisar_ia_fez on public.mcp_chamadas;
create trigger avisar_ia_fez after insert on public.mcp_chamadas for each row execute function public.avisar_ia_fez();

-- pedido de funcao nova que ficou pronto
create or replace function public.avisar_pedido_pronto() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  begin
    if new.encerrado_em is not null and old.encerrado_em is null and new.titulo ilike '%FUNÇÃO NOVA%' and new.ambiente::text <> 'TESTE' then
      perform public.avisar_dono('pronto', left('Pronto: ' || trim(regexp_replace(new.titulo, '\[FUNÇÃO NOVA\]', '', 'i')), 180),
        new.codigo || ' · ' || left(coalesce(to_jsonb(new) ->> 'evidencia', new.titulo), 300));
    end if;
  exception when others then raise warning 'avisar_pedido_pronto: %', sqlerrm; end;
  return null;
end $$;
revoke all on function public.avisar_pedido_pronto() from public, anon, authenticated;
drop trigger if exists avisar_pedido_pronto on public.demandas;
create trigger avisar_pedido_pronto after update on public.demandas for each row execute function public.avisar_pedido_pronto();

-- ───────── VEOS -> CRM: pedidos, compras, faturas, projetos ─────────
create or replace function public.crm_espelhar_documento(p_tipo text, p_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare r jsonb; d jsonb; itens jsonb; origem text := 'books'; modulo text; chave text; assin text; ids jsonb; autor uuid;
begin
  if p_tipo = 'pedido' then
    select to_jsonb(x) into r from public.pedidos x where id = p_id;
    if r is null or (r->>'chave') like 'crm:%' then return; end if;
    select coalesce(jsonb_agg(jsonb_build_object('name',nome,'quantity',quantidade,'rate',preco_unit,'item_total',round(quantidade*preco_unit,2)) order by ordem),'[]'::jsonb)
      into itens from public.pedido_itens where pedido_id = p_id;
    modulo := 'Pedidos de venda'; chave := 'veos:ped:' || p_id;
    d := jsonb_build_object('salesorder_number', r->>'numero', 'customer_name', r->>'cliente_nome', 'reference_number', r->>'orcamento_numero',
      'status', r->>'estado', 'date', left(r->>'criado_em',10), 'total', (r->>'valor_total')::numeric, 'line_items', itens, 'notes', r->>'observacao');
    autor := (r->>'criado_por')::uuid;
  elsif p_tipo = 'compra' then
    select to_jsonb(x) into r from public.compras x where id = p_id;
    if r is null then return; end if;
    select coalesce(jsonb_agg(jsonb_build_object('name',nome,'quantity',quantidade,'rate',custo_unit,'item_total',round(quantidade*custo_unit,2)) order by ordem),'[]'::jsonb)
      into itens from public.compra_itens where compra_id = p_id;
    modulo := 'Pedidos de compra'; chave := 'veos:com:' || p_id;
    d := jsonb_build_object('purchaseorder_number', r->>'numero', 'vendor_name', r->>'fornecedor_nome', 'status', r->>'estado',
      'date', left(r->>'criado_em',10), 'delivery_date', r->>'previsao_entrega', 'total', (r->>'valor_total')::numeric, 'line_items', itens, 'notes', r->>'observacao');
    autor := (r->>'criado_por')::uuid;
  elsif p_tipo = 'fatura' then
    select to_jsonb(n) || jsonb_build_object('cliente', p.cliente_nome, 'pedido', p.numero) into r
      from public.notas_fiscais n join public.pedidos p on p.id = n.pedido_id where n.id = p_id;
    if r is null then return; end if;
    modulo := 'Faturas'; chave := 'veos:nf:' || p_id;
    d := jsonb_build_object('invoice_number', (r->>'tipo') || ' ' || (r->>'numero'), 'customer_name', r->>'cliente', 'reference_number', r->>'pedido',
      'status', 'emitida', 'date', r->>'emitida_em', 'total', (r->>'valor')::numeric, 'notes', r->>'observacao');
    autor := (r->>'registrada_por')::uuid;
  elsif p_tipo = 'projeto' then
    select to_jsonb(x) into r from public.projetos x where id = p_id;
    if r is null or (r->>'ambiente') = 'TESTE' or (r->>'codigo') like 'CRM-%' then return; end if;
    origem := 'projects'; modulo := 'Projetos'; chave := 'veos:proj:' || p_id;
    d := jsonb_build_object('name', r->>'nome', 'status', r->>'status', 'customer_name', r->>'cliente',
      'description', concat_ws(' · ', 'Projeto ' || (r->>'codigo') || ' do VEOS', r->>'cliente'));
    autor := (r->>'criado_por')::uuid;
  else return; end if;
  if autor in (select public.usuarios_teste()) then return; end if;
  d := jsonb_strip_nulls(d || jsonb_build_object('_veos_id', p_id));
  assin := md5(d::text);
  if exists (select 1 from public.crm_ponte where veos_tipo = p_tipo and veos_id = p_id::text and assinatura = assin and erro is null) then return; end if;
  ids := public.crm_espelhar(jsonb_build_array(jsonb_build_object('origem',origem,'modulo',modulo,'chave',chave,'dados',d)), '[]'::jsonb);
  insert into public.crm_ponte(veos_tipo,veos_id,crm_ids,assinatura,erro,atualizado_em) values (p_tipo,p_id::text,ids,assin,null,now())
  on conflict (veos_tipo,veos_id) do update set crm_ids=excluded.crm_ids, assinatura=excluded.assinatura, erro=null, atualizado_em=now();
end $$;
revoke all on function public.crm_espelhar_documento(text, uuid) from public, anon, authenticated;
grant execute on function public.crm_espelhar_documento(text, uuid) to service_role;

create or replace function public.crm_ponte_documento() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  begin
    perform public.crm_espelhar_documento(tg_argv[0], new.id);
  exception when others then perform public.integrado_erro(tg_argv[0], new.id::text, sqlerrm); end;
  return null;
end $$;
revoke all on function public.crm_ponte_documento() from public, anon, authenticated;

do $$
declare t record;
begin
  for t in select * from (values ('pedidos','pedido'),('compras','compra'),('notas_fiscais','fatura'),('projetos','projeto')) v(tabela,tipo) loop
    execute format('drop trigger if exists crm_ponte_%s on public.%I', t.tipo, t.tabela);
    execute format('create constraint trigger crm_ponte_%s after insert or update on public.%I deferrable initially deferred for each row execute function public.crm_ponte_documento(%L)', t.tipo, t.tabela, t.tipo);
  end loop;
end $$;

-- cancelar no VEOS manda para a lixeira do CRM (e reabrir tira de la)
create or replace function public.veos_documento_para_lixeira() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare tipo text := tg_argv[0]; ids bigint[]; antes text; depois text; morto text; prefixo text;
begin
  begin
    antes := coalesce(to_jsonb(old)->>'estado', to_jsonb(old)->>'status');
    depois := coalesce(to_jsonb(new)->>'estado', to_jsonb(new)->>'status');
    morto := case tipo when 'compra' then 'cancelada' else 'cancelado' end;
    if antes is not distinct from depois or morto not in (antes, depois) then return null; end if;
    prefixo := case tipo when 'pedido' then 'veos:ped:' when 'compra' then 'veos:com:' else 'veos:proj:' end;
    select array_agg(g.id) into ids from veos_crm.registros g where g.chave = prefixo || new.id
      or g.id::text in (select p.veos_id from public.crm_ponte p where p.veos_tipo = tipo || '_crm' and p.crm_ids->>'id' = new.id::text);
    if ids is not null then
      if (public.crm_lixeira_mudar(ids, depois <> morto)->>'mudados')::int > 0 then
        perform public.avisar_dono('ponte', 'VEOS e CRM acertados', initcap(tipo) || ' ' || coalesce(to_jsonb(new)->>'numero', to_jsonb(new)->>'nome', '') ||
          case when depois = morto then ': cancelado no VEOS, foi para a lixeira do CRM' else ': reaberto no VEOS, voltou no CRM' end);
      end if;
    end if;
  exception when others then perform public.integrado_erro('lixeira_' || tipo, new.id::text, sqlerrm); end;
  return null;
end $$;
revoke all on function public.veos_documento_para_lixeira() from public, anon, authenticated;
do $$
declare t record;
begin
  for t in select * from (values ('pedidos','pedido'),('compras','compra'),('projetos','projeto')) v(tabela,tipo) loop
    execute format('drop trigger if exists zz_lixeira_crm_%s on public.%I', t.tipo, t.tabela);
    execute format('create constraint trigger zz_lixeira_crm_%s after update on public.%I deferrable initially deferred for each row execute function public.veos_documento_para_lixeira(%L)', t.tipo, t.tabela, t.tipo);
  end loop;
end $$;

-- ───────── CRM -> VEOS ─────────
-- excluir/restaurar no CRM (substitui a versao anterior: agora tambem pedidos, compras, faturas, projetos, com aviso)
create or replace function public.crm_lixeira_para_veos(p_registro bigint, p_excluido boolean) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare r record; dono uuid; v_serie text; o record; cli uuid; v_estado text; v_tipo text; v_id uuid; x record; nome text; n int;
  verbo text := case when p_excluido then 'excluído no CRM' else 'restaurado no CRM' end;
begin
  select * into r from veos_crm.registros where id = p_registro;
  if not found then return; end if;
  select user_id into dono from public.membros where papel = 'direcao' order by 1 limit 1;
  if dono is null then return; end if;
  v_estado := case when p_excluido then 'inativo' else 'ativo' end;

  -- pedido, compra, fatura, projeto
  if r.chave ~ '^veos:(ped|com|nf|proj):' then
    v_tipo := case split_part(r.chave, ':', 2) when 'ped' then 'pedido' when 'com' then 'compra' when 'nf' then 'fatura' else 'projeto' end;
    v_id := split_part(r.chave, ':', 3)::uuid;
  else
    select left(veos_tipo, length(veos_tipo) - 4), (crm_ids->>'id')::uuid into v_tipo, v_id from public.crm_ponte
      where veos_tipo in ('pedido_crm', 'projeto_crm') and veos_id = p_registro::text and crm_ids ? 'id';
  end if;

  if v_tipo = 'pedido' then
    select * into x from public.pedidos where id = v_id;
    if not found then return; end if;
    if p_excluido and x.estado in ('rascunho', 'confirmado') then
      perform public.pedido_cancelar(v_id, dono, 'excluído no CRM VEOS');
      perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Pedido ' || x.numero || ': ' || verbo || ', cancelado no VEOS');
    elsif p_excluido and x.estado <> 'cancelado' then
      perform public.avisar_dono('atencao', 'Atenção: o VEOS manteve um registro', 'Pedido ' || x.numero || ' foi excluído no CRM, mas está ' || x.estado || ' no VEOS e não foi cancelado');
    elsif not p_excluido and x.estado = 'cancelado' and x.confirmado_em is null then
      update public.pedidos set estado = 'rascunho', cancelado_em = null, atualizado_em = now() where id = v_id;
      perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Pedido ' || x.numero || ': ' || verbo || ', voltou como rascunho no VEOS');
    elsif not p_excluido and x.estado = 'cancelado' then
      perform public.avisar_dono('atencao', 'Atenção: o VEOS manteve um registro', 'Pedido ' || x.numero || ' voltou no CRM, mas já tinha sido confirmado: no VEOS continua cancelado');
    end if;
    return;
  elsif v_tipo = 'compra' then
    select * into x from public.compras where id = v_id;
    if not found then return; end if;
    if p_excluido and x.estado = 'aberta' then
      perform public.compra_cancelar(v_id, dono, 'excluída no CRM VEOS');
      perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Compra ' || x.numero || ': ' || verbo || ', cancelada no VEOS');
    elsif p_excluido and x.estado <> 'cancelada' then
      perform public.avisar_dono('atencao', 'Atenção: o VEOS manteve um registro', 'Compra ' || x.numero || ' foi excluída no CRM, mas está ' || x.estado || ' no VEOS e não foi cancelada');
    elsif not p_excluido and x.estado = 'cancelada' then
      perform public.avisar_dono('atencao', 'Atenção: o VEOS manteve um registro', 'Compra ' || x.numero || ' voltou no CRM, mas no VEOS continua cancelada: lance de novo se precisar');
    end if;
    return;
  elsif v_tipo = 'fatura' then
    if p_excluido then
      perform public.avisar_dono('atencao', 'Atenção: o VEOS manteve um registro', 'Fatura excluída no CRM: a nota fiscal continua registrada no VEOS (documento fiscal não se apaga por aqui)');
    end if;
    return;
  elsif v_tipo = 'projeto' then
    update public.projetos set status = case when p_excluido then 'cancelado' else 'ativo' end
      where id = v_id and status = case when p_excluido then 'ativo' else 'cancelado' end returning projetos.nome into nome;
    if nome is not null then perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Projeto ' || nome || ': ' || verbo); end if;
    return;
  end if;

  -- orcamento
  if r.chave ~ '^(veos:orc:|books:veos:orc:|veos:neg:)' then
    v_serie := regexp_replace(r.chave, '^.*:', '');
  else
    select s.serie::text into v_serie from public.crm_ponte p join public.comercial_orcamentos s on s.id::text = p.crm_ids->>'orcamento_id'
      where p.veos_tipo = 'orcamento_crm' and p.veos_id = p_registro::text;
  end if;
  if v_serie is not null then
    select id, estado, numero into o from public.comercial_orcamentos
      where serie::text = v_serie and estado <> 'substituido' order by versao desc limit 1;
    if not found then return; end if;
    if p_excluido and o.estado = 'aceito' then
      perform public.avisar_dono('atencao', 'Atenção: o VEOS manteve um registro', 'Orçamento ' || o.numero || ' foi excluído no CRM, mas já virou pedido e continua no VEOS');
    elsif p_excluido and o.estado <> 'cancelado' then
      perform public.orcamento_veos_situacao(jsonb_build_object('id', o.id, 'estado', 'cancelado', 'motivo', 'excluído no CRM VEOS', 'usuario', dono));
      perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Orçamento ' || o.numero || ': ' || verbo || ', cancelado no VEOS');
    elsif not p_excluido and o.estado = 'cancelado' then
      perform public.orcamento_veos_situacao(jsonb_build_object('id', o.id, 'estado', 'rascunho', 'usuario', dono));
      perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Orçamento ' || o.numero || ': ' || verbo || ', reaberto no VEOS');
    end if;
    return;
  end if;

  -- cliente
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
      nome := null;
      update public.clientes set estado = v_estado, atualizado_em = now() where id = cli and estado <> v_estado returning clientes.nome into nome;
      if nome is not null then perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Cliente ' || nome || ': ' || verbo || ', agora ' || v_estado || ' no VEOS'); end if;
    end if;
    return;
  end if;

  if r.origem = 'books' and r.modulo = 'Fornecedores' then
    update public.fornecedores set estado = v_estado, atualizado_em = now() where zoho_vendor_id = r.chave and estado <> v_estado;
    get diagnostics n = row_count;
    if n > 0 then perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Fornecedor ' || coalesce(r.dados::jsonb->>'contact_name', r.dados::jsonb->>'vendor_name', '') || ': ' || verbo || ', agora ' || v_estado || ' no VEOS'); end if;
  end if;
end $$;
revoke all on function public.crm_lixeira_para_veos(bigint, boolean) from public, anon, authenticated;

-- criado na tela do CRM: pedido e projeto entram no VEOS; compra e fatura pedem dados que o CRM nao tem (avisa)
create or replace function public.crm_documento_para_veos(p_registro bigint) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare r record; d jsonb; dono uuid; itens jsonb; res jsonb; v_id uuid; v_num text;
begin
  select * into r from veos_crm.registros where id = p_registro;
  if not found or r.chave !~ '^vos:' then return; end if;
  d := r.dados::jsonb;
  select user_id into dono from public.membros where papel = 'direcao' order by 1 limit 1;
  if dono is null then return; end if;
  if r.origem = 'books' and r.modulo = 'Pedidos de venda' then
    select coalesce(jsonb_agg(jsonb_build_object('tipo','servico','nome',coalesce(nullif(x->>'name',''),'Item'),'quantidade',coalesce(nullif(x->>'quantity','')::numeric,1)::text,'preco_unit',coalesce(nullif(x->>'rate','')::numeric,0)::text)),'[]'::jsonb)
      into itens from jsonb_array_elements(coalesce(d->'line_items','[]'::jsonb)) x;
    if jsonb_array_length(itens) = 0 then return; end if;
    res := public.pedido_criar(jsonb_build_object('chave', 'crm:' || r.chave, 'usuario', dono, 'cliente_nome', coalesce(nullif(d->>'customer_name',''), 'Cliente do CRM'),
      'orcamento_numero', d->>'reference_number', 'valor_total', nullif(d->>'total',''), 'observacao', 'Criado no CRM VEOS', 'itens', itens));
    v_id := (res->>'id')::uuid;
    insert into public.crm_ponte(veos_tipo, veos_id, crm_ids, assinatura) values ('pedido_crm', p_registro::text, jsonb_build_object('id', v_id), 'crm') on conflict do nothing;
    select numero into v_num from public.pedidos where id = v_id;
    perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Pedido criado no CRM: entrou no VEOS como ' || v_num || ' (rascunho)');
  elsif r.origem = 'projects' and r.modulo = 'Projetos' and coalesce(d->>'name','') <> '' then
    insert into public.projetos (codigo, nome, cliente, status, criado_por, ambiente)
      values ('CRM-' || p_registro, left(d->>'name', 160), left(d->>'customer_name', 160), 'ativo', dono, 'PRODUCAO') returning id into v_id;
    insert into public.crm_ponte(veos_tipo, veos_id, crm_ids, assinatura) values ('projeto_crm', p_registro::text, jsonb_build_object('id', v_id), 'crm') on conflict do nothing;
    perform public.avisar_dono('ponte', 'VEOS e CRM acertados', 'Projeto criado no CRM: entrou no VEOS (' || left(d->>'name', 100) || ')');
  elsif r.origem = 'books' and r.modulo = 'Pedidos de compra' then
    perform public.avisar_dono('atencao', 'Atenção: falta lançar no VEOS', 'Pedido de compra de ' || coalesce(d->>'vendor_name','fornecedor') || ' criado no CRM: lance em Compras com vencimento e parcelas');
  elsif r.origem = 'books' and r.modulo = 'Faturas' then
    perform public.avisar_dono('atencao', 'Atenção: falta lançar no VEOS', 'Fatura de ' || coalesce(d->>'customer_name','cliente') || ' criada no CRM: registre a nota fiscal no pedido, no VEOS');
  end if;
end $$;
revoke all on function public.crm_documento_para_veos(bigint) from public, anon, authenticated;

create or replace function veos_crm_web.documento_para_veos() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  begin
    perform public.crm_documento_para_veos(new.id);
  exception when others then
    perform public.integrado_erro('documento_crm', new.id::text, sqlerrm);
  end;
  return null;
end $$;
revoke all on function veos_crm_web.documento_para_veos() from public, anon, authenticated;
drop trigger if exists documento_para_veos on veos_crm.registros;
create constraint trigger documento_para_veos after insert on veos_crm.registros
  deferrable initially deferred for each row execute function veos_crm_web.documento_para_veos();

-- qualquer falha da ponte tambem vira aviso
create or replace function public.avisar_falha_ponte() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if new.erro is not null then
    perform public.avisar_dono('atencao', 'Atenção: uma ligação VEOS ↔ CRM não saiu', new.veos_tipo || ': ' || left(new.erro, 200));
  end if;
  return null;
end $$;
revoke all on function public.avisar_falha_ponte() from public, anon, authenticated;
drop trigger if exists avisar_falha_ponte on public.crm_ponte;
create trigger avisar_falha_ponte after insert or update of erro on public.crm_ponte for each row execute function public.avisar_falha_ponte();

-- ───────── o que ja existe (sem dados de teste) ─────────
do $$
declare x record;
begin
  for x in select 'pedido' t, id from public.pedidos where estado <> 'cancelado'
    union all select 'compra', id from public.compras where estado <> 'cancelada'
    union all select 'fatura', id from public.notas_fiscais
    union all select 'projeto', id from public.projetos where status <> 'cancelado' loop
    begin
      perform public.crm_espelhar_documento(x.t, x.id);
    exception when others then perform public.integrado_erro(x.t, x.id::text, sqlerrm); end;
  end loop;
end $$;
