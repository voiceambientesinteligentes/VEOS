-- AGENTES REATIVOS: os diretores (IA com Gemini como cerebro) acordam sozinhos quando algo acontece no VEOS.
-- 1) barramento de eventos (orcamento novo, pedido novo...), 2) pareceres dos agentes, 3) medicao de tokens
-- por diretor (decisao de 21/12/2026: medir 30 dias antes de decidir se paga alguma IA).
-- O parecer de agente e OPINIAO de IA, nunca decisao: nao aprova, nao paga, nao envia, nao altera dados de negocio.

-- Medicao: cada execucao da IA diz de onde veio (pergunta no site ou evento) e qual evento a acordou.
alter table public.ia_execucoes
  add column origem text not null default 'pergunta' check (origem in ('pergunta', 'evento')),
  add column evento_id uuid;

create table public.eventos_negocio (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo ~ '^[a-z_]+\.[a-z_]+$'),            -- ex.: orcamento.criado
  chave text not null unique,                                        -- tipo:registro (nao repete)
  registro_tabela text not null,
  registro_id uuid not null,
  dados jsonb not null default '{}'::jsonb,                          -- so codigos e numeros (sem nome/contato de cliente)
  estado text not null default 'pendente' check (estado in ('pendente', 'processando', 'feito', 'falhou')),
  tentativas integer not null default 0,
  em_processo_desde timestamptz,
  erro text,
  criado_em timestamptz not null default now(),
  concluido_em timestamptz
);
create index eventos_negocio_fila on public.eventos_negocio (estado, criado_em);
alter table public.eventos_negocio enable row level security;

create table public.pareceres_agentes (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos_negocio (id),
  setor_id text not null references public.setores (id),
  veredito text not null check (veredito in ('OK', 'ATENCAO', 'CRITICO', 'SEM_DADOS')),
  texto text not null,
  fontes jsonb not null default '[]'::jsonb,
  motor text,
  uso jsonb,
  criado_em timestamptz not null default now(),
  unique (evento_id, setor_id)
);
create index pareceres_agentes_recentes on public.pareceres_agentes (criado_em desc);
alter table public.pareceres_agentes enable row level security;

-- Uso por diretor nos ultimos 30 dias (so o servico le).
create view public.ia_uso_por_diretor as
select e.setor_id,
       e.origem,
       count(*) as execucoes,
       count(*) filter (where e.ok) as execucoes_ok,
       coalesce(sum((e.uso ->> 'entrada')::bigint), 0) as tokens_entrada,
       coalesce(sum((e.uso ->> 'saida')::bigint), 0) as tokens_saida,
       coalesce(sum((e.uso ->> 'entrada')::bigint), 0) + coalesce(sum((e.uso ->> 'saida')::bigint), 0) as tokens_total,
       max(e.em) as ultima_execucao
  from public.ia_execucoes e
 where e.em > now() - interval '30 days'
 group by e.setor_id, e.origem;
revoke all on public.ia_uso_por_diretor from public, anon, authenticated;

-- Registra o evento (sem repetir) e acorda o despachante na hora; o cron de 1 minuto e a rede de seguranca.
create function public.evento_negocio_registrar(p_tipo text, p_tabela text, p_id uuid, p_dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.eventos_negocio (tipo, chave, registro_tabela, registro_id, dados)
  values (p_tipo, p_tipo || ':' || p_id::text, p_tabela, p_id, coalesce(p_dados, '{}'::jsonb))
  on conflict (chave) do nothing;
  if found then
    begin
      perform net.http_post(
        url := 'https://vkrwxvnfstvriibjwuvw.supabase.co/functions/v1/agentes',
        headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrcnd4dm5mc3R2cmlpYmp3dXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NzQ1MzMsImV4cCI6MjEwNjM1MDUzM30.Xy5ZriNrN5u6lUYOXOMJ1HLcwPTyeoEGKNE3yLWp-B0', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrcnd4dm5mc3R2cmlpYmp3dXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NzQ1MzMsImV4cCI6MjEwNjM1MDUzM30.Xy5ZriNrN5u6lUYOXOMJ1HLcwPTyeoEGKNE3yLWp-B0'),
        body := '{}'::jsonb,
        timeout_milliseconds := 150000);
    exception when others then
      null; -- o evento fica na fila; o cron pega em ate 1 minuto
    end;
  end if;
end $$;
revoke execute on function public.evento_negocio_registrar(text, text, uuid, jsonb) from public, anon, authenticated;

create function public.evento_agente_reservar() returns jsonb language plpgsql set search_path = '' as $$
declare e public.eventos_negocio;
begin
  update public.eventos_negocio
     set estado = 'processando', tentativas = tentativas + 1, em_processo_desde = now(), erro = null
   where id = (
     select id from public.eventos_negocio
      where (estado = 'pendente' or (estado = 'processando' and em_processo_desde < now() - interval '5 minutes'))
        and tentativas < 3
      order by criado_em
      limit 1
      for update skip locked)
  returning * into e;
  if e.id is null then return null; end if;
  return to_jsonb(e);
end $$;

create function public.evento_agente_concluir(p_id uuid, p_erro text) returns void language sql set search_path = '' as $$
  update public.eventos_negocio
     set estado = case when p_erro is null then 'feito' when tentativas >= 3 then 'falhou' else 'pendente' end,
         erro = left(p_erro, 500),
         concluido_em = case when p_erro is null then now() else null end,
         em_processo_desde = null
   where id = p_id;
$$;
revoke execute on function public.evento_agente_reservar() from public, anon, authenticated;
revoke execute on function public.evento_agente_concluir(uuid, text) from public, anon, authenticated;

-- Gatilhos: acontecimentos que acordam os diretores. Dados so com numero e valores.
create function public.evento_orcamento_comercial() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'rascunho' then
    perform public.evento_negocio_registrar('orcamento.criado', 'comercial_orcamentos', new.id,
      jsonb_build_object('numero', new.numero, 'versao', new.versao, 'valor_total', new.valor_total));
  end if;
  return new;
end $$;
create trigger comercial_orcamentos_evento after insert on public.comercial_orcamentos
  for each row execute function public.evento_orcamento_comercial();

create function public.evento_pedido() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.evento_negocio_registrar('pedido.criado', 'pedidos', new.id,
    jsonb_build_object('numero', new.numero, 'valor_total', new.valor_total));
  return new;
end $$;
create trigger pedidos_evento after insert on public.pedidos
  for each row execute function public.evento_pedido();

-- Rede de seguranca: a cada minuto o despachante olha a fila (eventos que nao conseguiram acordar na hora).
select cron.schedule(
  'veos-agentes',
  '* * * * *',
  $$select net.http_post(
      url := 'https://vkrwxvnfstvriibjwuvw.supabase.co/functions/v1/agentes',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrcnd4dm5mc3R2cmlpYmp3dXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NzQ1MzMsImV4cCI6MjEwNjM1MDUzM30.Xy5ZriNrN5u6lUYOXOMJ1HLcwPTyeoEGKNE3yLWp-B0', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrcnd4dm5mc3R2cmlpYmp3dXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NzQ1MzMsImV4cCI6MjEwNjM1MDUzM30.Xy5ZriNrN5u6lUYOXOMJ1HLcwPTyeoEGKNE3yLWp-B0'),
      body := '{}'::jsonb,
      timeout_milliseconds := 150000
  )$$
);
