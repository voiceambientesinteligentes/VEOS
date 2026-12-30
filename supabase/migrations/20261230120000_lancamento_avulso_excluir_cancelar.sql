-- LANCAMENTO AVULSO (despesa ou receita), EXCLUIR CONTA FIXA e CANCELAR ORCAMENTO (30/12/2026). Pedidos do Fernando na fila:
-- DEM-00067/00070 (receita ou despesa sem orcamento, com centro de custo opcional, para registrar o que ja estava em andamento),
-- DEM-00061/00062 (excluir conta fixa sem movimentacao, com motivo e registro de quem excluiu) e DEM-00068/00069 (cancelar orcamento).
-- A receita avulsa NAO e venda: entra no caixa (previsao, 13 semanas, a receber, recebido), nunca no total vendido.
-- As funcoes que ja existiam mantem assinatura e chaves. Reversivel: reaplicar as definicoes anteriores e dropar a tabela contas_receber.

create table public.contas_receber (
  id uuid primary key default gen_random_uuid(),
  chave text unique,
  grupo uuid not null,
  parcela integer not null default 1 check (parcela between 1 and 360),
  parcelas integer not null default 1 check (parcelas between 1 and 360),
  cliente_nome text not null check (length(cliente_nome) between 1 and 200),
  cliente_id uuid references public.clientes (id),
  descricao text not null check (length(descricao) between 1 and 300),
  plano_conta text not null references public.plano_contas (codigo),
  centro_custo text check (length(centro_custo) <= 80),
  observacao text check (length(observacao) <= 500),
  vencimento date not null,
  valor numeric(14, 2) not null check (valor > 0),
  estado text not null default 'aberta' check (estado in ('aberta', 'recebida', 'cancelada')),
  recebido_em date,
  valor_recebido numeric(14, 2) check (valor_recebido is null or valor_recebido > 0),
  motivo_cancelamento text,
  origem_id uuid references public.contas_receber (id),
  criado_por uuid not null,
  criado_em timestamptz not null default now()
);
create index contas_receber_vencimento on public.contas_receber (estado, vencimento);
alter table public.contas_receber enable row level security;
revoke all on public.contas_receber from anon, authenticated;
grant all on public.contas_receber to service_role;

alter table public.contas_pagar add column centro_custo text check (length(centro_custo) <= 80), add column observacao text check (length(observacao) <= 500);
alter table public.contas_recorrentes add column excluida_em timestamptz, add column excluida_por uuid, add column motivo_exclusao text;
alter table public.movimentos_bancarios add column conta_receber_id uuid references public.contas_receber (id);

/** Cria o lancamento avulso, uma linha por parcela: {natureza: despesa|receita, descricao, pessoa, cliente_id?, fornecedor_id?, plano_conta,
 *  centro_custo?, observacao?, chave, usuario, linhas: [{vencimento, valor, baixa_em?}]}. baixa_em = ja pago ou recebido nesse dia. */
