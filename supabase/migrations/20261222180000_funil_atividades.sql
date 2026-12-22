-- FUNIL COMERCIAL PROPRIO (CSO-05): agenda de atividades (ligacao, WhatsApp, e-mail, reuniao, visita, follow-up) ligada ao lead,
-- ao negocio (registros do Comercial) e/ou ao cliente, com lembrete. Leads e negocios continuam sendo os registros "lead" e
-- "oportunidade" do setor vendas (regras vivas e cadencias ja existentes). Nasce VAZIA: nenhum dado de exemplo.
-- O lembrete vira tarefa do responsavel (Radar/Hoje) e aviso no navegador (Web Push) pela varredura de 10 minutos.
-- Acesso so pela API (chave de servico); o navegador nao le a tabela direto.
-- Aditiva e reversivel: drop table public.atividades_comerciais_historico, public.atividades_comerciais;

create table public.atividades_comerciais (
  id uuid primary key default gen_random_uuid(),
  chave text unique,                                                     -- usuario:Idempotency-Key (clique repetido nao duplica)
  registro_id uuid references public.registros (id),                     -- lead ou negocio (opcional)
  cliente_id uuid references public.clientes (id),                       -- cliente (opcional)
  tipo text not null check (tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'visita', 'follow_up', 'outro')),
  titulo text not null check (length(titulo) between 2 and 200),
  quando timestamptz not null,
  duracao_min integer check (duracao_min is null or duracao_min between 5 and 720),
  responsavel uuid,                                                      -- pessoa do VEOS (auth user id); sem pessoa = quem criou
  lembrete_min integer check (lembrete_min is null or lembrete_min between 0 and 10080),
  lembrete_em timestamptz,                                               -- quando - lembrete_min (calculado na API)
  lembrete_enviado_em timestamptz,
  estado text not null default 'agendada' check (estado in ('agendada', 'feita', 'cancelada')),
  resultado text check (resultado is null or length(resultado) <= 2000),
  observacao text check (observacao is null or length(observacao) <= 2000),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  concluida_em timestamptz,
  concluida_por uuid
);
create index atividades_comerciais_quando on public.atividades_comerciais (estado, quando);
create index atividades_comerciais_registro on public.atividades_comerciais (registro_id) where registro_id is not null;
create index atividades_comerciais_cliente on public.atividades_comerciais (cliente_id) where cliente_id is not null;
create index atividades_comerciais_lembrete on public.atividades_comerciais (lembrete_em) where estado = 'agendada' and lembrete_enviado_em is null and lembrete_em is not null;

-- Historico imutavel: criacao, reagendamento, conclusao, cancelamento e lembrete enviado (antes/depois).
create table public.atividades_comerciais_historico (
  id bigint generated always as identity primary key,
  atividade_id uuid not null references public.atividades_comerciais (id),
  acao text not null check (acao in ('criada', 'alterada', 'feita', 'cancelada', 'lembrete')),
  antes jsonb,
  depois jsonb,
  usuario uuid,                                                          -- null = sistema (lembrete)
  em timestamptz not null default now()
);
create index atividades_comerciais_historico_atividade on public.atividades_comerciais_historico (atividade_id, em);
create trigger atividades_comerciais_historico_imutavel before update or delete on public.atividades_comerciais_historico for each row execute function public.recusar_alteracao();

alter table public.atividades_comerciais enable row level security;
alter table public.atividades_comerciais_historico enable row level security;
revoke all on table public.atividades_comerciais, public.atividades_comerciais_historico from anon, authenticated;
revoke all on sequence public.atividades_comerciais_historico_id_seq from anon, authenticated;
