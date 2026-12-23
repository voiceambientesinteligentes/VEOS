-- TITULOS (23/12/2026): recebimento de parcela e pagamento de conta a pagar com regras de verdade, baixa parcial e estorno.
-- Varredura V3/L1: a baixa aceitava data futura, quitava o titulo inteiro com qualquer valor e nao tinha como desfazer.
--   (1) data do recebimento/pagamento nao pode ser futura (dia de hoje no fuso America/Sao_Paulo);
--   (2) parcela de pedido em rascunho ou cancelado nao recebe;
--   (3) valor diferente do titulo exige o modo e o motivo: 'quitar' (desconto, juros, tarifa: o titulo fecha com o valor efetivo)
--       ou 'parcial' (o titulo fica com o valor recebido/pago e nasce um titulo novo com o saldo, mesmo vencimento);
--   (4) estorno (so direcao e financas, pela API) com motivo: reabre o titulo, devolve ao titulo o saldo que ainda estava em aberto,
--       desfaz a conciliacao com o extrato ligada a ele e grava no historico. Pedido concluido volta a faturado.
-- A conciliacao do extrato continua quitando pelo valor do banco (modo 'quitar', motivo da conciliacao).
alter table public.parcelas add column if not exists origem_id uuid references public.parcelas (id);
alter table public.contas_pagar add column if not exists origem_id uuid references public.contas_pagar (id);
create index if not exists parcelas_origem on public.parcelas (origem_id) where origem_id is not null;
create index if not exists contas_pagar_origem on public.contas_pagar (origem_id) where origem_id is not null;

/** Dia de hoje no fuso da empresa (America/Sao_Paulo). */
create or replace function public.hoje_sp() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

drop function if exists public.parcela_receber(uuid, date, numeric, uuid);
create function public.parcela_receber(p_parcela uuid, p_data date, p_valor numeric, p_usuario uuid, p_modo text default null, p_motivo text default null) returns jsonb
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
    if v_modo is null then
      raise exception 'valor recebido (%) diferente do valor da parcela (%): informe se quita a parcela (desconto, juros) ou se e baixa parcial (o saldo vira nova parcela), com o motivo', p_valor, x.valor;
    end if;
    if v_motivo is null then raise exception 'informe o motivo da diferenca de valor'; end if;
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
  return jsonb_strip_nulls(jsonb_build_object('estado', 'recebida', 'modo', v_modo, 'saldo', v_saldo, 'parcela_saldo_id', v_nova, 'parcela_saldo_numero', v_num));
end $$;

/** Estorno do recebimento: reabre a parcela (ou cancela, se o pedido foi cancelado), devolve o saldo em aberto e desfaz a conciliacao. */
create or replace function public.parcela_estornar(p_parcela uuid, p_usuario uuid, p_motivo text) returns jsonb
language plpgsql set search_path = '' as $$
declare x public.parcelas; v public.pedidos; s record; v_volta numeric(14, 2) := 0; v_mov uuid; v_estado text; v_rt integer;
begin
  if coalesce(trim(p_motivo), '') = '' then raise exception 'informe o motivo do estorno'; end if;
  select * into x from public.parcelas where id = p_parcela;
  if x.id is null then raise exception 'parcela inexistente'; end if;
  select * into v from public.pedidos where id = x.pedido_id for update;
  select * into x from public.parcelas where id = p_parcela for update;
  if x.estado <> 'recebida' then raise exception 'so parcela recebida pode ser estornada (situacao: %)', x.estado; end if;
  for s in select * from public.parcelas where origem_id = x.id and estado <> 'cancelada' for update loop
    if s.estado = 'recebida' then raise exception 'estorne antes a parcela % (saldo desta parcela, ja recebida)', s.numero; end if;
    update public.parcelas set estado = 'cancelada' where id = s.id;
    v_volta := v_volta + s.valor;
  end loop;
  v_estado := case when v.estado = 'cancelado' then 'cancelada' else 'aberta' end;
  update public.parcelas set estado = v_estado, recebido_em = null, valor_recebido = null, valor = valor + v_volta where id = x.id;
  update public.movimentos_bancarios set parcela_id = null where parcela_id = x.id returning id into v_mov;
  if v_mov is not null then
    insert into public.financeiro_historico (alvo, acao, detalhe, usuario)
    values ('movimento:' || v_mov, 'conciliacao_desfeita', jsonb_build_object('parcela', x.id, 'motivo', 'estorno do recebimento: ' || trim(p_motivo)), p_usuario);
  end if;
  if v.estado = 'concluido' then
    update public.pedidos set estado = 'faturado', concluido_em = null, atualizado_em = now() where id = v.id;
    insert into public.pedidos_historico (pedido_id, acao, detalhe, usuario) values (v.id, 'reaberto', jsonb_build_object('motivo', 'estorno da parcela ' || x.numero), p_usuario);
  else
    update public.pedidos set atualizado_em = now() where id = v.id;
  end if;
  insert into public.pedidos_historico (pedido_id, acao, detalhe, usuario)
  values (x.pedido_id, 'parcela_estornada', jsonb_strip_nulls(jsonb_build_object('numero', x.numero, 'valor_estornado', x.valor_recebido, 'data', x.recebido_em,
    'motivo', trim(p_motivo), 'saldo_devolvido', nullif(v_volta, 0), 'conciliacao_desfeita', v_mov is not null)), p_usuario);
  select count(*) into v_rt from public.contas_pagar where pedido_id = v.id and (chave like 'rt:%' or chave like 'comissao:%') and estado <> 'cancelada';
  return jsonb_strip_nulls(jsonb_build_object('estado', v_estado, 'saldo_devolvido', nullif(v_volta, 0), 'conciliacao_desfeita', v_mov is not null,
    'aviso', case when v_rt > 0 then 'a conta de RT/comissão gerada por este pedido continua em Contas a pagar: cancele-a se ela não for mais devida' end));
