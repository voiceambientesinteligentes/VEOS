-- DEM-00082: cota de capital e aplicação programada saem do caixa, mas são dinheiro da empresa, não despesa.
insert into public.plano_contas (codigo, nome, grupo, natureza)
values ('7.4', 'Aplicações e cotas de capital', 'investimento', 'saida')
on conflict (codigo) do nothing;

update public.contas_recorrentes set plano_conta = '7.4'
where id in ('ee09fddb-593a-486f-b2a5-fba3314829ea', '21d3f644-74f3-4346-8e33-d9f7331c87aa');

update public.contas_pagar set plano_conta = '7.4'
where recorrente_id in ('ee09fddb-593a-486f-b2a5-fba3314829ea', '21d3f644-74f3-4346-8e33-d9f7331c87aa') and estado <> 'cancelada';
