-- Testes da SAUDE DO SISTEMA e da vigia SIS_* (tudo desfeito no fim).
-- Uso: npx supabase db query --linked -f tests/banco/sistema.sql
begin;
create temp table resultado (n serial, passo text, ok boolean, detalhe text) on commit drop;

do $$
declare s jsonb; v jsonb; codigos text[]; v_tarefas int; v_falhas int; v_job bigint; v_roda bigint;
begin
  s := public.sistema_saude();
  insert into resultado (passo, ok, detalhe) values ('1. retrato traz banco, tabelas, Zoho, agendamentos, HTTP, varreduras, usuários e alertas',
    (s ->> 'banco_bytes')::bigint > 0 and jsonb_array_length(s -> 'tabelas') > 0 and s ? 'zoho_modulos' and s ? 'agendamentos' and s ? 'http_6h' and s ? 'varreduras' and (s -> 'usuarios' ->> 'membros_ativos')::int >= 1 and jsonb_typeof(s -> 'alertas') = 'array',
    left(s::text, 300));
  -- a mesma instrucao le o retrato e o historico (mesma foto do banco, mesmo na virada do minuto)
  insert into resultado (passo, ok, detalhe)
  select '2. cada agendamento traz a última rodada e as falhas de 24 h iguais às do histórico do pg_cron (a vigia está entre eles)',
    count(*) = (select count(*) from cron.job) and bool_or(j.jobname = 'veos-saude-sistema')
      and bool_and((x -> 'ultima' ->> 'inicio')::timestamptz is not distinct from (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid))
      and bool_and((x ->> 'falhas_24h')::int = (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '24 hours')),
    jsonb_agg(x)::text
  from jsonb_array_elements(public.sistema_saude() -> 'agendamentos') x join cron.job j on j.jobname = x ->> 'nome';

  -- cenario: Zoho conectado, sincronizacao parada ha 1 h e um modulo com erro
  if not exists (select 1 from public.integracoes where id = 'zoho') then
    insert into public.integracoes (id, refresh_token, api_domain, accounts_server, escopos, conectado_por) values ('zoho', 'TESTE', 'https://www.zohoapis.com', 'https://accounts.zoho.com', 'TESTE', (select user_id from public.membros limit 1));
  end if;
  insert into public.zoho_sync (produto, modulo, estado, erro, ultima_execucao_em) values ('books', 'teste_modulo', 'erro', 'TESTE falha 401', now() - interval '2 hours') on conflict (produto, modulo) do update set estado = 'erro', erro = 'TESTE falha 401';
  update public.zoho_sync set ultima_execucao_em = now() - interval '1 hour';
  v := public.sistema_vigiar();
  select array_agg(chave order by chave) into codigos from public.alertas where sentinela like 'SIS\_%' and estado = 'ativo';
  insert into resultado (passo, ok, detalhe) values ('3. sincronização parada e módulo com erro geram alertas no setor Tecnologia',
    'SIS_ZOHO_SYNC_PARADO' = any (codigos) and 'SIS_ZOHO_MODULO_ERRO:books.teste_modulo' = any (codigos)
      and (select bool_and(setor_id = 'tecnologia') from public.alertas where sentinela like 'SIS\_%'), v::text || ' ' || codigos::text);
  v := public.sistema_vigiar();
  insert into resultado (passo, ok, detalhe) values ('4. rodar de novo não duplica nem altera (idempotente)', (v ->> 'alterados')::int = 0 and (v ->> 'resolvidos')::int = 0, v::text);

  -- normaliza: sincronizacao em dia e modulo ok -> alertas resolvidos sozinhos
  update public.zoho_sync set ultima_execucao_em = now(), estado = 'ok', erro = null;
  v := public.sistema_vigiar();
  insert into resultado (passo, ok, detalhe) values ('5. situação normalizada resolve os alertas sozinha',
    (select count(*) = 0 from public.alertas where chave in ('SIS_ZOHO_SYNC_PARADO', 'SIS_ZOHO_MODULO_ERRO:books.teste_modulo') and estado <> 'resolvido'), v::text);
  update public.zoho_sync set ultima_execucao_em = now() - interval '1 hour';
  perform public.sistema_vigiar();
  insert into resultado (passo, ok, detalhe) values ('6. problema que volta reativa o mesmo alerta (sem duplicar)',
    (select count(*) = 1 and bool_and(estado = 'ativo' and resolvido_em is null) from public.alertas where chave = 'SIS_ZOHO_SYNC_PARADO'), null);

  insert into public.varreduras (em, origem, alertas_ativos, novos, resolvidos, ms) values (now() + interval '30 hours', 'automatica', 0, 0, 0, 1), (now() + interval '31 hours 55 minutes', 'registro:TESTE', 0, 0, 0, 1);
  s := public.sistema_saude(now() + interval '30 hours 50 minutes');
  insert into resultado (passo, ok, detalhe) values ('7a. rodada automática há 50 min: sem alerta',
    not exists (select 1 from jsonb_array_elements(s -> 'alertas') x where x ->> 'codigo' = 'SIS_VARREDURA_PARADA'), null);
  s := public.sistema_saude(now() + interval '32 hours');
  insert into resultado (passo, ok, detalhe) values ('7. sem rodada automática há mais de 1 h gera alerta alto, mesmo com a varredura de um setor agora há pouco',
    exists (select 1 from jsonb_array_elements(s -> 'alertas') x where x ->> 'codigo' = 'SIS_VARREDURA_PARADA' and x ->> 'severidade' = 'ALTO'), null);
  insert into resultado (passo, ok, detalhe) values ('8. só o servidor executa (anon e authenticated sem permissão)',
    not has_function_privilege('anon', 'public.sistema_saude(timestamptz)', 'execute') and not has_function_privilege('authenticated', 'public.sistema_vigiar(timestamptz)', 'execute'), null);

  -- tarefa de todo minuto: rodada perdida e recuperada na seguinte nao acende aviso; tres perdidas seguidas acendem
  -- (numero de rodada bem alto: nao encosta nas rodadas de verdade que comecam durante o teste)
  select jobid into v_job from cron.job where jobname = 'veos-agentes';
  select max(runid) + 1000000 into v_roda from cron.job_run_details;
  delete from cron.job_run_details where jobid = v_job;
  insert into cron.job_run_details (jobid, runid, status, start_time, end_time, return_message)
    select v_job, v_roda + g, case when g = 100 then 'failed' else 'succeeded' end, now() - make_interval(mins => 200 - g), now() - make_interval(mins => 200 - g), 'TESTE' from generate_series(1, 190) g;
  s := public.sistema_saude();
  insert into resultado (passo, ok, detalhe) values ('7b. uma rodada perdida e recuperada não acende o aviso da tarefa',
    not exists (select 1 from jsonb_array_elements(s -> 'alertas') x where x ->> 'chave' = 'SIS_AGENDAMENTO:veos-agentes'), null);
  insert into cron.job_run_details (jobid, runid, status, start_time, end_time, return_message)
    select v_job, v_roda + 1000 + g, 'failed', now() - make_interval(mins => 4 - g), now() - make_interval(mins => 4 - g), 'TESTE' from generate_series(1, 3) g;
  s := public.sistema_saude();
  insert into resultado (passo, ok, detalhe) values ('7c. três rodadas perdidas seguidas acendem',
    exists (select 1 from jsonb_array_elements(s -> 'alertas') x where x ->> 'chave' = 'SIS_AGENDAMENTO:veos-agentes' and x ->> 'mensagem' like '3 falha(s) seguida(s)%'), null);

  select count(distinct jobid), count(*) filter (where status <> 'succeeded' and end_time > now() - interval '3 days') into v_tarefas, v_falhas from cron.job_run_details;
  execute (select command from cron.job where jobname = 'veos-limpa-cron');
  insert into resultado (passo, ok, detalhe)
  select '9. a limpeza do histórico guarda a última rodada de cada tarefa, as falhas de 3 dias e, das que deram certo, 26 h',
    count(distinct jobid) = v_tarefas and count(*) filter (where status <> 'succeeded' and end_time > now() - interval '3 days') = v_falhas
      and count(*) filter (where status = 'succeeded' and end_time < now() - interval '26 hours' and runid not in (select max(runid) from cron.job_run_details group by jobid)) = 0,
    count(*) || ' rodadas guardadas' from cron.job_run_details;
end $$;

select n, passo, ok, left(detalhe, 220) as detalhe from resultado order by n;
rollback;