end $$;

drop function if exists public.conta_pagar_pagar(uuid, date, numeric, uuid);
create function public.conta_pagar_pagar(p_conta uuid, p_data date, p_valor numeric, p_usuario uuid, p_modo text default null, p_motivo text default null) returns jsonb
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
    if v_modo is null then
      raise exception 'valor pago (%) diferente do valor da conta (%): informe se quita a conta (desconto, juros) ou se e pagamento parcial (o saldo vira nova conta), com o motivo', p_valor, k.valor;
    end if;
    if v_motivo is null then raise exception 'informe o motivo da diferenca de valor'; end if;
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
  return jsonb_strip_nulls(jsonb_build_object('estado', 'paga', 'repetido', false, 'modo', v_modo, 'saldo', v_saldo, 'conta_saldo_id', v_nova));
end $$;

/** Estorno do pagamento: reabre a conta, devolve o saldo em aberto e desfaz a conciliacao ligada. */
create or replace function public.conta_pagar_estornar(p_conta uuid, p_usuario uuid, p_motivo text) returns jsonb
language plpgsql set search_path = '' as $$
declare k public.contas_pagar; s record; v_volta numeric(14, 2) := 0; v_mov uuid;
begin
  if coalesce(trim(p_motivo), '') = '' then raise exception 'informe o motivo do estorno'; end if;
  select * into k from public.contas_pagar where id = p_conta for update;
  if k.id is null then raise exception 'conta inexistente'; end if;
  if k.estado <> 'paga' then raise exception 'so conta paga pode ser estornada (situacao: %)', k.estado; end if;
  for s in select * from public.contas_pagar where origem_id = k.id and estado <> 'cancelada' for update loop
    if s.estado = 'paga' then raise exception 'estorne antes o pagamento do saldo desta conta (%)', s.descricao; end if;
    update public.contas_pagar set estado = 'cancelada', motivo_cancelamento = 'Estorno do pagamento da conta de origem: ' || trim(p_motivo) where id = s.id;
    v_volta := v_volta + s.valor;
  end loop;
  update public.contas_pagar set estado = 'aberta', pago_em = null, valor_pago = null, valor = valor + v_volta where id = k.id;
  update public.movimentos_bancarios set conta_pagar_id = null where conta_pagar_id = k.id returning id into v_mov;
  if v_mov is not null then
    insert into public.financeiro_historico (alvo, acao, detalhe, usuario)
    values ('movimento:' || v_mov, 'conciliacao_desfeita', jsonb_build_object('conta', k.id, 'motivo', 'estorno do pagamento: ' || trim(p_motivo)), p_usuario);
  end if;
  insert into public.compras_historico (compra_id, conta_id, acao, detalhe, usuario)
  values (k.compra_id, k.id, 'pagamento_estornado', jsonb_strip_nulls(jsonb_build_object('valor_estornado', k.valor_pago, 'data', k.pago_em, 'motivo', trim(p_motivo),
    'saldo_devolvido', nullif(v_volta, 0), 'conciliacao_desfeita', v_mov is not null)), p_usuario);
  return jsonb_strip_nulls(jsonb_build_object('estado', 'aberta', 'saldo_devolvido', nullif(v_volta, 0), 'conciliacao_desfeita', v_mov is not null));
