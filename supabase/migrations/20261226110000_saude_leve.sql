-- SAUDE DO SISTEMA mais leve (26/12/2026). A vigia SIS_* (a cada 10 min) e a tela Saude do sistema usam a mesma consulta,
-- a mais pesada do banco (54% do tempo de trabalho dele no pg_stat_statements, desde 30/09): 2,4 s numa hora calma e
-- mais de 8 s com o banco cheio, quando a tela recebia erro 502. Ela lia cron.job_run_details duas vezes por agendamento
-- (24 leituras) e as 60 mil linhas de zoho_sync_log. O resultado e o mesmo; muda so o caminho: o historico do pg_cron e
-- lido uma vez (a ultima rodada de cada agendamento e a de maior runid) e o log do Zoho ganha dois indices.
create index if not exists zoho_sync_log_em on public.zoho_sync_log (em);
create index if not exists zoho_sync_log_com_erro on public.zoho_sync_log (id) where jsonb_array_length(erros) > 0;

create or replace function public.sistema_saude(p_agora timestamptz default now()) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; lim jsonb := public.sistema_limites(); al jsonb := '[]'; m jsonb; v_arm bigint; v_ult timestamptz;
begin
  select jsonb_build_object(
    'agora', p_agora,
    'limites', lim,
    'banco_bytes', pg_database_size(current_database()),
    'tabelas', (select coalesce(jsonb_agg(jsonb_build_object('tabela', t.relname, 'bytes', t.bytes, 'linhas', greatest(t.linhas, 0)) order by t.bytes desc), '[]'::jsonb)
      from (select c.relname, pg_total_relation_size(c.oid) as bytes, c.reltuples::bigint as linhas from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r' order by 2 desc limit 10) t),
    'armazenamento', (select coalesce(jsonb_agg(jsonb_build_object('bucket', s.bucket_id, 'arquivos', s.arquivos, 'bytes', s.bytes)), '[]'::jsonb)
      from (select bucket_id, count(*) as arquivos, coalesce(sum((metadata ->> 'size')::bigint), 0) as bytes from storage.objects group by bucket_id) s),
    'zoho_conectado', exists (select 1 from public.integracoes where id = 'zoho'),
    'zoho_modulos', (select coalesce(jsonb_agg(jsonb_build_object('produto', produto, 'modulo', modulo, 'estado', estado, 'total', total, 'ultima_execucao_em', ultima_execucao_em,
        'ultima_volta_em', ultima_volta_em, 'erro', left(erro, 300)) order by produto, modulo), '[]'::jsonb) from public.zoho_sync),
    'zoho_24h', (select jsonb_build_object('rodadas', count(*), 'chamadas', coalesce(sum(chamadas), 0), 'gravados', coalesce(sum(gravados), 0),
        'rodadas_com_erro', count(*) filter (where jsonb_array_length(erros) > 0), 'ultima_em', max(em))
      from public.zoho_sync_log where em > p_agora - interval '24 hours'),
    'zoho_erros', (select coalesce(jsonb_agg(jsonb_build_object('em', e.em, 'erros', e.erros)), '[]'::jsonb)
      from (select em, (select jsonb_agg(left(x::text, 300)) from jsonb_array_elements(erros) x) as erros from public.zoho_sync_log
            where jsonb_array_length(erros) > 0 order by id desc limit 5) e),
    'agendamentos', (select coalesce(jsonb_agg(jsonb_build_object('nome', j.jobname, 'quando', j.schedule, 'ativo', j.active,
        'ultima', case when d.runid is not null then jsonb_build_object('status', d.status, 'inicio', d.start_time, 'fim', d.end_time, 'mensagem', left(d.return_message, 200)) end,
        'falhas_24h', coalesce(h.falhas, 0)) order by j.jobname), '[]'::jsonb)
      from cron.job j
      left join (select jobid, max(runid) as ultima, count(*) filter (where status = 'failed' and start_time > p_agora - interval '24 hours') as falhas
                 from cron.job_run_details group by jobid) h on h.jobid = j.jobid
      left join cron.job_run_details d on d.runid = h.ultima),
    'http_6h', (select jsonb_build_object('total', count(*), 'falhas', count(*) filter (where error_msg is not null or status_code >= 400 or timed_out),
        'ultima_falha', (select jsonb_build_object('em', created, 'status', status_code, 'erro', left(coalesce(error_msg, ''), 200)) from net._http_response
                         where error_msg is not null or status_code >= 400 or timed_out order by created desc limit 1))
      from net._http_response),
    'varreduras', (select coalesce(jsonb_agg(jsonb_build_object('em', v.em, 'origem', v.origem, 'novos', v.novos, 'resolvidos', v.resolvidos, 'ativos', v.alertas_ativos, 'ms', v.ms)), '[]'::jsonb)
      from (select * from public.varreduras order by id desc limit 3) v),
    'usuarios', jsonb_build_object('contas', (select count(*) from auth.users), 'membros_ativos', (select count(*) from public.membros where ativo))
  ) into r;

  -- Alertas (mesma regra para a tela e para a vigia). Limiares tecnicos, nao politica de negocio.
  if (r ->> 'banco_bytes')::bigint > 0.8 * (lim ->> 'banco_bytes')::bigint then
    al := al || jsonb_build_object('codigo', 'SIS_BANCO_LIMITE', 'chave', 'SIS_BANCO_LIMITE', 'severidade', case when (r ->> 'banco_bytes')::bigint > 0.95 * (lim ->> 'banco_bytes')::bigint then 'CRITICO' else 'ALTO' end,
      'titulo', 'Banco perto do limite do plano gratuito', 'mensagem', format('O banco usa %s MB de 500 MB. Acima do limite o Supabase pode deixar o banco somente leitura. Revise as maiores tabelas na tela Saúde do sistema.', round((r ->> 'banco_bytes')::numeric / 1048576)));
  end if;
  select coalesce(sum((x ->> 'bytes')::bigint), 0) into v_arm from jsonb_array_elements(r -> 'armazenamento') x;
  if v_arm > 0.8 * (lim ->> 'armazenamento_bytes')::bigint then
    al := al || jsonb_build_object('codigo', 'SIS_ARMAZENAMENTO_LIMITE', 'chave', 'SIS_ARMAZENAMENTO_LIMITE', 'severidade', 'ALTO',
      'titulo', 'Arquivos perto do limite do plano gratuito', 'mensagem', format('Os anexos ocupam %s MB de 1024 MB.', round(v_arm::numeric / 1048576)));
  end if;
  if (r ->> 'zoho_conectado')::boolean then
    select max((x ->> 'ultima_execucao_em')::timestamptz) into v_ult from jsonb_array_elements(r -> 'zoho_modulos') x;
    if v_ult is null or v_ult < p_agora - interval '15 minutes' then
      al := al || jsonb_build_object('codigo', 'SIS_ZOHO_SYNC_PARADO', 'chave', 'SIS_ZOHO_SYNC_PARADO', 'severidade', 'ALTO',
        'titulo', 'Sincronização do Zoho parada', 'mensagem', format('A última sincronização foi em %s (o normal é a cada 2 minutos). Confira o agendamento veos-zoho-sync e a conexão em Integrações.', coalesce(to_char(v_ult at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), 'nunca')));
    end if;
    for m in select x from jsonb_array_elements(r -> 'zoho_modulos') x where x ->> 'estado' = 'erro' loop
      al := al || jsonb_build_object('codigo', 'SIS_ZOHO_MODULO_ERRO', 'chave', 'SIS_ZOHO_MODULO_ERRO:' || (m ->> 'produto') || '.' || (m ->> 'modulo'), 'severidade', 'MEDIO',
        'titulo', format('Zoho %s · %s com erro na sincronização', m ->> 'produto', m ->> 'modulo'), 'mensagem', coalesce(m ->> 'erro', 'sem detalhe'));
    end loop;
  end if;
  for m in select x from jsonb_array_elements(r -> 'agendamentos') x where (x ->> 'falhas_24h')::int > 0 or not (x ->> 'ativo')::boolean loop
    al := al || jsonb_build_object('codigo', 'SIS_AGENDAMENTO', 'chave', 'SIS_AGENDAMENTO:' || (m ->> 'nome'), 'severidade', 'MEDIO',
      'titulo', format('Agendamento %s %s', m ->> 'nome', case when (m ->> 'ativo')::boolean then 'com falhas' else 'desligado' end),
      'mensagem', format('%s falha(s) nas últimas 24 h. Última mensagem: %s', m ->> 'falhas_24h', coalesce(m -> 'ultima' ->> 'mensagem', '—')));
  end loop;
  if (r -> 'http_6h' ->> 'falhas')::int >= 3 then
    al := al || jsonb_build_object('codigo', 'SIS_HTTP_FALHAS', 'chave', 'SIS_HTTP_FALHAS', 'severidade', 'MEDIO',
      'titulo', 'Chamadas do agendador falhando', 'mensagem', format('%s de %s chamadas falharam nas últimas 6 h. Última: %s', r -> 'http_6h' ->> 'falhas', r -> 'http_6h' ->> 'total', coalesce(r -> 'http_6h' -> 'ultima_falha' ->> 'erro', r -> 'http_6h' -> 'ultima_falha' ->> 'status', '—')));
  end if;
  if not exists (select 1 from public.varreduras where em > p_agora - interval '26 hours') then
    al := al || jsonb_build_object('codigo', 'SIS_VARREDURA_PARADA', 'chave', 'SIS_VARREDURA_PARADA', 'severidade', 'MEDIO',
      'titulo', 'Varredura dos setores parada', 'mensagem', 'Nenhuma varredura das regras vivas nas últimas 26 h. Confira o GitHub Actions manter-supabase-ativo e a função saude.');
  end if;
  return r || jsonb_build_object('alertas', al);
end $$;

-- Historico das tarefas automaticas: a rodada que deu certo fica 26 h (a tela usa 24 h), a que falhou 3 dias (como antes)
-- e a ultima de cada tarefa fica sempre. De hora em hora, para a tabela nao voltar a 10 MB.
select cron.schedule('veos-limpa-cron', '40 * * * *',
  $c$delete from cron.job_run_details where end_time < now() - case when status = 'succeeded' then interval '26 hours' else interval '3 days' end and runid not in (select max(runid) from cron.job_run_details group by jobid)$c$);
