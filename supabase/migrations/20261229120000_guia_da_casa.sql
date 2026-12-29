-- GUIA DA CASA (29/12/2026): o link privado que o cliente abre no celular (frases da Alexa por ambiente e a planta).
-- Um codigo por casa. O banco guarda o hash (para achar) e o codigo cifrado (para mostrar o mesmo link a equipe).
-- Desligar vale na hora; ligar de novo com outro codigo invalida o antigo. So a Edge Function "api" le e grava.
create table if not exists public.instalacao_guias (
  instalacao_id uuid primary key references public.instalacoes (id),
  codigo_hash text not null unique check (codigo_hash ~ '^[0-9a-f]{64}$'),
  codigo_cifrado text not null check (length(codigo_cifrado) <= 400),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  desligado_em timestamptz,
  acessos integer not null default 0 check (acessos >= 0),
  ultimo_acesso timestamptz
);
alter table public.instalacao_guias enable row level security;
revoke all on public.instalacao_guias from anon, authenticated;

-- abre pelo codigo: conta o acesso e devolve a casa; codigo errado ou desligado devolve nulo
create or replace function public.guia_abrir(p_hash text) returns uuid
language sql set search_path = '' as $$
  update public.instalacao_guias set acessos = acessos + 1, ultimo_acesso = now()
  where codigo_hash = p_hash and desligado_em is null returning instalacao_id;
$$;
revoke execute on function public.guia_abrir(text) from public, anon, authenticated;
grant execute on function public.guia_abrir(text) to service_role;
