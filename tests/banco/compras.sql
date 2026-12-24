-- Testes de COMPRAS E CONTAS A PAGAR. Dados TESTE isolados; tudo desfeito no fim.
-- Uso: npx supabase db query --linked -f tests/banco/compras.sql
begin;
create temp table resultado (n serial, passo text, ok boolean, detalhe text) on commit drop;

do $$
declare
  u uuid := '00000000-0000-0000-0000-0000000c0001'; ped uuid; c jsonb; c2 jsonb; r jsonb; k uuid; erro text; it text := 'TESTE-ITEM-COMPRA'; prev jsonb; m jsonb;
begin
  prev := public.caixa_previsao(current_date, current_date);
  -- pedido confirmado precisando de 5 unidades sem estoque
  insert into public.pedidos (chave, cliente_nome, estado, valor_total, custo_total, criado_por, confirmado_em) values ('TESTE-COMPRA-PED', 'Cliente TESTE', 'confirmado', 5000, 2500, u, now()) returning id into ped;
  insert into public.pedido_itens (pedido_id, ordem, item_id, nome, tipo, quantidade, preco_unit, custo_unit) values (ped, 1, it, 'Central TESTE', 'produto', 5, 1000, 500);

  begin perform public.compra_criar(jsonb_build_object('chave', 'TESTE-C0', 'usuario', u, 'fornecedor_nome', 'Fornecedor TESTE', 'itens', jsonb_build_array(jsonb_build_object('item_id', it, 'nome', 'Central TESTE', 'quantidade', 5, 'custo_unit', 480)), 'parcelas', '[]'::jsonb)); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('1. compra sem parcelas é recusada', erro like '%parcelas%', erro);
  begin perform public.compra_criar(jsonb_build_object('chave', 'TESTE-C0', 'usuario', u, 'fornecedor_nome', 'Fornecedor TESTE', 'itens', jsonb_build_array(jsonb_build_object('item_id', it, 'nome', 'Central TESTE', 'quantidade', 5, 'custo_unit', 480)), 'parcelas', jsonb_build_array(jsonb_build_object('vencimento', current_date, 'valor', 1000)))); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('2. parcelas que não somam o total são recusadas', erro like '%devem somar%', erro);

  c := public.compra_criar(jsonb_build_object('chave', 'TESTE-C1', 'usuario', u, 'fornecedor_nome', 'Fornecedor TESTE', 'pedido_id', ped, 'previsao_entrega', current_date + 5,
    'itens', jsonb_build_array(jsonb_build_object('item_id', it, 'nome', 'Central TESTE', 'quantidade', 5, 'custo_unit', 480)),
    'parcelas', jsonb_build_array(jsonb_build_object('vencimento', current_date, 'valor', 1200), jsonb_build_object('vencimento', current_date + 40, 'valor', 1200))));
  c2 := public.compra_criar(jsonb_build_object('chave', 'TESTE-C1', 'usuario', u, 'fornecedor_nome', 'outro', 'itens', '[]'::jsonb, 'parcelas', '[]'::jsonb));
  insert into resultado (passo, ok, detalhe) values ('3. compra criada com total 2.400 e 2 contas a pagar ligadas ao pedido; repetir a chave não duplica',
    (c ->> 'total')::numeric = 2400 and (c2 ->> 'repetido')::boolean and (c2 ->> 'id') = (c ->> 'id')
    and (select count(*) = 2 and bool_and(pedido_id = ped and categoria = 'compra' and estado = 'aberta') from public.contas_pagar where compra_id = (c ->> 'id')::uuid), c::text);
  insert into resultado (passo, ok, detalhe) values ('4. falta do pedido aparece como já em compra',
    exists (select 1 from public.fluxo_faltas_compra() where pedido_id = ped and falta = 5 and em_compra = 5 and compras like 'COM-%'), null);

  r := public.compra_receber(jsonb_build_object('compra_id', c ->> 'id', 'usuario', u, 'chave', 'TESTE-R1', 'itens', jsonb_build_array(jsonb_build_object('ordem', 1, 'quantidade', 3))));
  insert into resultado (passo, ok, detalhe) values ('5. recebimento parcial: entrada no estoque pelo custo da compra, compra parcial',
    r ->> 'estado' = 'parcial' and (select fisico = 3 and custo_medio = 480 from public.estoque_saldos where item_id = it), r::text);
  begin perform public.compra_receber(jsonb_build_object('compra_id', c ->> 'id', 'usuario', u, 'chave', 'TESTE-R2', 'itens', jsonb_build_array(jsonb_build_object('ordem', 1, 'quantidade', 3)))); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('6. receber mais que o comprado é recusado', erro like '%faltam so%', erro);
  r := public.compra_receber(jsonb_build_object('compra_id', c ->> 'id', 'usuario', u, 'chave', 'TESTE-R1', 'itens', jsonb_build_array(jsonb_build_object('ordem', 1, 'quantidade', 3))));
  insert into resultado (passo, ok, detalhe) values ('7. repetir o mesmo recebimento não duplica a entrada', (r ->> 'repetido')::boolean and (select fisico = 3 from public.estoque_saldos where item_id = it), r::text);
  r := public.compra_receber(jsonb_build_object('compra_id', c ->> 'id', 'usuario', u, 'chave', 'TESTE-R3', 'itens', jsonb_build_array(jsonb_build_object('ordem', 1, 'quantidade', 2))));
  perform public.pedido_reservar(ped, u);
  insert into resultado (passo, ok, detalhe) values ('8. recebimento completo: compra recebida e a reserva do pedido se completa',
    r ->> 'estado' = 'recebida' and public.reservado_pedido(ped, it) = 5 and not exists (select 1 from public.fluxo_faltas() where pedido_id = ped), r::text);
  begin perform public.compra_cancelar((c ->> 'id')::uuid, u, 'TESTE'); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('9. compra recebida não pode ser cancelada', erro like '%so compra aberta%', erro);

  c2 := public.compra_criar(jsonb_build_object('chave', 'TESTE-C2', 'usuario', u, 'fornecedor_nome', 'Fornecedor TESTE', 'itens', jsonb_build_array(jsonb_build_object('item_id', it, 'nome', 'Central TESTE', 'quantidade', 1, 'custo_unit', 100)), 'parcelas', jsonb_build_array(jsonb_build_object('vencimento', current_date + 10, 'valor', 100))));
  begin perform public.compra_cancelar((c2 ->> 'id')::uuid, u, ' '); erro := null; exception when others then erro := sqlerrm; end;
  perform public.compra_cancelar((c2 ->> 'id')::uuid, u, 'TESTE desistência');
  insert into resultado (passo, ok, detalhe) values ('10. cancelar exige motivo e cancela as contas abertas da compra',
    erro like '%motivo%' and (select bool_and(estado = 'cancelada') from public.contas_pagar where compra_id = (c2 ->> 'id')::uuid), erro);

  begin perform public.conta_pagar_criar(jsonb_build_object('chave', 'TESTE-K0', 'usuario', u, 'descricao', 'x', 'fornecedor', 'y', 'categoria', 'compra', 'vencimento', current_date, 'valor', 10)); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('11. conta avulsa não pode ser da categoria compra', erro like '%nasce da compra%', erro);
  k := (public.conta_pagar_criar(jsonb_build_object('chave', 'TESTE-K1', 'usuario', u, 'descricao', 'Frete TESTE', 'fornecedor', 'Transportadora TESTE', 'categoria', 'frete', 'vencimento', current_date, 'valor', 150, 'pedido_id', ped)) ->> 'id')::uuid;
  begin perform public.conta_pagar_pagar(k, public.hoje_sp() + 1, 150, u); erro := null; exception when others then erro := sqlerrm; end;
  r := public.conta_pagar_pagar(k, public.hoje_sp(), 150, u);
  insert into resultado (passo, ok, detalhe) values ('12. pagamento com data futura (fuso de SP) recusado; pagar registra e repetir não duplica',
    erro like '%futuro%' and r ->> 'estado' = 'paga' and (public.conta_pagar_pagar(k, public.hoje_sp(), 150, u) ->> 'repetido')::boolean, erro);
  begin perform public.conta_pagar_pagar(k, public.hoje_sp(), 1, u); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('12b. pagar de novo com outro valor não devolve repetido: pede o estorno', erro like '%estorne%', erro);
  begin perform public.conta_pagar_cancelar(k, u, 'x'); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('13. conta paga não pode ser cancelada', erro like '%so conta aberta%', erro);

  -- valor diferente, pagamento parcial e estorno (20261223020000)
  k := (public.conta_pagar_criar(jsonb_build_object('chave', 'TESTE-K2', 'usuario', u, 'descricao', 'Serviço TESTE', 'fornecedor', 'Terceiro TESTE', 'categoria', 'servico_terceiro', 'vencimento', current_date, 'valor', 100)) ->> 'id')::uuid;
  -- 20261223060000: valor diferente nao trava, vira aviso (cada caso e desfeito pelo raise)
  begin r := public.conta_pagar_pagar(k, public.hoje_sp(), 1, u); raise exception 'desfaz %', r ->> 'aviso'; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('13a. pagar valor diferente sem dizer o modo é aceito com aviso', erro like 'desfaz baixa com valor diferente%', erro);
  begin r := public.conta_pagar_pagar(k, public.hoje_sp(), 40, u, 'parcial', ' '); raise exception 'desfaz %', r ->> 'aviso'; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('13b. sem motivo também vale, e o aviso diz', erro like 'desfaz baixa com valor diferente%sem motivo%', erro);
  r := public.conta_pagar_pagar(k, public.hoje_sp(), 40, u, 'parcial', 'fornecedor aceitou em duas vezes');
  insert into resultado (passo, ok, detalhe) values ('13c. pagamento parcial: a conta fica com 40 paga e nasce a conta do saldo (60, aberta, mesmo vencimento)',
    (select estado = 'paga' and valor = 40 and valor_pago = 40 from public.contas_pagar where id = k)
    and (select estado = 'aberta' and valor = 60 and origem_id = k and vencimento = current_date from public.contas_pagar where id = (r ->> 'conta_saldo_id')::uuid), r::text);
  begin perform public.conta_pagar_estornar(k, u, ''); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('13d. estorno exige motivo', erro like '%motivo%', erro);
  r := public.conta_pagar_estornar(k, u, 'TESTE digitado errado');
  insert into resultado (passo, ok, detalhe) values ('13e. estorno reabre a conta com o valor cheio, cancela o saldo aberto e grava no histórico',
    (select estado = 'aberta' and valor = 100 and pago_em is null and valor_pago is null from public.contas_pagar where id = k)
    and not exists (select 1 from public.contas_pagar where origem_id = k and estado <> 'cancelada')
    and exists (select 1 from public.compras_historico where conta_id = k and acao = 'pagamento_estornado'), r::text);
  r := public.conta_pagar_pagar(k, public.hoje_sp(), 95, u, 'quitar', 'desconto TESTE');
  insert into resultado (passo, ok, detalhe) values ('13f. quitar com desconto: conta paga pelo valor efetivo e o valor original fica', (select estado = 'paga' and valor = 100 and valor_pago = 95 from public.contas_pagar where id = k), r::text);
  begin perform public.conta_pagar_estornar(k, u, 'x'); perform public.conta_pagar_estornar(k, u, 'x'); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('13g. conta aberta não é estornada', erro like '%so conta paga%', erro);
  perform public.conta_pagar_estornar(k, u, 'TESTE fim');
  perform public.conta_pagar_cancelar(k, u, 'TESTE fim'); -- fora da previsao do passo 14

  -- compra recebida em parte: encerrar o saldo (20261223020200)
  c2 := public.compra_criar(jsonb_build_object('chave', 'TESTE-C3', 'usuario', u, 'fornecedor_nome', 'Fornecedor TESTE', 'itens', jsonb_build_array(jsonb_build_object('item_id', it, 'nome', 'Central TESTE', 'quantidade', 10, 'custo_unit', 100)),
    'parcelas', jsonb_build_array(jsonb_build_object('vencimento', current_date + 60, 'valor', 500), jsonb_build_object('vencimento', current_date + 90, 'valor', 500))));
  begin perform public.compra_encerrar_saldo((c2 ->> 'id')::uuid, u, 'TESTE'); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('13h. compra sem nada recebido não encerra (use cancelar)', erro like '%Cancelar compra%', erro);
  perform public.compra_receber(jsonb_build_object('compra_id', c2 ->> 'id', 'usuario', u, 'chave', 'TESTE-R4', 'itens', jsonb_build_array(jsonb_build_object('ordem', 1, 'quantidade', 4))));
  r := public.compra_encerrar_saldo((c2 ->> 'id')::uuid, u, 'fornecedor sem estoque TESTE');
  insert into resultado (passo, ok, detalhe) values ('13i. encerrar o saldo: compra recebida com total 400, última parcela cancelada e a primeira reduzida a 400',
    (select estado = 'recebida' and valor_total = 400 from public.compras where id = (c2 ->> 'id')::uuid)
    and (select string_agg(estado || ':' || valor, ',' order by vencimento) = 'aberta:400.00,cancelada:500.00' from public.contas_pagar where compra_id = (c2 ->> 'id')::uuid)
    and not exists (select 1 from public.fluxo_faltas_compra() where compras like '%' || (c2 ->> 'numero') || '%')
    and exists (select 1 from public.compras_historico where compra_id = (c2 ->> 'id')::uuid and acao = 'saldo_encerrado'), r::text);
  begin perform public.compra_encerrar_saldo((c2 ->> 'id')::uuid, u, 'de novo'); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('13j. compra já encerrada não encerra de novo', erro like '%nada a encerrar%', erro);

  m := public.caixa_previsao(current_date, current_date) -> 'meses' -> 0;
  insert into resultado (passo, ok, detalhe) values ('14. previsão de caixa do mês: saída prevista (parcela 1.200 da compra) e realizada (frete 150)',
    (m ->> 'saidas_previstas')::numeric - (prev -> 'meses' -> 0 ->> 'saidas_previstas')::numeric = 1200
    and (m ->> 'saidas_realizadas')::numeric - (prev -> 'meses' -> 0 ->> 'saidas_realizadas')::numeric = 150, m::text);
  begin update public.compras_historico set acao = 'x' where compra_id = (c ->> 'id')::uuid; erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('15. histórico de compras não pode ser alterado', erro is not null, erro);
  insert into resultado (passo, ok, detalhe) values ('16. só o servidor executa', not has_function_privilege('authenticated', 'public.compra_criar(jsonb)', 'execute') and not has_function_privilege('anon', 'public.caixa_previsao(date, date)', 'execute'), null);
end $$;

select n, passo, ok, left(detalhe, 160) as detalhe from resultado order by n;
rollback;
