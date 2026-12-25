-- AVISOS DA META (25/12/2026): mensagens e avisos do WhatsApp e do Instagram da VOICE. Entram pela funcao "meta"
-- (assinatura da Meta conferida). Dado pessoal: RLS sem policy, so o servidor le (a api mostra so para a direcao).
-- Reversivel: drop table public.meta_eventos;
create table public.meta_eventos (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique check (length(chave) = 64), -- resumo do aviso: o reenvio da Meta nao entra duas vezes
  canal text not null check (canal in ('whatsapp', 'instagram')),
  tipo text not null check (tipo in ('mensagem', 'eco', 'situacao', 'comentario', 'mencao', 'botao', 'conta', 'outro')),
  conta text check (length(conta) <= 60),
  contato text check (length(contato) <= 80),
  nome text check (length(nome) <= 200),
  texto text check (length(texto) <= 4000),
  detalhe text check (length(detalhe) <= 60),
  provedor_id text check (length(provedor_id) <= 300),
  dados jsonb,
  ocorrido_em timestamptz not null,
  recebido_em timestamptz not null default now()
);
create index meta_eventos_recentes on public.meta_eventos (ocorrido_em desc);
create index meta_eventos_contato on public.meta_eventos (canal, contato, ocorrido_em desc);
alter table public.meta_eventos enable row level security;
revoke all on public.meta_eventos from public, anon, authenticated;
