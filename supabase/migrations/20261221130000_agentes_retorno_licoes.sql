-- RETORNO E LICOES: o Fernando avalia cada parecer dos diretores-agentes (util / errado / alarme falso) e as licoes
-- aprovadas por ele viram instrucao nos proximos pareceres e respostas do setor. O agente NAO reescreve as proprias
-- instrucoes: so o dono aprova o que passa a valer.
create table public.pareceres_feedback (
  id uuid primary key default gen_random_uuid(),
  parecer_id uuid not null references public.pareceres_agentes (id),
  avaliacao text not null check (avaliacao in ('util', 'errado', 'alarme_falso')),
  motivo text check (motivo is null or length(motivo) <= 600),
  usuario uuid not null,
  em timestamptz not null default now(),
  unique (parecer_id, usuario)
);
alter table public.pareceres_feedback enable row level security;

create table public.licoes_agentes (
  id uuid primary key default gen_random_uuid(),
  setor_id text not null references public.setores (id),
  texto text not null check (length(texto) between 10 and 600),
  origem text not null check (origem in ('retorno', 'dono')),
  parecer_id uuid references public.pareceres_agentes (id),
  estado text not null default 'proposta' check (estado in ('proposta', 'aprovada', 'rejeitada')),
  criado_por uuid,
  decidido_por uuid,
  criado_em timestamptz not null default now(),
  decidido_em timestamptz
);
create unique index licoes_agentes_parecer on public.licoes_agentes (parecer_id) where parecer_id is not null;
create index licoes_agentes_setor on public.licoes_agentes (setor_id, estado);
alter table public.licoes_agentes enable row level security;
