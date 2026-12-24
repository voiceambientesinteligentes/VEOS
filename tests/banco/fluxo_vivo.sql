-- Teste do fluxo vivo no banco (roda dentro de uma transacao e desfaz tudo no fim).
-- Uso: npx supabase db query --linked -f tests/banco/fluxo_vivo.sql
begin;
create temp table resultado (passo text, ok boolean, detalhe text) on commit drop;

do $$
declare
  u uuid := '00000000-0000-0000-0000-00000000aaaa';
  r jsonb; p uuid; s record; erro text; parc uuid;
begin
  -- estoque inicial: 3 unidades do item TESTE
  insert into public.estoque_movimentos (item_id, tipo, quantidade, custo_unit, usuario, observacao) values ('TESTE-ITEM-1', 'entrada', 3, 100, u, 'TESTE');
  -- pedido com 5 unidades (produto) + 1 servico, total 1000 + 500
  r := public.pedido_criar(jsonb_build_object('chave', 'TESTE-FLUXO-1', 'cliente_nome', 'Cliente TESTE', 'usuario', u,
    'itens', jsonb_build_array(
      jsonb_build_object('item_id', 'TESTE-ITEM-1', 'nome', 'Central TESTE', 'tipo', 'produto', 'quantidade', 5, 'preco_unit', 200, 'custo_unit', 100),
      jsonb_build_object('nome', 'Programação TESTE', 'tipo', 'servico', 'quantidade', 1, 'preco_unit', 500))));
  p := (r ->> 'id')::uuid;
  insert into resultado values ('criar pedido: total = soma dos itens', (select valor_total = 1500 and custo_total is null from public.pedidos where id = p), 'custo nulo porque o serviço não tem custo');
  insert into resultado values ('criar de novo com a mesma chave não duplica', (public.pedido_criar(jsonb_build_object('chave', 'TESTE-FLUXO-1', 'cliente_nome', 'x', 'usuario', u, 'itens', jsonb_build_array(jsonb_build_object('nome','x','tipo','servico','quantidade',1,'preco_unit',1)))) ->> 'repetido')::boolean, '');

  begin perform public.pedido_confirmar(p, u); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('confirmar sem parcelas é recusado', erro like '%parcelas%', erro);
  begin perform public.pedido_parcelas(p, '[{"vencimento":"2026-10-10","valor":500},{"vencimento":"2026-11-10","valor":900}]', u); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('parcelas que não somam o total são recusadas', erro like '%diferente do total%', erro);
  perform public.pedido_parcelas(p, '[{"vencimento":"2026-10-10","valor":450},{"vencimento":"2026-11-10","valor":1050}]', u);

  r := public.pedido_confirmar(p, u);
  insert into resultado values ('confirmar reserva o disponível e aponta a falta', (r -> 'faltas' -> 0 ->> 'falta')::numeric = 2, r::text);
  select * into s from public.saldo_item('TESTE-ITEM-1');
  insert into resultado values ('saldo: físico 3, reservado 3', s.fisico = 3 and s.reservado = 3, s::text);

  begin perform public.pedido_entregar(p, u); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('entregar sem estoque suficiente é recusado', erro like '%estoque insuficiente%', erro);

  insert into public.estoque_movimentos (item_id, tipo, quantidade, custo_unit, usuario) values ('TESTE-ITEM-1', 'entrada', 2, 110, u);
  r := public.pedido_reservar(p, u);
  insert into resultado values ('entrada nova completa a reserva', jsonb_array_length(r -> 'faltas') = 0, r::text);

  begin perform public.pedido_faturar(jsonb_build_object('pedido_id', p, 'tipo', 'NF-e', 'numero', '999', 'emitida_em', '2026-10-01', 'valor', 1500, 'usuario', u)); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('NF antes da entrega é recusada (pedido com produto)', erro like '%depois da entrega%', erro);

  perform public.pedido_entregar(p, u);
  select * into s from public.saldo_item('TESTE-ITEM-1');
  insert into resultado values ('entregar baixa o estoque e libera a reserva', s.fisico = 0 and s.reservado = 0, s::text);

  begin perform public.pedido_faturar(jsonb_build_object('pedido_id', p, 'tipo', 'NF-e', 'numero', '998', 'emitida_em', '2026-10-01', 'valor', 2000, 'usuario', u)); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('NF acima do valor do pedido é recusada', erro like '%acima do valor%', erro);
  perform public.pedido_faturar(jsonb_build_object('pedido_id', p, 'tipo', 'NF-e', 'numero', '997', 'emitida_em', '2026-10-01', 'valor', 1500, 'usuario', u));
  insert into resultado values ('NF do valor total fatura o pedido', (select estado = 'faturado' from public.pedidos where id = p), '');

  for parc in select id from public.parcelas where pedido_id = p order by numero loop
    perform public.parcela_receber(parc, '2026-10-10', 450, u);
    exit;
  end loop;
  insert into resultado values ('com parcela em aberto o pedido segue faturado', (select estado = 'faturado' from public.pedidos where id = p), '');
  select id into parc from public.parcelas where pedido_id = p and estado = 'aberta';
  perform public.parcela_receber(parc, '2026-11-10', 1050, u);
  insert into resultado values ('última parcela recebida conclui o pedido', (select estado = 'concluido' from public.pedidos where id = p), '');
  insert into resultado values ('histórico registra cada passo', (select count(*) >= 7 from public.pedidos_historico where pedido_id = p), (select string_agg(acao, ',' order by id) from public.pedidos_historico where pedido_id = p));

  begin delete from public.estoque_movimentos where item_id = 'TESTE-ITEM-1'; erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('movimentos de estoque não podem ser apagados', erro is not null, erro);
  select custo_medio into s from public.estoque_saldos where item_id = 'TESTE-ITEM-1';
  insert into resultado values ('custo médio das entradas (3x100 + 2x110)/5 = 104', s.custo_medio = 104, s::text);

  -- recebimento com regras, baixa parcial e estorno (20261223020000)
  r := public.pedido_criar(jsonb_build_object('chave', 'TESTE-FLUXO-REC', 'cliente_nome', 'Cliente TESTE', 'usuario', u,
    'itens', jsonb_build_array(jsonb_build_object('nome', 'Serviço TESTE', 'tipo', 'servico', 'quantidade', 1, 'preco_unit', 1000))));
  p := (r ->> 'id')::uuid;
  perform public.pedido_parcelas(p, jsonb_build_array(jsonb_build_object('vencimento', current_date, 'valor', 1000)), u);
  select id into parc from public.parcelas where pedido_id = p;
  begin perform public.parcela_receber(parc, public.hoje_sp(), 1000, u); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('parcela de pedido em rascunho não recebe', erro like '%rascunho%', erro);
  perform public.pedido_confirmar(p, u);
  begin perform public.parcela_receber(parc, public.hoje_sp() + 1, 1000, u); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('data de recebimento no futuro (fuso de SP) é recusada', erro like '%futuro%', erro);
  -- 20261223060000: valor diferente nao trava, vira aviso (cada caso e desfeito pelo raise)
  begin r := public.parcela_receber(parc, public.hoje_sp(), 1, u); raise exception 'desfaz %', r ->> 'aviso'; exception when others then erro := sqlerrm; end;
  insert into resultado values ('valor diferente sem o modo é aceito com aviso', erro like 'desfaz baixa com valor diferente%', erro);
  begin r := public.parcela_receber(parc, public.hoje_sp(), 400, u, 'parcial', null); raise exception 'desfaz %', r ->> 'aviso'; exception when others then erro := sqlerrm; end;
  insert into resultado values ('sem motivo também vale, e o aviso diz', erro like 'desfaz baixa com valor diferente%', erro);
  r := public.parcela_receber(parc, public.hoje_sp(), 400, u, 'parcial', 'cliente pagou parte TESTE');
  insert into resultado values ('baixa parcial: parcela fica com 400 recebida e nasce a parcela do saldo (600, aberta)',
    (select estado = 'recebida' and valor = 400 and valor_recebido = 400 from public.parcelas where id = parc)
    and (select estado = 'aberta' and valor = 600 and origem_id = parc and numero = 2 from public.parcelas where id = (r ->> 'parcela_saldo_id')::uuid)
    and (select sum(valor) = 1000 from public.parcelas where pedido_id = p and estado <> 'cancelada'), r::text);
  begin perform public.parcela_estornar(parc, u, ' '); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('estorno exige motivo', erro like '%motivo%', erro);
  r := public.parcela_estornar(parc, u, 'TESTE digitado errado');
  insert into resultado values ('estorno reabre a parcela com o valor cheio, cancela o saldo e grava no histórico',
    (select estado = 'aberta' and valor = 1000 and recebido_em is null and valor_recebido is null from public.parcelas where id = parc)
    and not exists (select 1 from public.parcelas where origem_id = parc and estado <> 'cancelada')
    and exists (select 1 from public.pedidos_historico where pedido_id = p and acao = 'parcela_estornada'), r::text);
  perform public.parcela_receber(parc, public.hoje_sp(), 1000, u);
  insert into resultado values ('recebe de novo pelo valor certo', (select estado = 'recebida' and valor_recebido = 1000 from public.parcelas where id = parc), '');
  begin perform public.parcela_estornar(parc, u, 'x'); perform public.parcela_estornar(parc, u, 'x'); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('parcela aberta não é estornada', erro like '%so parcela recebida%', erro);
