-- COMPRA RECEBIDA EM PARTE (23/12/2026, varredura V13): encerrar o saldo que nao vai chegar.
-- Antes: compra_cancelar so aceita compra aberta e sem recebimento, e conta_pagar_cancelar recusa parcela de compra; a compra
-- 'parcial' ficava assim para sempre e a previsao de caixa cobrava o total.
-- compra_encerrar_saldo: a compra fica 'recebida' com o que chegou (o pendente sai das faltas "em compra"), o total passa a ser o
-- valor recebido e as contas ABERTAS da compra diminuem o valor nao recebido, da ultima para a primeira (a que zerar e cancelada).
-- Se ja foi pago mais do que chegou, o excedente fica registrado como credito com o fornecedor (no historico e na resposta).
create or replace function public.compra_encerrar_saldo(p_compra uuid, p_usuario uuid, p_motivo text) returns jsonb
language plpgsql set search_path = '' as $$
declare c public.compras; k record; v_recebido numeric(14, 2); v_pago numeric(14, 2); v_aberto numeric(14, 2); v_reduzir numeric(14, 2); v_rest numeric(14, 2);
  v_canceladas integer := 0; v_reduzidas integer := 0; v_credito numeric(14, 2) := 0;
begin
  if coalesce(trim(p_motivo), '') = '' then raise exception 'informe o motivo do encerramento'; end if;
  select * into c from public.compras where id = p_compra for update;
  if c.id is null then raise exception 'compra inexistente'; end if;
  if c.estado not in ('aberta', 'parcial') then raise exception 'compra % esta %: nada a encerrar', c.numero, c.estado; end if;
  if not exists (select 1 from public.compra_itens where compra_id = c.id and recebido > 0) then
    raise exception 'nada foi recebido desta compra: use Cancelar compra';
  end if;
  if not exists (select 1 from public.compra_itens where compra_id = c.id and recebido < quantidade) then
    raise exception 'a compra nao tem saldo pendente';
  end if;
  select coalesce(sum(round(recebido * custo_unit, 2)), 0) into v_recebido from public.compra_itens where compra_id = c.id;
  select coalesce(sum(coalesce(valor_pago, valor)), 0) into v_pago from public.contas_pagar where compra_id = c.id and estado = 'paga';
  select coalesce(sum(valor), 0) into v_aberto from public.contas_pagar where compra_id = c.id and estado = 'aberta';
  -- o que ainda falta pagar passa a ser so o recebido menos o ja pago
  v_reduzir := greatest(v_aberto - greatest(v_recebido - v_pago, 0), 0);
  v_credito := greatest(v_pago - v_recebido, 0);
  v_rest := v_reduzir;
  for k in select id, valor from public.contas_pagar where compra_id = c.id and estado = 'aberta' order by vencimento desc, numero desc nulls last for update loop
    exit when v_rest <= 0;
    if k.valor <= v_rest then
      update public.contas_pagar set estado = 'cancelada', motivo_cancelamento = 'Saldo da compra encerrado: ' || trim(p_motivo) where id = k.id;
      v_rest := v_rest - k.valor; v_canceladas := v_canceladas + 1;
    else
      update public.contas_pagar set valor = valor - v_rest where id = k.id;
      v_rest := 0; v_reduzidas := v_reduzidas + 1;
    end if;
  end loop;
  update public.compras set estado = 'recebida', recebida_em = now(), atualizado_em = now(),
    valor_total = case when v_recebido > 0 then v_recebido else valor_total end where id = c.id;
  insert into public.compras_historico (compra_id, acao, detalhe, usuario)
  values (c.id, 'saldo_encerrado', jsonb_strip_nulls(jsonb_build_object('motivo', trim(p_motivo), 'total_original', c.valor_total, 'total_recebido', v_recebido,
    'contas_reduzidas_em', v_reduzir, 'contas_canceladas', v_canceladas, 'contas_reduzidas', v_reduzidas, 'credito_fornecedor', nullif(v_credito, 0),
    'pendentes', (select jsonb_agg(jsonb_build_object('ordem', ordem, 'nome', nome, 'nao_recebido', quantidade - recebido)) from public.compra_itens where compra_id = c.id and recebido < quantidade))), p_usuario);
  return jsonb_strip_nulls(jsonb_build_object('estado', 'recebida', 'total_recebido', v_recebido, 'contas_reduzidas_em', v_reduzir,
    'contas_canceladas', v_canceladas, 'credito_fornecedor', nullif(v_credito, 0)));
end $$;
revoke execute on function public.compra_encerrar_saldo(uuid, uuid, text) from public, anon, authenticated;
