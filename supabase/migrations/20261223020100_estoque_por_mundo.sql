-- ESTOQUE POR MUNDO (23/12/2026, varredura V11/F0): o saldo que reserva e entrega pedido (saldo_item) passa a separar os
-- movimentos dos robos de teste (@veos-teste.invalid) dos reais, como a view estoque_saldos ja fazia.
-- Antes: uma entrada de robo num item real deixava um pedido real reservar e entregar estoque que nao existe (a tela real
-- mostrava 0), e a reserva de um mundo bloqueava o estoque do outro.
-- Regra unica: o movimento e do mundo de quem o lancou (usuario); sem usuario (sistema) e do mundo real. A API so deixa cada
-- um agir nos pedidos e compras do proprio mundo (visivel/mesmoMundo e as faltas filtradas pelo dono do pedido), entao a
-- reserva, a baixa e a entrada de um pedido ficam sempre no mundo do dono do pedido.
--   saldo_item(item, p_teste): saldo do mundo pedido (false = real, padrao);
--   pedido_confirmar / pedido_reservar / pedido_entregar: usam o saldo do mundo do dono do pedido;
--   estoque_saldos_teste: a mesma view de estoque_saldos (20261223005000), so com os movimentos dos robos (para o robo ver o dele).
drop function if exists public.saldo_item(text);
create or replace function public.saldo_item(p_item text, p_teste boolean default false) returns table (fisico numeric, reservado numeric)
language sql stable set search_path = '' as $$
  select coalesce(sum(case tipo when 'entrada' then quantidade when 'saida' then -quantidade when 'ajuste' then quantidade else 0 end), 0),
         coalesce(sum(case tipo when 'reserva' then quantidade when 'liberacao' then -quantidade else 0 end), 0)
  from public.estoque_movimentos
  where item_id = p_item
    and (usuario is not null and usuario in (select public.usuarios_teste())) = coalesce(p_teste, false)
$$;

/** O pedido e de robo de teste? (dono do pedido entre os usuarios_teste) */
create or replace function public.pedido_de_teste(p_pedido uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select criado_por in (select public.usuarios_teste()) from public.pedidos where id = p_pedido), false)
$$;