end $$;

-- Conciliacao do extrato: quita o titulo pelo valor do banco (modo 'quitar'), como antes.
create or replace function public.movimento_conciliar(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare m public.movimentos_bancarios; v_alvo uuid := nullif(p ->> 'alvo_id', '')::uuid; v_tipo text := p ->> 'tipo'; u uuid := (p ->> 'usuario')::uuid;
  x public.parcelas; k public.contas_pagar; o public.movimentos_bancarios;
begin
  select * into m from public.movimentos_bancarios where id = (p ->> 'movimento_id')::uuid for update;
  if m.id is null then raise exception 'lancamento inexistente'; end if;
  if v_tipo = 'parcela' then
    if m.valor <= 0 then raise exception 'so entrada liquida parcela de cliente'; end if;
    if m.parcela_id is not null then raise exception 'lancamento ja conciliado'; end if;
    select * into x from public.parcelas where id = v_alvo for update;
    if x.id is null then raise exception 'parcela inexistente'; end if;
    if x.estado = 'aberta' then perform public.parcela_receber(x.id, m.data, m.valor, u, 'quitar', 'conciliado com o extrato bancário (valor do banco)');
    elsif x.estado <> 'recebida' then raise exception 'parcela %', x.estado; end if;
    update public.movimentos_bancarios set parcela_id = x.id, categoria = coalesce(categoria, '1.1'), classificado_por = 'conciliacao', classificado_em = now() where id = m.id;
  elsif v_tipo = 'conta_pagar' then
    if m.valor >= 0 then raise exception 'so saida liquida conta a pagar'; end if;
    if m.conta_pagar_id is not null then raise exception 'lancamento ja conciliado'; end if;
    select * into k from public.contas_pagar where id = v_alvo for update;
    if k.id is null then raise exception 'conta inexistente'; end if;
    if k.estado = 'aberta' then perform public.conta_pagar_pagar(k.id, m.data, abs(m.valor), u, 'quitar', 'conciliado com o extrato bancário (valor do banco)');
    elsif k.estado <> 'paga' then raise exception 'conta %', k.estado; end if;
    update public.movimentos_bancarios set conta_pagar_id = k.id, categoria = coalesce(categoria, k.plano_conta, public.plano_da_categoria(k.categoria)), classificado_por = 'conciliacao', classificado_em = now() where id = m.id;
  elsif v_tipo = 'transferencia' then
    select * into o from public.movimentos_bancarios where id = v_alvo for update;
    if o.id is null or o.conta_id = m.conta_id or o.valor <> -m.valor then raise exception 'a transferencia precisa ser o valor oposto em outra conta'; end if;
    update public.movimentos_bancarios set categoria = '8.1', transferencia_de = case when id = m.id then o.id else m.id end, classificado_por = 'conciliacao', classificado_em = now() where id in (m.id, o.id);
  elsif v_tipo = 'desfazer' then
    update public.movimentos_bancarios set parcela_id = null, conta_pagar_id = null, transferencia_de = null where id = m.id;
  else
    raise exception 'tipo de conciliacao invalido';
  end if;
  insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('movimento:' || m.id, 'conciliado', jsonb_build_object('tipo', v_tipo, 'alvo', v_alvo), u);
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.hoje_sp() from public, anon, authenticated;
revoke execute on function public.parcela_receber(uuid, date, numeric, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.parcela_estornar(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.conta_pagar_pagar(uuid, date, numeric, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.conta_pagar_estornar(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.movimento_conciliar(jsonb) from public, anon, authenticated;
