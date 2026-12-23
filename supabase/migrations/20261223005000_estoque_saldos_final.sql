-- ESTOQUE (23/12/2026): view estoque_saldos final, juntando as correcoes da varredura por setor.
-- (1) custo medio = media ponderada das entradas desde a ultima vez que o saldo fisico chegou a zero (ciclo atual); sem entrada
--     com custo no ciclo atual, vale a media historica.
-- (2) entra no custo medio tambem o AJUSTE POSITIVO com custo (inventario inicial em lote, POST fluxo/estoque/lote).
-- (3) movimentos feitos pelos robos de teste (@veos-teste.invalid) ficam fora do saldo e do custo reais.
-- Mesmas colunas de antes (item_id, fisico, reservado, custo_medio, ultimo_movimento) e security_invoker.
create or replace view public.estoque_saldos with (security_invoker = true) as
with base as (
  select item_id, tipo, quantidade, custo_unit, criado_em, id,
    (tipo = 'entrada' or (tipo = 'ajuste' and quantidade > 0)) and custo_unit is not null as conta_custo
  from public.estoque_movimentos
  where usuario is null or usuario not in (select public.usuarios_teste())),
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
revoke all on public.estoque_saldos from anon, authenticated;
