-- CAIXA DA TECNOLOGIA (25/12/2026): e-mails enviados a tecnologia@, so com pedidos de melhoria do VEOS, fora do Gmail do
-- dia a dia. Entram pela funcao "correio" (assinatura conferida); a api le e marca como feito. RLS sem policy: so o servidor.
-- Reversivel: drop table public.correio_tecnologia; (o balde "correio" fica vazio).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('correio', 'correio', false, 15728640, null)
on conflict (id) do nothing;

create table public.correio_tecnologia (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique check (length(chave) between 16 and 100), -- resumo da assinatura: o mesmo e-mail nao entra duas vezes
  de text not null check (length(de) <= 320),
  para text not null check (length(para) <= 320),
  assunto text not null default '' check (length(assunto) <= 300),
  texto text not null default '' check (length(texto) <= 100000),
  anexos jsonb not null default '[]' check (jsonb_typeof(anexos) = 'array'), -- [{nome, mime, tamanho, caminho}]
  tipo text not null default 'mensagem' check (tipo in ('mensagem', 'aviso')), -- aviso = o proprio VEOS avisando de um pedido que ja esta na fila
  estado text not null default 'nova' check (estado in ('nova', 'feita')),
  resposta text check (resposta is null or length(resposta) <= 2000),
  feita_por uuid,
  feita_em timestamptz,
  teste boolean not null default false,
  recebido_em timestamptz not null default now(),
  check ((estado = 'feita') = (feita_em is not null))
);
create index correio_tecnologia_fila on public.correio_tecnologia (teste, estado, recebido_em desc);
alter table public.correio_tecnologia enable row level security;
revoke all on public.correio_tecnologia from public, anon, authenticated;
