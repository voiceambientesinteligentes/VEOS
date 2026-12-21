-- TOUR GUIADO do primeiro acesso: progresso por pessoa. Aditiva e reversível (drop table).
create table public.tour_progresso (
  user_id uuid not null,
  passo_id text not null check (length(passo_id) between 2 and 40),
  estado text not null check (estado in ('concluido', 'pulado')),
  em timestamptz not null default now(),
  primary key (user_id, passo_id)
);
create table public.tour_estado (
  user_id uuid primary key,
  iniciado_em timestamptz not null default now(),
  dispensado_ate timestamptz,
  concluido_em timestamptz
);
alter table public.tour_progresso enable row level security;
alter table public.tour_estado enable row level security;
revoke all on table public.tour_progresso, public.tour_estado from anon, authenticated;
