-- Diagnostico do link do MCP: guarda COMO o cliente (ChatGPT, Claude, Muse...) bateu e falhou, sem guardar o segredo.
create table if not exists public.mcp_falhas (
  id bigserial primary key,
  em timestamptz not null default now(),
  metodo text, tamanho_segredo int, charset_ok boolean, partes int, user_agent text, motivo text
);
alter table public.mcp_falhas enable row level security;
revoke all on public.mcp_falhas from anon, authenticated;