end $$;

-- estoque separado por mundo (robo de teste x real), migracao 20261223020100
do $$
declare
  real uuid := '00000000-0000-0000-0000-00000000bb01'; robo uuid := '00000000-0000-0000-0000-00000000bb02';
  it text := 'TESTE-ITEM-MUNDO'; r jsonb; pr uuid; pt uuid; s record; v record; erro text;
begin
  insert into auth.users (id, email, aud, role) values (real, 'pessoa.estoque@exemplo.invalid', 'authenticated', 'authenticated'), (robo, 'robo.estoque@veos-teste.invalid', 'authenticated', 'authenticated');
  -- robo da entrada de 100 num item que o pedido real usa
  insert into public.estoque_movimentos (item_id, tipo, quantidade, custo_unit, usuario, observacao) values (it, 'entrada', 100, 10, robo, 'TESTE robo');
  select * into s from public.saldo_item(it);
  select * into v from public.saldo_item(it, true);
  insert into resultado values ('mundo: entrada do robô não entra no saldo real; entra no saldo do robô', s.fisico = 0 and v.fisico = 100, s::text || ' / ' || v::text);
  insert into resultado values ('mundo: estoque_saldos (real) não mostra o robô; estoque_saldos_teste mostra',
    not exists (select 1 from public.estoque_saldos where item_id = it) and exists (select 1 from public.estoque_saldos_teste where item_id = it and fisico = 100), '');

  r := public.pedido_criar(jsonb_build_object('chave', 'TESTE-MUNDO-REAL', 'cliente_nome', 'Cliente TESTE', 'usuario', real,
    'itens', jsonb_build_array(jsonb_build_object('item_id', it, 'nome', 'Item TESTE', 'tipo', 'produto', 'quantidade', 5, 'preco_unit', 100))));
  pr := (r ->> 'id')::uuid;
  perform public.pedido_parcelas(pr, jsonb_build_array(jsonb_build_object('vencimento', current_date, 'valor', 500)), real);
  r := public.pedido_confirmar(pr, real);
  insert into resultado values ('mundo: pedido real confirmado não reserva o saldo do robô', (r -> 'faltas' -> 0 ->> 'falta')::numeric = 5 and public.reservado_pedido(pr, it) = 0, r::text);
  r := public.pedido_reservar(pr, real);
  insert into resultado values ('mundo: completar reserva do pedido real continua sem o saldo do robô', public.reservado_pedido(pr, it) = 0, r::text);
  begin perform public.pedido_entregar(pr, real); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado values ('mundo: pedido real não entrega com o estoque do robô', erro like '%estoque insuficiente%', erro);

  -- entrada real nao completa a reserva de pedido de robo
  r := public.pedido_criar(jsonb_build_object('chave', 'TESTE-MUNDO-ROBO', 'cliente_nome', 'Cliente TESTE', 'usuario', robo,
    'itens', jsonb_build_array(jsonb_build_object('item_id', it, 'nome', 'Item TESTE', 'tipo', 'produto', 'quantidade', 200, 'preco_unit', 1))));
  pt := (r ->> 'id')::uuid;
  perform public.pedido_parcelas(pt, jsonb_build_array(jsonb_build_object('vencimento', current_date, 'valor', 200)), robo);
  r := public.pedido_confirmar(pt, robo);
  insert into resultado values ('mundo: pedido do robô reserva só o saldo do robô (100 de 200)', public.reservado_pedido(pt, it) = 100, r::text);
  insert into public.estoque_movimentos (item_id, tipo, quantidade, custo_unit, usuario, observacao) values (it, 'entrada', 7, 12, real, 'TESTE real');
  r := public.pedido_reservar(pt, robo);
  insert into resultado values ('mundo: entrada real não completa a reserva do pedido do robô', public.reservado_pedido(pt, it) = 100, r::text);
  r := public.pedido_reservar(pr, real);
  insert into resultado values ('mundo: entrada real completa a reserva do pedido real', public.reservado_pedido(pr, it) = 5, r::text);
  select * into s from public.saldo_item(it);
  select * into v from public.saldo_item(it, true);
  insert into resultado values ('mundo: saldo_item e estoque_saldos batem em cada mundo',
    (select fisico = s.fisico and reservado = s.reservado from public.estoque_saldos where item_id = it)
    and (select fisico = v.fisico and reservado = v.reservado from public.estoque_saldos_teste where item_id = it)
    and s.fisico = 7 and s.reservado = 5 and v.fisico = 100 and v.reservado = 100, s::text || ' / ' || v::text);
end $$;

select passo, ok, detalhe from resultado;
rollback;
