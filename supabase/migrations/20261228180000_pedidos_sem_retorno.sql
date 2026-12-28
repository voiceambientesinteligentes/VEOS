-- NENHUM PEDIDO SEM RETORNO (28/12/2026, pedido do Fernando). Antes, o aviso ao Claude Code so saia quando a IA lembrava de
-- pedir a funcao nova, e um e-mail que falhasse ficava em silencio. Agora o VEOS confere sozinho cada pedido (no painel e no
-- conector do Muse/Claude), guarda aqui o que nao saiu, manda o e-mail de novo ate ele CHEGAR em tecnologia@ e avisa o dono do
-- pedido quando ele nao sai e quando fica pronto. Uma linha por demanda "[FUNCAO NOVA]". RLS sem policy: so o servidor.
-- Aditiva. Reversivel: drop table public.pedidos_avisos; alter table public.mcp_chamadas drop column pedido, drop column vazio;
-- alter table public.mcp_falhas drop column link_id.
create table public.pedidos_avisos (
  demanda_id uuid primary key references public.demandas (id) on delete cascade,
  chaves text[] not null check (cardinality(chaves) between 1 and 60), -- demanda:<id> | painel:<pergunta> | conector:<link>:<chamada>
  vezes integer not null default 1,                                    -- quantas vezes ele pediu a mesma coisa
  tipo text not null default 'pedido' check (tipo in ('pedido', 'nao_fez', 'erro', 'sem_funcao', 'pela_metade', 'reclamacao', 'nao_achou', 'sem_resposta')),
  origem text not null check (length(origem) between 2 and 60),       -- IA do painel, Muse, Claude, ChatGPT, tela
  pedido text not null check (length(pedido) between 1 and 1000),     -- com as palavras dele
  motivo text check (motivo is null or length(motivo) <= 1000),       -- por que nao saiu
  autor uuid not null,                                                -- de quem e o pedido (e quem recebe o retorno)
  teste boolean not null default false,                               -- robo: nao manda e-mail nem aviso
  criado_em timestamptz not null default now(),
  -- o aviso ao Claude Code (caixa tecnologia@)
  email_em timestamptz,                                               -- saiu
  email_chegou_em timestamptz,                                        -- entrou na caixa: so ai o aviso esta garantido
  email_tentado_em timestamptz,
  email_tentativas integer not null default 0,
  email_erro text check (email_erro is null or length(email_erro) <= 300),
  -- o retorno ao dono
  avisado_em timestamptz,                                             -- soube que nao saiu
  resolvido_em timestamptz,
  resolucao text check (resolucao is null or length(resolucao) <= 1500),
  contado_em timestamptz,                                             -- a IA (ou o aviso no aparelho) contou que ficou pronto
  visto_em timestamptz                                                -- ele viu na tela
);
create index pedidos_avisos_abertos on public.pedidos_avisos (criado_em desc) where resolvido_em is null;
create index pedidos_avisos_chaves on public.pedidos_avisos using gin (chaves);
create index pedidos_avisos_autor on public.pedidos_avisos (autor, resolvido_em desc);
alter table public.pedidos_avisos enable row level security;
revoke all on public.pedidos_avisos from public, anon, authenticated;

-- o conector passa a dizer QUAL era o pedido e se a busca voltou vazia (e uma linha por ferramenta chamada, mesmo quando da certo)
alter table public.mcp_chamadas add column if not exists pedido text check (pedido is null or length(pedido) <= 500),
  add column if not exists vazio boolean;
-- link que ja valeu e venceu: da para avisar o dono em vez de recusar calado
alter table public.mcp_falhas add column if not exists link_id uuid;

-- pedidos que ja estao na fila entram com o aviso como entregue (o e-mail deles chegou)
insert into public.pedidos_avisos (demanda_id, chaves, origem, pedido, autor, criado_em, email_em, email_chegou_em, email_tentativas, avisado_em)
select d.id, array['demanda:' || d.id], 'IA', left(btrim(replace(d.titulo, '[FUNÇÃO NOVA]', '')), 1000), d.solicitante, d.criado_em, d.criado_em, d.criado_em, 1, d.criado_em
from public.demandas d
where d.titulo like '[FUNÇÃO NOVA]%' and d.estado not in ('encerrada', 'cancelada') and d.solicitante not in (select public.usuarios_teste())
on conflict do nothing;
