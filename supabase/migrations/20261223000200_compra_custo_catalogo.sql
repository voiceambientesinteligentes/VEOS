-- RECEBIMENTO DA COMPRA ATUALIZA O CATALOGO (varredura de 22/12/2026, falta F11) e CUSTO MEDIO DO ESTOQUE POR CICLO (bug 37).
-- (1) compra_receber: alem da entrada no estoque, cada item recebido que existe no catalogo do VEOS (produtos, pelo item do Zoho
--     ligado ou pelo codigo PRD-xxxx) grava o custo pago como custo_ultimo/custo_data pela produto_preco (historico de preco com o
--     motivo 'Recebimento COM-xxxxx') e uma linha em produto_compras_origem (pedido = numero da compra). Compra de robo de teste nao
--     mexe no catalogo real. Mesma assinatura e mesmo retorno.
-- (2) estoque_saldos.custo_medio: media ponderada das entradas desde a ultima vez que o saldo fisico chegou a zero (antes: todas as
--     entradas da historia). Sem entrada com custo no ciclo atual, cai na media historica (comportamento antigo). Mesmas colunas.
-- Reversivel: reaplicar compra_receber de 20261001170000_compras_contas_pagar.sql e a view de 20260930210000_fluxo_vivo.sql.

create or replace function public.compra_receber(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare c public.compras; i jsonb; it public.compra_itens; v_q numeric; recebidos text[] := '{}'; v_prod uuid; v_robo boolean;
begin
  select * into c from public.compras where id = (p ->> 'compra_id')::uuid for update;
  if c.id is null then raise exception 'compra inexistente'; end if;
  if c.estado in ('recebida', 'cancelada') then raise exception 'compra % esta %', c.numero, c.estado; end if;
  if exists (select 1 from public.estoque_movimentos where chave like (p ->> 'chave') || ':%') then return jsonb_build_object('repetido', true, 'itens', '[]'::jsonb); end if;
  v_robo := c.criado_por in (select public.usuarios_teste());
  for i in select * from jsonb_array_elements(coalesce(p -> 'itens', '[]')) loop
    v_q := (i ->> 'quantidade')::numeric;
    if v_q is null or v_q <= 0 then continue; end if;
    select * into it from public.compra_itens where compra_id = c.id and ordem = (i ->> 'ordem')::int for update;
    if it.id is null then raise exception 'item % nao pertence a compra', i ->> 'ordem'; end if;
    if it.recebido + v_q > it.quantidade then raise exception 'item %: recebendo % mas faltam so %', it.nome, v_q, it.quantidade - it.recebido; end if;
    update public.compra_itens set recebido = recebido + v_q where id = it.id;
    insert into public.estoque_movimentos (item_id, tipo, quantidade, custo_unit, observacao, usuario, chave, compra_id)
    values (it.item_id, 'entrada', v_q, it.custo_unit, 'Recebimento ' || c.numero, (p ->> 'usuario')::uuid, (p ->> 'chave') || ':' || it.ordem, c.id);
    recebidos := recebidos || it.item_id;
    -- custo do catalogo do VEOS (so compra real e custo maior que zero)
    if not v_robo and it.custo_unit > 0 then
      for v_prod in select pr.id from public.produtos pr
                    where (pr.zoho_item_id = it.item_id or pr.codigo = it.item_id) and pr.situacao <> 'excluido' loop
        perform public.produto_preco(v_prod, 'custo_ultimo', it.custo_unit, 'Recebimento ' || c.numero, (p ->> 'usuario')::uuid);
        update public.produtos set custo_data = current_date where id = v_prod and custo_ultimo = it.custo_unit; -- mesmo custo: renova a data
        insert into public.produto_compras_origem as pco (produto_id, sku_interno, pedido, data, status, loja, nome_fornecedor, variante, preco_unit, quantidade, total_pedido, classificacao)
        values (v_prod, (select pr.codigo from public.produtos pr where pr.id = v_prod), c.numero, current_date, 'recebido', c.fornecedor_nome, c.fornecedor_nome, 'item ' || it.ordem, it.custo_unit, v_q, c.valor_total, 'compra VEOS')
        on conflict (pedido, sku_interno, variante) do update
          set quantidade = coalesce(pco.quantidade, 0) + excluded.quantidade, data = excluded.data, status = excluded.status;
      end loop;
    end if;
  end loop;
  if cardinality(recebidos) = 0 then raise exception 'informe a quantidade recebida de ao menos um item'; end if;
  update public.compras set estado = case when exists (select 1 from public.compra_itens where compra_id = c.id and recebido < quantidade) then 'parcial' else 'recebida' end,
    recebida_em = case when exists (select 1 from public.compra_itens where compra_id = c.id and recebido < quantidade) then null else now() end, atualizado_em = now() where id = c.id;
  insert into public.compras_historico (compra_id, acao, detalhe, usuario) values (c.id, 'recebimento', jsonb_build_object('itens', p -> 'itens'), (p ->> 'usuario')::uuid);
  return jsonb_build_object('repetido', false, 'itens', to_jsonb(recebidos), 'estado', (select estado from public.compras where id = c.id));
end $$;
revoke execute on function public.compra_receber(jsonb) from public, anon, authenticated;

-- Custo medio por ciclo: "ciclo" = quantas vezes o saldo fisico ja tinha chegado a zero (ou abaixo) antes do movimento.
create or replace view public.estoque_saldos with (security_invoker = true) as
with m as (
  select item_id, tipo, quantidade, custo_unit, criado_em, id,
    sum(case tipo when 'entrada' then quantidade when 'saida' then -quantidade when 'ajuste' then quantidade else 0 end)
      over (partition by item_id order by criado_em, id rows between unbounded preceding and current row) as saldo_apos
  from public.estoque_movimentos),
m2 as (
  select m.*, coalesce(count(*) filter (where saldo_apos <= 0) over (partition by item_id order by criado_em, id rows between unbounded preceding and 1 preceding), 0) as ciclo
  from m),
m3 as (select m2.*, max(ciclo) over (partition by item_id) as ultimo_ciclo from m2)
select item_id,
  sum(case tipo when 'entrada' then quantidade when 'saida' then -quantidade when 'ajuste' then quantidade else 0 end) as fisico,
  sum(case tipo when 'reserva' then quantidade when 'liberacao' then -quantidade else 0 end) as reservado,
  coalesce(
    round(sum(case when tipo = 'entrada' and custo_unit is not null and ciclo = ultimo_ciclo then quantidade * custo_unit else 0 end)
          / nullif(sum(case when tipo = 'entrada' and custo_unit is not null and ciclo = ultimo_ciclo then quantidade else 0 end), 0), 2),
    round(sum(case when tipo = 'entrada' and custo_unit is not null then quantidade * custo_unit else 0 end)
          / nullif(sum(case when tipo = 'entrada' and custo_unit is not null then quantidade else 0 end), 0), 2)) as custo_medio,
  max(criado_em) as ultimo_movimento
from m3 group by item_id;
