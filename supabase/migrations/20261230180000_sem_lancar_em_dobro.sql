-- SEM LANCAR EM DOBRO (30/12/2026, pedido do Fernando). O Muse, a IA do painel, o Claude e a tela lancam pela mesma porta: antes de gravar,
-- o banco procura o mesmo valor no mesmo vencimento (com qualquer descricao) e, quando quem lanca e uma IA, outra receita em aberto do mesmo
-- cliente. Achou: nao grava e devolve o que ja existe; so grava com repetir = true (o dono disse que e outro). A trava e uma fila: dois
-- lancamentos ao mesmo tempo entram um de cada vez.
-- venda_numero liga o recebimento avulso a venda (orcamento EST- ou ORV-) de onde o dinheiro vem: o painel deixa de contar duas vezes.
-- Aditiva. Reversivel: drop function lancamento_avulso_conferido, conta_receber_ligar; alter table contas_receber drop column venda_numero.
alter table public.contas_receber add column venda_numero text check (length(venda_numero) between 3 and 40);

create function public.lancamento_avulso_conferido(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare u uuid := (p ->> 'usuario')::uuid; v_teste boolean := public.eh_usuario_teste((p ->> 'usuario')::uuid); v_receita boolean := (p ->> 'natureza') = 'receita';
  v_chave text := 'avulso:' || (p ->> 'chave') || ':'; v_quem text := lower(trim(coalesce(p ->> 'pessoa', ''))); v_ja jsonb; v_cliente uuid := nullif(p ->> 'cliente_id', '')::uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('lancamento_avulso'));
  -- a mesma chamada repetida pela rede nao e lancamento em dobro: a funcao de sempre devolve o que ja gravou
  if coalesce((p ->> 'repetir')::boolean, false)
    or exists (select 1 from public.contas_receber where chave = v_chave || '1') or exists (select 1 from public.contas_pagar where chave = v_chave || '1') then
    return public.lancamento_avulso_criar(p - 'repetir' - 'perguntar');
  end if;
  if v_receita then
    select jsonb_build_object('motivo', 'mesmo_valor_e_dia', 'quem', k.cliente_nome, 'descricao', k.descricao, 'vencimento', k.vencimento, 'valor', k.valor, 'estado', k.estado, 'id', k.id) into v_ja
      from public.contas_receber k join jsonb_array_elements(p -> 'linhas') l on (l ->> 'vencimento')::date = k.vencimento and (l ->> 'valor')::numeric = k.valor
      where k.estado <> 'cancelada' and public.eh_usuario_teste(k.criado_por) = v_teste order by k.vencimento limit 1;
    if v_ja is null and coalesce((p ->> 'perguntar')::boolean, false) then
      select jsonb_build_object('motivo', 'mesmo_cliente', 'quem', min(k.cliente_nome), 'quantas', count(*), 'total', sum(k.valor), 'primeiro', min(k.vencimento), 'ultimo', max(k.vencimento)) into v_ja
        from public.contas_receber k where k.estado = 'aberta' and public.eh_usuario_teste(k.criado_por) = v_teste
          and (k.cliente_id = v_cliente or (length(v_quem) >= 4 and (position(v_quem in lower(k.cliente_nome || ' ' || k.descricao)) > 0 or (length(k.cliente_nome) >= 4 and position(lower(k.cliente_nome) in v_quem) > 0))))
        having count(*) > 0;
    end if;
  else
    select jsonb_build_object('motivo', 'mesmo_valor_e_dia', 'quem', k.fornecedor, 'descricao', k.descricao, 'vencimento', k.vencimento, 'valor', k.valor, 'estado', k.estado, 'id', k.id) into v_ja
      from public.contas_pagar k join jsonb_array_elements(p -> 'linhas') l on (l ->> 'vencimento')::date = k.vencimento and (l ->> 'valor')::numeric = k.valor
      where k.estado <> 'cancelada' and public.eh_usuario_teste(k.criado_por) = v_teste order by k.vencimento limit 1;
  end if;
  if v_ja is not null then return jsonb_build_object('ja_existe', v_ja); end if;
  return public.lancamento_avulso_criar(p - 'repetir' - 'perguntar');
end $$;

/** Liga (ou desliga, com null) todas as parcelas de um lancamento a venda de onde o dinheiro vem. */
create function public.conta_receber_ligar(p_conta uuid, p_venda text, p_usuario uuid) returns jsonb language plpgsql set search_path = '' as $$
declare v_grupo uuid; n integer; v_venda text := nullif(trim(coalesce(p_venda, '')), '');
begin
  select grupo into v_grupo from public.contas_receber where id = p_conta;
  if v_grupo is null then raise exception 'conta inexistente'; end if;
  update public.contas_receber set venda_numero = v_venda where grupo = v_grupo and venda_numero is distinct from v_venda;
  get diagnostics n = row_count;
  if n > 0 then insert into public.financeiro_historico (alvo, acao, detalhe, usuario) values ('receber:' || p_conta, 'ligada_a_venda', jsonb_build_object('venda', v_venda, 'grupo', v_grupo, 'parcelas', n), p_usuario); end if;
  return jsonb_build_object('venda', v_venda, 'parcelas', n);
end $$;

revoke all on function public.lancamento_avulso_conferido(jsonb), public.conta_receber_ligar(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.lancamento_avulso_conferido(jsonb), public.conta_receber_ligar(uuid, text, uuid) to service_role;
