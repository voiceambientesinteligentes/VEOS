-- Estimativas do Zoho que o dono apagou das listas do VEOS (31/12/2026). So o VEOS deixa de mostrar: o Zoho e o espelho
-- ficam intactos, e apagar a linha daqui traz a estimativa de volta. Aditiva. Reversivel: drop table public.zoho_ocultos;
create table if not exists public.zoho_ocultos (
  zoho_id text primary key,
  numero text,
  motivo text not null check (length(motivo) between 3 and 500),
  por uuid,
  em timestamptz not null default now()
);
alter table public.zoho_ocultos enable row level security;
revoke all on public.zoho_ocultos from anon, authenticated;
grant all on public.zoho_ocultos to service_role;