create function public.lancamento_avulso_criar(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare l jsonb; n integer := 0; t integer := jsonb_array_length(coalesce(p -> 'linhas', '[]')); k text; v_id uuid; v_grupo uuid := gen_random_uuid(); u uuid := (p ->> 'usuario')::uuid;
  ids jsonb := '[]'; v_baixas integer := 0; v_desc text; v_receita boolean := (p ->> 'natureza') = 'receita'; pl public.plano_contas;
begin
  if coalesce(p ->> 'natureza', '') not in ('despesa', 'receita') then raise exception 'diga se é despesa ou receita'; end if;
  if t < 1 or t > 120 then raise exception 'informe de 1 a 120 parcelas'; end if;
  select * into pl from public.plano_contas where codigo = p ->> 'plano_conta' and ativo;
  if pl.codigo is null then raise exception 'categoria inexistente'; end if;
  if pl.natureza <> 'ambas' and pl.natureza <> (case when v_receita then 'entrada' else 'saida' end) then raise exception 'a categoria % não serve para %', pl.nome, p ->> 'natureza'; end if;
  for l in select * from jsonb_array_elements(p -> 'linhas') loop
    n := n + 1; k := 'avulso:' || (p ->> 'chave') || ':' || n; v_id := null;
    v_desc := left(trim(p ->> 'descricao'), 280) || case when t > 1 then ' (' || n || '/' || t || ')' else '' end;
    if v_receita then
      select id into v_id from public.contas_receber where chave = k;
      if v_id is not null then return jsonb_build_object('id', v_id, 'repetido', true); end if;
      insert into public.contas_receber (chave, grupo, parcela, parcelas, cliente_nome, cliente_id, descricao, plano_conta, centro_custo, observacao, vencimento, valor, criado_por)
      values (k, v_grupo, n, t, trim(p ->> 'pessoa'), nullif(p ->> 'cliente_id', '')::uuid, v_desc, pl.codigo, nullif(trim(p ->> 'centro_custo'), ''), nullif(trim(p ->> 'observacao'), ''), (l ->> 'vencimento')::date, (l ->> 'valor')::numeric, u)
      returning id into v_id;
      insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('receber:' || v_id, 'criada', (p - 'usuario' - 'chave' - 'linhas') || l, u);
      if l ->> 'baixa_em' is not null then perform public.conta_receber_receber(v_id, (l ->> 'baixa_em')::date, (l ->> 'valor')::numeric, u, null, null); v_baixas := v_baixas + 1; end if;
    else
      select id into v_id from public.contas_pagar where chave = k;
      if v_id is not null then return jsonb_build_object('id', v_id, 'repetido', true); end if;
      insert into public.contas_pagar (chave, numero, descricao, fornecedor, fornecedor_id, categoria, plano_conta, centro_custo, observacao, competencia, vencimento, valor, criado_por)
      values (k, n, v_desc, trim(p ->> 'pessoa'), nullif(p ->> 'fornecedor_id', '')::uuid, public.categoria_do_plano(pl.codigo), pl.codigo, nullif(trim(p ->> 'centro_custo'), ''), nullif(trim(p ->> 'observacao'), ''),
              to_char((l ->> 'vencimento')::date, 'YYYY-MM'), (l ->> 'vencimento')::date, (l ->> 'valor')::numeric, u)
      returning id into v_id;
      insert into public.compras_historico (conta_id, acao, detalhe, usuario) values (v_id, 'conta_criada', (p - 'usuario' - 'chave' - 'linhas') || l, u);
      if l ->> 'baixa_em' is not null then perform public.conta_pagar_pagar(v_id, (l ->> 'baixa_em')::date, (l ->> 'valor')::numeric, u, null, null); v_baixas := v_baixas + 1; end if;
    end if;
    ids := ids || to_jsonb(v_id);
  end loop;
  return jsonb_build_object('ids', ids, 'quantas', t, 'baixadas', v_baixas, 'repetido', false);
end $$;

/** Recebimento da receita avulsa. Valor diferente: quitar (desconto, juros) ou parcial (o saldo vira nova conta a receber). */
create function public.conta_receber_receber(p_conta uuid, p_data date, p_valor numeric, p_usuario uuid, p_modo text default null, p_motivo text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare k public.contas_receber; v_modo text := nullif(trim(coalesce(p_modo, '')), ''); v_motivo text := nullif(trim(coalesce(p_motivo, '')), ''); v_saldo numeric(14, 2); v_nova uuid;
begin
  select * into k from public.contas_receber where id = p_conta for update;
  if k.id is null then raise exception 'conta inexistente'; end if;
  if k.estado = 'recebida' then
    if k.recebido_em = p_data and k.valor_recebido = p_valor then return jsonb_build_object('estado', 'recebida', 'repetido', true); end if;
    raise exception 'conta ja recebida em %: para corrigir, estorne o recebimento', to_char(k.recebido_em, 'DD/MM/YYYY');
  end if;
  if k.estado <> 'aberta' then raise exception 'conta %', k.estado; end if;
  if p_data is null then raise exception 'informe a data do recebimento'; end if;
  if p_data > public.hoje_sp() then raise exception 'data do recebimento no futuro'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'valor recebido invalido'; end if;
  if v_modo is not null and v_modo not in ('quitar', 'parcial') then raise exception 'modo invalido (quitar ou parcial)'; end if;
  if v_modo = 'parcial' and p_valor > k.valor then raise exception 'recebimento parcial precisa ser menor que o valor da conta (%)', k.valor; end if;
  if v_modo = 'parcial' and p_valor < k.valor then
    v_saldo := k.valor - p_valor;
    insert into public.contas_receber (grupo, parcela, parcelas, cliente_nome, cliente_id, descricao, plano_conta, centro_custo, observacao, vencimento, valor, origem_id, criado_por)
    values (k.grupo, k.parcela, k.parcelas, k.cliente_nome, k.cliente_id, left('Saldo · ' || k.descricao, 300), k.plano_conta, k.centro_custo, k.observacao, k.vencimento, v_saldo, k.id, k.criado_por) returning id into v_nova;
    update public.contas_receber set estado = 'recebida', recebido_em = p_data, valor = p_valor, valor_recebido = p_valor where id = k.id;
  else
    v_modo := case when p_valor <> k.valor then 'quitar' end;
    update public.contas_receber set estado = 'recebida', recebido_em = p_data, valor_recebido = p_valor where id = k.id;
  end if;
  insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('receber:' || k.id, 'recebida',
    jsonb_strip_nulls(jsonb_build_object('data', p_data, 'valor', p_valor, 'valor_conta', k.valor, 'modo', v_modo, 'motivo', v_motivo, 'saldo', v_saldo, 'conta_saldo', v_nova)), p_usuario);
  return jsonb_strip_nulls(jsonb_build_object('estado', 'recebida', 'repetido', false, 'modo', v_modo, 'saldo', v_saldo, 'conta_saldo_id', v_nova));
end $$;

create function public.conta_receber_estornar(p_conta uuid, p_usuario uuid, p_motivo text) returns jsonb language plpgsql set search_path = '' as $$
declare k public.contas_receber; s record; v_volta numeric(14, 2) := 0; v_mov uuid;
begin
  if coalesce(trim(p_motivo), '') = '' then raise exception 'informe o motivo do estorno'; end if;
  select * into k from public.contas_receber where id = p_conta for update;
  if k.id is null then raise exception 'conta inexistente'; end if;
  if k.estado <> 'recebida' then raise exception 'so conta recebida pode ser estornada'; end if;
  for s in select * from public.contas_receber where origem_id = k.id and estado <> 'cancelada' for update loop
    if s.estado = 'recebida' then raise exception 'estorne antes o saldo desta conta, que ja foi recebido'; end if;
    update public.contas_receber set estado = 'cancelada', motivo_cancelamento = 'saldo devolvido à conta de origem (estorno)' where id = s.id;
    v_volta := v_volta + s.valor;
  end loop;
  update public.contas_receber set estado = 'aberta', recebido_em = null, valor_recebido = null, valor = valor + v_volta where id = k.id;
  update public.movimentos_bancarios set conta_receber_id = null where conta_receber_id = k.id returning id into v_mov;
  insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('receber:' || k.id, 'estornada',
    jsonb_strip_nulls(jsonb_build_object('valor_estornado', k.valor_recebido, 'data', k.recebido_em, 'motivo', trim(p_motivo), 'saldo_devolvido', nullif(v_volta, 0), 'movimento', v_mov)), p_usuario);
  return jsonb_build_object('estado', 'aberta', 'conciliacao_desfeita', v_mov is not null);
end $$;

create function public.conta_receber_cancelar(p_conta uuid, p_usuario uuid, p_motivo text) returns jsonb language plpgsql set search_path = '' as $$
declare k public.contas_receber;
begin
  if coalesce(trim(p_motivo), '') = '' then raise exception 'informe o motivo do cancelamento'; end if;
  select * into k from public.contas_receber where id = p_conta for update;
  if k.id is null then raise exception 'conta inexistente'; end if;
  if k.estado <> 'aberta' then raise exception 'so conta aberta pode ser cancelada'; end if;
  update public.contas_receber set estado = 'cancelada', motivo_cancelamento = left(trim(p_motivo), 500) where id = k.id;
  insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('receber:' || k.id, 'cancelada', jsonb_build_object('motivo', trim(p_motivo), 'conta', to_jsonb(k)), p_usuario);
  return jsonb_build_object('estado', 'cancelada');
end $$;

/** Exclui a conta fixa SEM movimentacao (nenhuma conta paga nem conciliada). Sai das telas; os dados, o motivo e quem excluiu ficam no historico. */
create function public.recorrente_excluir(p_id uuid, p_usuario uuid, p_motivo text) returns jsonb language plpgsql set search_path = '' as $$
declare r public.contas_recorrentes; v_pagas integer; v_abertas integer;
begin
  if length(coalesce(trim(p_motivo), '')) < 3 then raise exception 'informe o motivo da exclusão'; end if;
  select * into r from public.contas_recorrentes where id = p_id for update;
  if r.id is null or r.excluida_em is not null then raise exception 'conta fixa inexistente'; end if;
  select count(*) into v_pagas from public.contas_pagar c where c.recorrente_id = r.id and (c.estado = 'paga' or exists (select 1 from public.movimentos_bancarios m where m.conta_pagar_id = c.id));
  if v_pagas > 0 then raise exception 'esta conta já tem % pagamento(s): não pode ser excluída, só desativada', v_pagas; end if;
  update public.contas_pagar set estado = 'cancelada', motivo_cancelamento = left('conta fixa excluída: ' || trim(p_motivo), 500) where recorrente_id = r.id and estado = 'aberta';
  get diagnostics v_abertas = row_count;
  update public.contas_recorrentes set ativa = false, excluida_em = now(), excluida_por = p_usuario, motivo_exclusao = left(trim(p_motivo), 500) where id = r.id;
  insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('recorrente:' || r.id, 'excluida', jsonb_build_object('motivo', trim(p_motivo), 'lancamento', to_jsonb(r), 'contas_canceladas', v_abertas), p_usuario);
  return jsonb_build_object('ok', true, 'descricao', r.descricao, 'contas_canceladas', v_abertas);
end $$;


-- conta fixa excluida nao volta, e a troca de categoria chega nas contas em aberto
CREATE OR REPLACE FUNCTION public.recorrente_salvar(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    if antes.id is null or antes.excluida_em is not null then raise exception 'recorrente inexistente'; end if;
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
    update public.contas_pagar c set valor = r.valor, descricao = r.descricao, fornecedor = r.fornecedor, plano_conta = r.plano_conta, categoria = public.categoria_do_plano(r.plano_conta),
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
end $function$;

-- receita avulsa na previsao de caixa
CREATE OR REPLACE FUNCTION public.caixa_previsao(p_de date, p_ate date, p_teste boolean)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with ids as (select u from public.usuarios_teste() u),
  meses as (select to_char(m, 'YYYY-MM') mes from generate_series(date_trunc('month', p_de), date_trunc('month', p_ate), interval '1 month') m),
  ent as (select x.vencimento, x.valor, x.estado, x.recebido_em, x.valor_recebido from public.parcelas x join public.pedidos p on p.id = x.pedido_id
          where p.estado <> 'cancelado' and x.estado <> 'cancelada' and (p.criado_por in (select u from ids)) = p_teste
          union all select r.vencimento, r.valor, r.estado, r.recebido_em, r.valor_recebido from public.contas_receber r where r.estado <> 'cancelada' and (r.criado_por in (select u from ids)) = p_teste),
  sai as (select * from public.contas_pagar k where k.estado <> 'cancelada' and (k.criado_por in (select u from ids)) = p_teste)
  select jsonb_build_object(
    'meses', (select jsonb_agg(jsonb_build_object('mes', m.mes,
        'entradas_previstas', (select coalesce(sum(valor), 0) from ent where estado = 'aberta' and to_char(vencimento, 'YYYY-MM') = m.mes),
        'entradas_realizadas', (select coalesce(sum(coalesce(valor_recebido, valor)), 0) from ent where estado = 'recebida' and to_char(recebido_em, 'YYYY-MM') = m.mes),
        'saidas_previstas', (select coalesce(sum(valor), 0) from sai where estado = 'aberta' and to_char(vencimento, 'YYYY-MM') = m.mes),
        'saidas_realizadas', (select coalesce(sum(coalesce(valor_pago, valor)), 0) from sai where estado = 'paga' and to_char(pago_em, 'YYYY-MM') = m.mes)) order by m.mes) from meses m),
    'entradas_vencidas', (select coalesce(sum(valor), 0) from ent where estado = 'aberta' and vencimento < current_date),
    'saidas_vencidas', (select coalesce(sum(valor), 0) from sai where estado = 'aberta' and vencimento < current_date))
$function$;

-- painel: caixa com a receita avulsa; orcamento cancelado nao conta
CREATE OR REPLACE FUNCTION public.painel_periodo(p_de date, p_ate date, p_agora timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare v_hoje date := (p_agora at time zone 'America/Sao_Paulo')::date; r jsonb;
begin
  if p_de is null or p_ate is null or p_ate < p_de then raise exception 'periodo invalido'; end if;
  with meses as (select to_char(m, 'YYYY-MM') as mes from generate_series(date_trunc('month', p_de)::timestamp, date_trunc('month', p_ate)::timestamp, interval '1 month') m),
  ids as (select u from public.usuarios_teste() u),
  ped as (select * from public.pedidos p where p.criado_por not in (select u from ids)),
  zoho as (select zoho_id, (dados ->> 'date')::date as dia, (dados ->> 'total')::numeric as total, dados ->> 'status' as status,
                  case when jsonb_typeof(dados -> 'line_items') = 'array' then dados -> 'line_items' else '[]'::jsonb end as itens
           from public.zoho_registros where produto = 'books' and modulo = 'estimates' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
             and dados ->> 'date' between to_char(p_de, 'YYYY-MM-DD') and to_char(p_ate, 'YYYY-MM-DD')),
  veos as (select o.id, (coalesce(case when o.estado in ('aceito', 'recusado') then o.decidido_em end, o.criado_em) at time zone 'America/Sao_Paulo')::date as dia, o.valor_total as total,
                  case o.estado when 'aceito' then 'accepted' when 'recusado' then 'declined' when 'enviado' then 'sent' when 'expirado' then 'expired' else 'draft' end as status
           from public.comercial_orcamentos o where o.estado not in ('substituido', 'cancelado') and o.criado_por not in (select u from ids)),
  -- custo de cada venda: no Zoho, compra de R$ 1 ou menos e o marcador de "sem custo" (servicos), nao um custo
  linhas as (
    select 'z' || z.zoho_id as orc, coalesce((l ->> 'item_total')::numeric, 0) as venda,
           case when i.dados ->> 'purchase_rate' ~ '^\d+(\.\d+)?$' and (i.dados ->> 'purchase_rate')::numeric > 1 then (i.dados ->> 'purchase_rate')::numeric * coalesce((l ->> 'quantity')::numeric, 0) end as custo
      from zoho z cross join lateral jsonb_array_elements(z.itens) l
      left join public.zoho_registros i on i.produto = 'books' and i.modulo = 'items' and i.zoho_id = l ->> 'item_id'
     where z.status in ('accepted', 'invoiced')
    union all
    select 'v' || v.id, it.quantidade * it.preco_unit, it.quantidade * it.custo_unit
      from veos v join public.comercial_orcamento_itens it on it.orcamento_id = v.id where v.status = 'accepted' and v.dia between p_de and p_ate),
  custos as (select orc, sum(venda) as linhas, coalesce(sum(venda) filter (where custo is not null), 0) as com_custo, coalesce(sum(custo), 0) as custo from linhas group by orc),
  est as (select 'z' || zoho_id as orc, to_char(dia, 'YYYY-MM') as mes, total, status, status in ('accepted', 'invoiced') as venda from zoho
          union all select 'v' || id, to_char(dia, 'YYYY-MM'), total, status, status = 'accepted' from veos where dia between p_de and p_ate),
  -- o desconto do orcamento vale para todas as linhas: a parte com custo recebe a mesma proporcao do total negociado
  vendas as (select e.mes, e.total, case when c.linhas > 0 then e.total * c.com_custo / c.linhas else 0 end as com_custo, case when c.linhas > 0 then c.custo else 0 end as custo
             from est e left join custos c on c.orc = e.orc where e.venda),
  inv as (select to_char((dados ->> 'date')::date, 'YYYY-MM') as mes, (dados ->> 'total')::numeric as total
          from public.zoho_registros where produto = 'books' and modulo = 'invoices' and not excluido and dados ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
            and dados ->> 'date' between to_char(p_de, 'YYYY-MM-DD') and to_char(p_ate, 'YYYY-MM-DD') and coalesce(dados ->> 'status', '') not in ('void', 'draft')),
  nf as (select to_char(n.emitida_em, 'YYYY-MM') as mes, n.valor from public.notas_fiscais n join ped p on p.id = n.pedido_id
          where p.estado <> 'cancelado' and n.emitida_em::date between p_de and p_ate),
  par as (select x.vencimento, x.valor, x.estado, x.recebido_em, x.valor_recebido from public.parcelas x join ped p on p.id = x.pedido_id where p.estado <> 'cancelado' and x.estado <> 'cancelada'
          union all select r.vencimento, r.valor, r.estado, r.recebido_em, r.valor_recebido from public.contas_receber r where r.estado <> 'cancelada' and r.criado_por not in (select u from ids)),
  -- periodo em aberto (termina hoje ou depois): o previsto vai ate o fim do ultimo mes
  prev as (select * from par where vencimento >= p_de and (vencimento <= p_ate or p_ate >= v_hoje)),
  rec as (select * from par where estado = 'recebida' and recebido_em::date between p_de and p_ate)
  select jsonb_build_object(
    'de', p_de, 'ate', p_ate,
    'meses', (select jsonb_agg(jsonb_build_object(
        'mes', m.mes,
        'vendas_qtd', (select count(*) from vendas where vendas.mes = m.mes),
        'vendas_total', (select sum(total) from vendas where vendas.mes = m.mes),
        'venda_com_custo', (select round(sum(com_custo), 2) from vendas where vendas.mes = m.mes),
        'custo_estimado', (select round(sum(custo), 2) from vendas where vendas.mes = m.mes),
        'nf_total', (select sum(valor) from nf where nf.mes = m.mes),
        'faturas_zoho_total', (select sum(total) from inv where inv.mes = m.mes),
        'caixa_previsto', (select sum(valor) from prev where to_char(vencimento, 'YYYY-MM') = m.mes),
        'caixa_recebido', (select sum(coalesce(valor_recebido, valor)) from rec where to_char(recebido_em, 'YYYY-MM') = m.mes)
      ) order by m.mes) from meses m),
    'tem_faturas_zoho', exists (select 1 from inv),
    'tem_nf', exists (select 1 from nf),
    'tem_parcelas', exists (select 1 from prev) or exists (select 1 from rec),
    'pedidos', (select jsonb_build_object('qtd', count(*), 'valor', sum(valor_total), 'custo', sum(custo_total) filter (where custo_total is not null),
        'qtd_com_custo', count(*) filter (where custo_total is not null),
        'margem_bruta_orcada_pct', case when sum(valor_total) filter (where custo_total is not null) > 0
          then round(100 * (sum(valor_total) filter (where custo_total is not null) - sum(custo_total) filter (where custo_total is not null)) / sum(valor_total) filter (where custo_total is not null), 2) end,
        'por_estado', (select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb) from (select estado, count(*) n from ped group by estado) e))
      from ped where estado <> 'cancelado' and (criado_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate),
    -- posicao de HOJE (nao do periodo): parcelas em aberto
    'a_receber', (select jsonb_build_object('aberto', sum(valor) filter (where estado = 'aberta'), 'vencido', sum(valor) filter (where estado = 'aberta' and vencimento < v_hoje)) from par),
    'orcamentos', (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'qtd', n, 'total', t) order by n desc), '[]'::jsonb)
      from (select status, count(*) n, sum(total) t from est group by status) s),
    'funil_crm', '[]'::jsonb,
    'alertas', (select coalesce(jsonb_agg(jsonb_build_object('setor', setor_id, 'severidade', severidade, 'qtd', n) order by setor_id, severidade desc), '[]'::jsonb)
      from (select a.setor_id, a.severidade, count(*) n from public.alertas a where a.estado = 'ativo' and not public.alerta_eh_teste(a.chave, a.registro_id) group by 1, 2) a)
  ) into r;
  return r;
end $function$;

-- conciliacao com o extrato
CREATE OR REPLACE FUNCTION public.movimento_conciliar(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare m public.movimentos_bancarios; v_alvo uuid := nullif(p ->> 'alvo_id', '')::uuid; v_tipo text := p ->> 'tipo'; u uuid := (p ->> 'usuario')::uuid;
  x public.parcelas; k public.contas_pagar; r public.contas_receber; o public.movimentos_bancarios;
begin
  select * into m from public.movimentos_bancarios where id = (p ->> 'movimento_id')::uuid for update;
  if m.id is null then raise exception 'lancamento inexistente'; end if;
  if v_tipo = 'parcela' then
    if m.valor <= 0 then raise exception 'so entrada liquida parcela de cliente'; end if;
    if m.parcela_id is not null or m.conta_receber_id is not null then raise exception 'lancamento ja conciliado'; end if;
    select * into x from public.parcelas where id = v_alvo for update;
    if x.id is null then raise exception 'parcela inexistente'; end if;
    if x.estado = 'aberta' then perform public.parcela_receber(x.id, m.data, m.valor, u, 'quitar', 'conciliado com o extrato bancário (valor do banco)');
    elsif x.estado <> 'recebida' then raise exception 'parcela %', x.estado; end if;
    update public.movimentos_bancarios set parcela_id = x.id, categoria = coalesce(categoria, '1.1'), classificado_por = 'conciliacao', classificado_em = now() where id = m.id;
  elsif v_tipo = 'conta_receber' then
    if m.valor <= 0 then raise exception 'so entrada liquida conta a receber'; end if;
    if m.parcela_id is not null or m.conta_receber_id is not null then raise exception 'lancamento ja conciliado'; end if;
    select * into r from public.contas_receber where id = v_alvo for update;
    if r.id is null then raise exception 'conta inexistente'; end if;
    if r.estado = 'aberta' then perform public.conta_receber_receber(r.id, m.data, m.valor, u, 'quitar', 'conciliado com o extrato bancário (valor do banco)');
    elsif r.estado <> 'recebida' then raise exception 'conta %', r.estado; end if;
    update public.movimentos_bancarios set conta_receber_id = r.id, categoria = coalesce(categoria, r.plano_conta), classificado_por = 'conciliacao', classificado_em = now() where id = m.id;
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
    update public.movimentos_bancarios set parcela_id = null, conta_pagar_id = null, conta_receber_id = null, transferencia_de = null where id = m.id;
  else
    raise exception 'tipo de conciliacao invalido';
  end if;
  insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('movimento:' || m.id, 'conciliado', jsonb_build_object('tipo', v_tipo, 'alvo', v_alvo), u);
  return jsonb_build_object('ok', true);
end $function$;

CREATE OR REPLACE FUNCTION public.conciliacao_sugestoes()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with livres as (
    select m.* from public.movimentos_bancarios m
    where m.parcela_id is null and m.conta_receber_id is null and m.conta_pagar_id is null and m.transferencia_de is null and coalesce(m.categoria, '') <> '8.1'
  ),
  cand as (
    select m.id as movimento_id, 'parcela' as tipo, x.id as alvo_id, abs(m.data - x.vencimento) as dias,
      jsonb_build_object('pedido', p.numero, 'numero', x.numero, 'vencimento', x.vencimento, 'valor', x.valor) as alvo
    from livres m join public.parcelas x on x.estado = 'aberta' and m.valor > 0 and abs(x.valor - m.valor) < 0.01 and abs(m.data - x.vencimento) <= 10
    join public.pedidos p on p.id = x.pedido_id and p.estado <> 'cancelado'
    union all
    select m.id, 'conta_receber', r.id, abs(m.data - r.vencimento),
      jsonb_build_object('descricao', r.descricao, 'cliente', r.cliente_nome, 'vencimento', r.vencimento, 'valor', r.valor)
    from livres m join public.contas_receber r on r.estado = 'aberta' and m.valor > 0 and abs(r.valor - m.valor) < 0.01 and abs(m.data - r.vencimento) <= 10
    union all
    select m.id, 'conta_pagar', k.id, abs(m.data - k.vencimento),
      jsonb_build_object('descricao', k.descricao, 'fornecedor', k.fornecedor, 'vencimento', k.vencimento, 'valor', k.valor)
    from livres m join public.contas_pagar k on k.estado = 'aberta' and m.valor < 0 and abs(k.valor + m.valor) < 0.01 and abs(m.data - k.vencimento) <= 10
    union all
    select m.id, 'transferencia', o.id, abs(m.data - o.data),
      jsonb_build_object('conta', (select nome from public.contas_bancarias where id = o.conta_id), 'data', o.data, 'valor', o.valor)
    from livres m join livres o on o.conta_id <> m.conta_id and o.valor = -m.valor and abs(m.data - o.data) <= 3 and m.valor < 0
  )
  select coalesce(jsonb_agg(jsonb_build_object('movimento_id', c.movimento_id, 'tipo', c.tipo, 'alvo_id', c.alvo_id, 'dias', c.dias, 'alvo', c.alvo,
    'unica', (select count(*) from cand c2 where c2.movimento_id = c.movimento_id) = 1 and (select count(*) from cand c3 where c3.alvo_id = c.alvo_id) = 1) order by c.movimento_id, c.dias), '[]'::jsonb)
  from cand c
$function$;

-- ORCAMENTO CANCELADO (duplicado, lancado errado): sai das vendas e das contas de conversao, com motivo; pode ser reaberto. Nao e recusa do cliente.
alter table public.comercial_orcamentos drop constraint comercial_orcamentos_estado_check;
alter table public.comercial_orcamentos add constraint comercial_orcamentos_estado_check check (estado in ('rascunho', 'enviado', 'aceito', 'recusado', 'expirado', 'substituido', 'cancelado'));
CREATE OR REPLACE FUNCTION public.orcamento_veos_situacao(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare o public.comercial_orcamentos; v_novo text := p ->> 'estado';
begin
  select * into o from public.comercial_orcamentos where id = (p ->> 'id')::uuid for update;
  if o.id is null then raise exception 'orçamento inexistente'; end if;
  if o.estado = v_novo then return jsonb_build_object('id', o.id, 'estado', o.estado, 'repetido', true); end if;
  if o.estado in ('substituido', 'aceito', 'recusado', 'cancelado') and not (o.estado in ('recusado', 'cancelado') and v_novo = 'rascunho') and not (o.estado = 'recusado' and v_novo = 'cancelado') then
    raise exception 'orçamento % não muda de situação', o.estado;
  end if;
  if v_novo not in ('enviado', 'aceito', 'recusado', 'expirado', 'rascunho', 'cancelado') then raise exception 'situação inválida'; end if;
  if v_novo = 'aceito' and (p ->> 'pedido_id') is null then raise exception 'aceito exige o pedido'; end if;
  if v_novo = 'recusado' and coalesce(trim(p ->> 'motivo'), '') = '' then raise exception 'informe o motivo da recusa'; end if;
  if v_novo = 'cancelado' and coalesce(trim(p ->> 'motivo'), '') = '' then raise exception 'informe o motivo do cancelamento'; end if;
  update public.comercial_orcamentos set
    estado = v_novo,
    enviado_em = case when v_novo = 'enviado' then coalesce(enviado_em, now()) else enviado_em end,
    decidido_em = case when v_novo in ('aceito', 'recusado', 'cancelado') then now() when v_novo = 'rascunho' then null else decidido_em end,
    motivo_recusa = case when v_novo in ('recusado', 'cancelado') then p ->> 'motivo' when v_novo = 'rascunho' then null else motivo_recusa end,
    pedido_id = case when v_novo = 'aceito' then (p ->> 'pedido_id')::uuid else pedido_id end,
    atualizado_em = now()
  where id = o.id;
  insert into public.comercial_orcamentos_historico (orcamento_id, acao, detalhe, usuario)
  values (o.id, v_novo, jsonb_strip_nulls(jsonb_build_object('de', o.estado, 'motivo', p ->> 'motivo', 'pedido', p ->> 'pedido_id')), (p ->> 'usuario')::uuid);
  return jsonb_build_object('id', o.id, 'estado', v_novo, 'repetido', false);
end $function$;

CREATE OR REPLACE FUNCTION public.orcamento_fechar_tarefa_direcao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (new.aprovado_em is not null and old.aprovado_em is null) or (new.devolvido_em is not null and new.devolvido_em is distinct from old.devolvido_em) then
    update public.tarefas set estado = 'feita', concluida_em = now(), concluida_por = coalesce(new.aprovado_por, new.devolvido_por)
    where chave = 'orc:' || new.id::text and estado = 'aberta';
  end if;
  if new.aprovado_em is not null and old.aprovado_em is null then
    update public.tarefas set estado = 'cancelada', concluida_em = now()
    where chave = 'orc-devolvido:' || new.id::text and estado = 'aberta';
  end if;
  if new.estado is distinct from old.estado and new.estado in ('aceito', 'recusado', 'substituido', 'cancelado') then
    update public.tarefas set estado = case when new.estado = 'substituido' and chave like 'orc-devolvido:%' then 'feita' else 'cancelada' end, concluida_em = now()
    where chave in ('orc:' || new.id::text, 'orc-devolvido:' || new.id::text) and estado = 'aberta';
  end if;
  return new;
end $function$;

-- no CRM o cancelado fecha o negocio
CREATE OR REPLACE FUNCTION public.crm_espelhar_orcamento(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare o record; itens jsonb; sub numeric; st text; estagio text; prob int; ids jsonb; k_orc text; k_neg text; k_cli text; k_conta text; k_cont text;
  assin text; liga jsonb := '[]'::jsonb; reg jsonb := '[]'::jsonb; dados_neg jsonb; cli record;
begin
  select * into o from public.comercial_orcamentos where id = p_id;
  if not found or o.estado = 'substituido' or coalesce(o.resumo->>'origem','') = 'crm_veos' then return; end if;
  if o.cliente_id is not null then
    select * into cli from public.clientes where id = o.cliente_id;
    if found and coalesce(cli.origem,'') <> 'crm_veos' then perform public.crm_espelhar_cliente(o.cliente_id); end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name',nome,'description',coalesce(descricao,''),'unit',coalesce(unidade,''),'header_name',coalesce(nullif(secao,'Geral'),''),'item_id',item_id,'quantity',quantidade,'rate',preco_unit,'desconto_item',0,'imposto_item',0,'item_total',round(quantidade*preco_unit,2)) order by ordem),'[]'::jsonb),
         coalesce(sum(quantidade*preco_unit),0) into itens, sub from public.comercial_orcamento_itens where orcamento_id = p_id;
  st := case o.estado when 'rascunho' then 'rascunho' when 'enviado' then 'em revisão' when 'aceito' then 'aprovado' else 'recusado' end;
  estagio := case o.estado when 'aceito' then 'Ganho' when 'recusado' then 'Closed Lost' when 'expirado' then 'Closed Lost' when 'cancelado' then 'Closed Lost' else 'Orçamento' end;
  prob := case o.estado when 'aceito' then 100 when 'recusado' then 0 when 'expirado' then 0 when 'cancelado' then 0 else 60 end;
  assin := md5(concat_ws('|', o.numero, o.versao, o.estado, o.valor_total, o.desconto, o.cliente_nome, o.cliente_id, o.impostos, o.ajuste, o.observacao, o.validade, itens::text));
  if exists (select 1 from public.crm_ponte where veos_tipo='orcamento' and veos_id=o.serie::text and assinatura = assin and erro is null) then return; end if;
  k_orc := 'books/Orçamentos/veos:orc:' || o.serie; k_neg := 'crm/Negócios/veos:neg:' || o.serie;
  k_cli := 'books/Clientes/veos:cli:' || o.cliente_id;
  if o.cliente_id is not null then
    if cli.zoho_contact_id is not null and exists (select 1 from veos_crm.registros where origem='books' and modulo='Clientes' and chave=cli.zoho_contact_id) then k_cli := 'books/Clientes/' || cli.zoho_contact_id; end if;
  end if; k_conta := 'crm/Contas/veos:conta:' || o.cliente_id; k_cont := 'crm/Contatos/veos:contato:' || o.cliente_id;
  dados_neg := jsonb_strip_nulls(jsonb_build_object('Deal_Name', coalesce(o.cliente_nome,'Cliente') || ' - ' || o.numero, 'Stage', estagio, 'Probability', prob, 'Amount', o.valor_total::text,
    'Closing_Date', coalesce(o.validade::text,''), '_vos_tipo','negocio','_veos_orcamento',o.numero));
  if o.cliente_id is not null and cli.id is not null then
    dados_neg := dados_neg || jsonb_build_object('Account_Name', jsonb_build_object('id','veos:conta:'||o.cliente_id,'name',cli.nome), 'Contact_Name', jsonb_build_object('id','veos:contato:'||o.cliente_id,'name',coalesce(nullif(trim(cli.contato_nome),''),cli.nome)));
  end if;
  ids := public.crm_espelhar(jsonb_build_array(
    jsonb_build_object('origem','books','modulo','Orçamentos','chave','veos:orc:'||o.serie,'dados',jsonb_strip_nulls(jsonb_build_object('_vos_tipo','orcamento','customer_name',o.cliente_nome,'line_items',itens,
      'discount_amount',coalesce(o.desconto,0),'discount_total',coalesce(o.desconto,0),'tax_amount',o.impostos,'tax_total',o.impostos,'adjustment',o.ajuste,'shipping_charge',0,'date',(o.criado_em at time zone 'America/Sao_Paulo')::date,'reference_number',o.numero,'estimate_number',o.numero,'sub_total',round(sub,2),'total',o.valor_total,'status',st,
      'expiry_date',o.validade,'_veos_versao',o.versao,'_veos_estado',o.estado,'notes',o.observacao))),
    jsonb_build_object('origem','crm','modulo','Negócios','chave','veos:neg:'||o.serie,'dados',dados_neg)),
    case when o.cliente_id is not null then jsonb_build_array(
      jsonb_build_array(k_cli,k_orc,'cadastro comercial selecionado'), jsonb_build_array(k_neg,k_cont,'contato do negócio'), jsonb_build_array(k_neg,k_conta,'conta do negócio'), jsonb_build_array(k_neg,k_orc,'orçamento do negócio'))
    else jsonb_build_array(jsonb_build_array(k_neg,k_orc,'orçamento do negócio')) end);
  insert into public.crm_ponte(veos_tipo,veos_id,crm_ids,assinatura,erro,atualizado_em) values ('orcamento',o.serie::text,ids,assin,null,now())
  on conflict (veos_tipo,veos_id) do update set crm_ids=excluded.crm_ids, assinatura=excluded.assinatura, erro=null, atualizado_em=now();
end $function$;

do $$ declare f text; begin
  foreach f in array array['lancamento_avulso_criar(jsonb)', 'conta_receber_receber(uuid, date, numeric, uuid, text, text)', 'conta_receber_estornar(uuid, uuid, text)', 'conta_receber_cancelar(uuid, uuid, text)', 'recorrente_excluir(uuid, uuid, text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
