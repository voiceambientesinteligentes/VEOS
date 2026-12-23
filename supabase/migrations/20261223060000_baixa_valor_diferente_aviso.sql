-- BAIXA COM VALOR DIFERENTE (decisao do Fernando em 23/12/2026): a baixa de parcela e de conta a pagar com valor diferente do
-- titulo e PERMITIDA (nao trava): sem o modo vale 'quitar'; o motivo e opcional; a resposta SEMPRE traz o aviso da diferenca
-- (a tela mostra) e o historico guarda valor do titulo, valor efetivo, modo e motivo. Data futura e pedido rascunho/cancelado seguem recusados.
create or replace function public.parcela_receber(p_parcela uuid, p_data date, p_valor numeric, p_usuario uuid, p_modo text default null, p_motivo text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare x public.parcelas; v public.pedidos; v_hoje date := public.hoje_sp();
  v_modo text := nullif(trim(coalesce(p_modo, '')), ''); v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
  v_saldo numeric(14, 2); v_num integer; v_nova uuid;
begin
  select * into x from public.parcelas where id = p_parcela;
  if x.id is null then raise exception 'parcela inexistente'; end if;
  select * into v from public.pedidos where id = x.pedido_id for update;   -- trava o pedido: numero da parcela de saldo e conclusao
  select * into x from public.parcelas where id = p_parcela for update;
  if x.estado <> 'aberta' then raise exception 'parcela ja %', x.estado; end if;
  if v.estado = 'rascunho' then raise exception 'pedido % em rascunho: confirme o pedido antes de registrar o recebimento', v.numero; end if;
  if v.estado = 'cancelado' then raise exception 'pedido % cancelado: a parcela nao recebe', v.numero; end if;
  if p_data is null then raise exception 'informe a data do recebimento'; end if;
  if p_data > v_hoje then raise exception 'data do recebimento no futuro (hoje e %)', to_char(v_hoje, 'DD/MM/YYYY'); end if;
  if p_valor is null or p_valor <= 0 then raise exception 'valor recebido deve ser maior que zero'; end if;
  if v_modo is not null and v_modo not in ('quitar', 'parcial') then raise exception 'modo invalido (quitar ou parcial)'; end if;
  if p_valor <> x.valor then
    v_modo := coalesce(v_modo, 'quitar');
    if v_modo = 'parcial' and p_valor > x.valor then raise exception 'baixa parcial precisa ser menor que o valor da parcela (%)', x.valor; end if;
  end if;
  if v_modo = 'parcial' and p_valor < x.valor then
    -- o saldo nasce ANTES de fechar esta parcela (o gatilho de RT 'no fim' conta as parcelas abertas)
    v_saldo := x.valor - p_valor;
    select coalesce(max(numero), 0) + 1 into v_num from public.parcelas where pedido_id = x.pedido_id;
    insert into public.parcelas (pedido_id, numero, descricao, vencimento, valor, origem_id)
    values (x.pedido_id, v_num, left('Saldo da parcela ' || x.numero || coalesce(' · ' || x.descricao, ''), 120), x.vencimento, v_saldo, x.id)
    returning id into v_nova;
    update public.parcelas set estado = 'recebida', recebido_em = p_data, valor = p_valor, valor_recebido = p_valor where id = x.id;
  else
    v_modo := case when p_valor <> x.valor then 'quitar' else null end;
    update public.parcelas set estado = 'recebida', recebido_em = p_data, valor_recebido = p_valor where id = x.id;
  end if;
  insert into public.pedidos_historico (pedido_id, acao, detalhe, usuario)
  values (x.pedido_id, 'parcela_recebida', jsonb_strip_nulls(jsonb_build_object('numero', x.numero, 'valor', p_valor, 'data', p_data, 'valor_parcela', x.valor,
    'modo', v_modo, 'motivo', v_motivo, 'saldo', v_saldo, 'parcela_saldo', v_num)), p_usuario);
  perform public.pedido_concluir_se_pronto(x.pedido_id, p_usuario);
  return jsonb_strip_nulls(jsonb_build_object('aviso', case when p_valor <> x.valor then 'baixa com valor diferente do título (R$ ' || replace(p_valor::text, '.', ',') || ' de R$ ' || replace(x.valor::text, '.', ',') || ')' || coalesce(': ' || v_motivo, ', sem motivo informado') || '; ficou no histórico' end, 'estado', 'recebida', 'modo', v_modo, 'saldo', v_saldo, 'parcela_saldo_id', v_nova, 'parcela_saldo_numero', v_num));
end $$;

create or replace function public.conta_pagar_pagar(p_conta uuid, p_data date, p_valor numeric, p_usuario uuid, p_modo text default null, p_motivo text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare k public.contas_pagar; v_hoje date := public.hoje_sp();
  v_modo text := nullif(trim(coalesce(p_modo, '')), ''); v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
  v_saldo numeric(14, 2); v_nova uuid;
begin
  select * into k from public.contas_pagar where id = p_conta for update;
  if k.id is null then raise exception 'conta inexistente'; end if;
  if k.estado = 'paga' then
    -- clique duplo com os mesmos dados: devolve repetido; dado diferente e erro (para corrigir, estorne)
    if k.pago_em = p_data and k.valor_pago = p_valor then return jsonb_build_object('estado', 'paga', 'repetido', true); end if;
    raise exception 'conta ja paga em % (R$ %): para corrigir, estorne o pagamento', to_char(k.pago_em, 'DD/MM/YYYY'), k.valor_pago;
  end if;
  if k.estado <> 'aberta' then raise exception 'conta %', k.estado; end if;
  if p_data is null then raise exception 'informe a data do pagamento'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'valor pago invalido'; end if;
  if p_data > v_hoje then raise exception 'data do pagamento no futuro (hoje e %)', to_char(v_hoje, 'DD/MM/YYYY'); end if;
  if v_modo is not null and v_modo not in ('quitar', 'parcial') then raise exception 'modo invalido (quitar ou parcial)'; end if;
  if p_valor <> k.valor then
    v_modo := coalesce(v_modo, 'quitar');
    if v_modo = 'parcial' and p_valor > k.valor then raise exception 'pagamento parcial precisa ser menor que o valor da conta (%)', k.valor; end if;
  end if;
  if v_modo = 'parcial' and p_valor < k.valor then
    v_saldo := k.valor - p_valor;
    insert into public.contas_pagar (compra_id, pedido_id, numero, descricao, fornecedor, categoria, vencimento, valor, criado_por, fornecedor_id, plano_conta, recorrente_id, competencia, origem_id)
    values (k.compra_id, k.pedido_id, k.numero, left('Saldo · ' || k.descricao, 300), k.fornecedor, k.categoria, k.vencimento, v_saldo, k.criado_por, k.fornecedor_id, k.plano_conta, k.recorrente_id, k.competencia, k.id)
    returning id into v_nova;
    update public.contas_pagar set estado = 'paga', pago_em = p_data, valor = p_valor, valor_pago = p_valor where id = k.id;
  else
    v_modo := case when p_valor <> k.valor then 'quitar' else null end;
    update public.contas_pagar set estado = 'paga', pago_em = p_data, valor_pago = p_valor where id = k.id;
  end if;
  insert into public.compras_historico (compra_id, conta_id, acao, detalhe, usuario)
  values (k.compra_id, k.id, 'paga', jsonb_strip_nulls(jsonb_build_object('data', p_data, 'valor', p_valor, 'valor_conta', k.valor, 'modo', v_modo, 'motivo', v_motivo, 'saldo', v_saldo, 'conta_saldo', v_nova)), p_usuario);
  return jsonb_strip_nulls(jsonb_build_object('aviso', case when p_valor <> k.valor then 'baixa com valor diferente do título (R$ ' || replace(p_valor::text, '.', ',') || ' de R$ ' || replace(k.valor::text, '.', ',') || ')' || coalesce(': ' || v_motivo, ', sem motivo informado') || '; ficou no histórico' end, 'estado', 'paga', 'repetido', false, 'modo', v_modo, 'saldo', v_saldo, 'conta_saldo_id', v_nova));
end $$;
