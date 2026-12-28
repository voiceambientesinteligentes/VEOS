-- CONTA FIXA NO ULTIMO DIA DO MES (28/12/2026). O Fernando pediu "todo ultimo dia do mes" e o VEOS so aceitava 1 a 28.
-- Agora vale 1 a 31: nos meses mais curtos a conta cai no ultimo dia (31 = sempre o ultimo dia). Reativar uma conta fixa traz de
-- volta as contas futuras que a desativacao tinha cancelado (antes ela voltava "ativa" sem nenhuma conta nos meses seguintes).
-- Reversivel: reaplicar recorrentes_gerar e recorrente_salvar de 20261005110000_financeiro_caixa_real.sql e a regra 1 a 28.
alter table public.contas_recorrentes drop constraint if exists contas_recorrentes_dia_vencimento_check;
alter table public.contas_recorrentes add constraint contas_recorrentes_dia_vencimento_check check (dia_vencimento between 1 and 31);

/** Vencimento da recorrente no mes: o dia pedido ou, no mes mais curto, o ultimo dia. */
create function public.recorrente_vencimento(p_mes date, p_dia integer) returns date language sql immutable set search_path = '' as $$
  select least(date_trunc('month', p_mes)::date + (p_dia - 1), (date_trunc('month', p_mes) + interval '1 month - 1 day')::date)
$$;
revoke execute on function public.recorrente_vencimento(date, integer) from public, anon, authenticated;
grant execute on function public.recorrente_vencimento(date, integer) to service_role;

/** Gera as contas a pagar das recorrentes ate o mes de p_ate (idempotente: chave rec:<id>:<AAAA-MM>). */
create or replace function public.recorrentes_gerar(p_ate date) returns jsonb language plpgsql set search_path = '' as $$
declare r public.contas_recorrentes; m date; v_fim date; n integer := 0; v_ja integer; k text; v_id uuid;
begin
  for r in select * from public.contas_recorrentes where ativa loop
    m := greatest(date_trunc('month', r.inicio)::date, date_trunc('month', current_date)::date);
    v_fim := date_trunc('month', p_ate)::date;
    if r.parcelas is not null then v_fim := least(v_fim, (date_trunc('month', r.inicio) + make_interval(months => r.parcelas - 1))::date); end if;
    while m <= v_fim loop
      k := 'rec:' || r.id || ':' || to_char(m, 'YYYY-MM');
      select count(*) into v_ja from public.contas_pagar where chave = k;
      if v_ja = 0 then
        insert into public.contas_pagar (chave, descricao, fornecedor, categoria, vencimento, valor, criado_por, plano_conta, recorrente_id, competencia)
        values (k, r.descricao, r.fornecedor, public.categoria_do_plano(r.plano_conta), public.recorrente_vencimento(m, r.dia_vencimento), r.valor, r.criado_por, r.plano_conta, r.id, to_char(m, 'YYYY-MM'))
        returning id into v_id;
        insert into public.compras_historico (conta_id, acao, detalhe, usuario) values (v_id, 'conta_criada', jsonb_build_object('recorrente', r.id, 'competencia', to_char(m, 'YYYY-MM')), r.criado_por);
        n := n + 1;
      end if;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
  return jsonb_build_object('geradas', n);
end $$;

/** Salva (cria ou altera) uma recorrente. Alterar valor/dia vale para os meses ainda nao gerados. */
create or replace function public.recorrente_salvar(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; antes public.contas_recorrentes;
begin
  if v_id is null then
    insert into public.contas_recorrentes (descricao, fornecedor, plano_conta, valor, dia_vencimento, inicio, parcelas, origem, criado_por)
    values (trim(p ->> 'descricao'), coalesce(nullif(trim(p ->> 'fornecedor'), ''), trim(p ->> 'descricao')), p ->> 'plano_conta', (p ->> 'valor')::numeric, (p ->> 'dia_vencimento')::int,
            date_trunc('month', coalesce((p ->> 'inicio')::date, current_date))::date, nullif(p ->> 'parcelas', '')::int, coalesce(p ->> 'origem', 'manual'), (p ->> 'usuario')::uuid)
    returning id into v_id;
    insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('recorrente:' || v_id, 'criada', p - 'usuario', (p ->> 'usuario')::uuid);
  else
    select * into antes from public.contas_recorrentes where id = v_id for update;
    if antes.id is null then raise exception 'recorrente inexistente'; end if;
    update public.contas_recorrentes set
      descricao = coalesce(nullif(trim(p ->> 'descricao'), ''), descricao), fornecedor = coalesce(nullif(trim(p ->> 'fornecedor'), ''), fornecedor),
      plano_conta = coalesce(p ->> 'plano_conta', plano_conta), valor = coalesce((p ->> 'valor')::numeric, valor),
      dia_vencimento = coalesce((p ->> 'dia_vencimento')::int, dia_vencimento), ativa = coalesce((p ->> 'ativa')::boolean, ativa),
      parcelas = case when p ? 'parcelas' then nullif(p ->> 'parcelas', '')::int else parcelas end
    where id = v_id;
    insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('recorrente:' || v_id, 'alterada', jsonb_build_object('antes', to_jsonb(antes), 'mudanca', p - 'usuario'), (p ->> 'usuario')::uuid);
    -- reativada: as contas futuras que a desativacao cancelou voltam (as canceladas a mao, com outro motivo, ficam como estao)
    if (p ->> 'ativa') = 'true' and not antes.ativa then
      update public.contas_pagar set estado = 'aberta', motivo_cancelamento = null
      where recorrente_id = v_id and estado = 'cancelada' and motivo_cancelamento = 'recorrente desativada' and vencimento > current_date;
    end if;
    -- contas futuras ainda abertas acompanham a alteracao (as passadas e pagas ficam como estao)
    update public.contas_pagar c set valor = r.valor, descricao = r.descricao, fornecedor = r.fornecedor, plano_conta = r.plano_conta,
      vencimento = public.recorrente_vencimento(c.vencimento, r.dia_vencimento)
    from public.contas_recorrentes r
    where c.recorrente_id = r.id and r.id = v_id and c.estado = 'aberta' and c.vencimento > current_date;
    if (p ->> 'ativa') = 'false' then
      update public.contas_pagar set estado = 'cancelada', motivo_cancelamento = 'recorrente desativada'
      where recorrente_id = v_id and estado = 'aberta' and vencimento > current_date;
    end if;
  end if;
  perform public.recorrentes_gerar((current_date + interval '100 days')::date);
  return jsonb_build_object('id', v_id);
end $$;