-- Confirma: exige parcelas somando o total; reserva o estoque disponivel (do mundo do pedido) de cada produto.
create or replace function public.pedido_confirmar(p_pedido uuid, p_usuario uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare v public.pedidos; it record; v_soma numeric(14,2); s record; v_res numeric; faltas jsonb := '[]'; v_teste boolean;
begin
  select * into v from public.pedidos where id = p_pedido for update;
  if v.id is null then raise exception 'pedido inexistente'; end if;
  if v.estado <> 'rascunho' then raise exception 'so pedidos em rascunho podem ser confirmados (estado atual: %)', v.estado; end if;
  select coalesce(sum(valor), 0) into v_soma from public.parcelas where pedido_id = p_pedido and estado <> 'cancelada';
  if v_soma <> v.valor_total then raise exception 'defina as parcelas: soma % diferente do total %', v_soma, v.valor_total; end if;
  v_teste := public.pedido_de_teste(p_pedido);
  for it in select item_id, sum(quantidade) q, min(nome) nome from public.pedido_itens where pedido_id = p_pedido and tipo = 'produto' and item_id is not null group by item_id loop
    perform pg_advisory_xact_lock(hashtext('estoque:' || it.item_id));
    select * into s from public.saldo_item(it.item_id, v_teste);
    v_res := least(it.q, greatest(s.fisico - s.reservado, 0));
    if v_res > 0 then
      insert into public.estoque_movimentos (item_id, tipo, quantidade, pedido_id, usuario, observacao)
      values (it.item_id, 'reserva', v_res, p_pedido, p_usuario, 'reserva do pedido ' || v.numero);
    end if;
    if v_res < it.q then faltas := faltas || jsonb_build_object('item_id', it.item_id, 'nome', it.nome, 'falta', it.q - v_res); end if;
  end loop;
  update public.pedidos set estado = 'confirmado', confirmado_em = now(), atualizado_em = now() where id = p_pedido;
  insert into public.pedidos_historico (pedido_id, acao, detalhe, usuario) values (p_pedido, 'confirmado', jsonb_build_object('faltas', faltas), p_usuario);
  return jsonb_build_object('estado', 'confirmado', 'faltas', faltas);
end $$;

-- Tenta completar reservas de um pedido confirmado (depois de uma entrada de estoque do mesmo mundo).
create or replace function public.pedido_reservar(p_pedido uuid, p_usuario uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare v public.pedidos; it record; s record; v_ja numeric; v_res numeric; faltas jsonb := '[]'; v_teste boolean;
begin
  select * into v from public.pedidos where id = p_pedido for update;
  if v.estado <> 'confirmado' then raise exception 'pedido nao esta confirmado'; end if;
  v_teste := public.pedido_de_teste(p_pedido);
  for it in select item_id, sum(quantidade) q, min(nome) nome from public.pedido_itens where pedido_id = p_pedido and tipo = 'produto' and item_id is not null group by item_id loop
    perform pg_advisory_xact_lock(hashtext('estoque:' || it.item_id));
    v_ja := public.reservado_pedido(p_pedido, it.item_id);
    select * into s from public.saldo_item(it.item_id, v_teste);
    v_res := least(it.q - v_ja, greatest(s.fisico - s.reservado, 0));
    if v_res > 0 then
      insert into public.estoque_movimentos (item_id, tipo, quantidade, pedido_id, usuario, observacao)
      values (it.item_id, 'reserva', v_res, p_pedido, p_usuario, 'reserva complementar do pedido ' || v.numero);
    end if;
    if v_ja + greatest(v_res, 0) < it.q then faltas := faltas || jsonb_build_object('item_id', it.item_id, 'nome', it.nome, 'falta', it.q - v_ja - greatest(v_res, 0)); end if;
  end loop;
  return jsonb_build_object('faltas', faltas);
end $$;

-- Entrega: baixa o estoque dos produtos (libera a reserva e registra a saida). Exige saldo fisico do mundo do pedido.
create or replace function public.pedido_entregar(p_pedido uuid, p_usuario uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare v public.pedidos; it record; s record; v_ja numeric; v_teste boolean;
begin
  select * into v from public.pedidos where id = p_pedido for update;
  if v.estado <> 'confirmado' then raise exception 'so pedidos confirmados podem ser entregues (estado atual: %)', v.estado; end if;
  v_teste := public.pedido_de_teste(p_pedido);
  for it in select item_id, sum(quantidade) q, min(nome) nome from public.pedido_itens where pedido_id = p_pedido and tipo = 'produto' and item_id is not null group by item_id loop
    perform pg_advisory_xact_lock(hashtext('estoque:' || it.item_id));
    v_ja := public.reservado_pedido(p_pedido, it.item_id);
    select * into s from public.saldo_item(it.item_id, v_teste);
    if s.fisico - (s.reservado - v_ja) < it.q then
      raise exception 'estoque insuficiente para entregar %: precisa %, disponivel %', it.nome, it.q, s.fisico - (s.reservado - v_ja);
    end if;
    if v_ja > 0 then
      insert into public.estoque_movimentos (item_id, tipo, quantidade, pedido_id, usuario, observacao) values (it.item_id, 'liberacao', v_ja, p_pedido, p_usuario, 'baixa do pedido ' || v.numero);
    end if;
    insert into public.estoque_movimentos (item_id, tipo, quantidade, pedido_id, usuario, observacao) values (it.item_id, 'saida', it.q, p_pedido, p_usuario, 'entrega do pedido ' || v.numero);
  end loop;
  update public.pedidos set estado = 'entregue', entregue_em = now(), atualizado_em = now() where id = p_pedido;
  insert into public.pedidos_historico (pedido_id, acao, usuario) values (p_pedido, 'entregue', p_usuario);
  return jsonb_build_object('estado', 'entregue');
end $$;

-- Saldos do mundo dos robos: mesma conta da view estoque_saldos (20261223005000), so com os movimentos dos usuarios_teste().
create or replace view public.estoque_saldos_teste with (security_invoker = true) as
with base as (
  select item_id, tipo, quantidade, custo_unit, criado_em, id,
    (tipo = 'entrada' or (tipo = 'ajuste' and quantidade > 0)) and custo_unit is not null as conta_custo
  from public.estoque_movimentos
  where usuario in (select public.usuarios_teste())),
m as (
  select base.*,
    sum(case tipo when 'entrada' then quantidade when 'saida' then -quantidade when 'ajuste' then quantidade else 0 end)
      over (partition by item_id order by criado_em, id rows between unbounded preceding and current row) as saldo_apos
  from base),
m2 as (
  select m.*, coalesce(count(*) filter (where saldo_apos <= 0) over (partition by item_id order by criado_em, id rows between unbounded preceding and 1 preceding), 0) as ciclo
  from m),
m3 as (select m2.*, max(ciclo) over (partition by item_id) as ultimo_ciclo from m2)
select item_id,
  sum(case tipo when 'entrada' then quantidade when 'saida' then -quantidade when 'ajuste' then quantidade else 0 end) as fisico,
  sum(case tipo when 'reserva' then quantidade when 'liberacao' then -quantidade else 0 end) as reservado,
  coalesce(
    round(sum(case when conta_custo and ciclo = ultimo_ciclo then quantidade * custo_unit else 0 end)
          / nullif(sum(case when conta_custo and ciclo = ultimo_ciclo then quantidade else 0 end), 0), 2),
    round(sum(case when conta_custo then quantidade * custo_unit else 0 end)
          / nullif(sum(case when conta_custo then quantidade else 0 end), 0), 2)) as custo_medio,
  max(criado_em) as ultimo_movimento
from m3 group by item_id;
revoke all on public.estoque_saldos_teste from anon, authenticated;

revoke execute on function public.saldo_item(text, boolean) from public, anon, authenticated;
revoke execute on function public.pedido_de_teste(uuid) from public, anon, authenticated;
revoke execute on function public.pedido_confirmar(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.pedido_reservar(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.pedido_entregar(uuid, uuid) from public, anon, authenticated;
