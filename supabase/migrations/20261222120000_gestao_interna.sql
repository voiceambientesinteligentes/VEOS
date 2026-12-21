-- GESTÃO INTERNA (lote G) · AGUARDANDO PUBLICAÇÃO. Módulo TRANSVERSAL e independente: demandas internas, comentários,
-- atas e revisão semanal de metas. NÃO cria ordens de serviço, atendimento, processos financeiros ou comerciais
-- (seção 5 adiada): os tipos de demanda são só solicitação, tarefa, projeto interno, decisão e incidente do sistema.
-- Aditiva e reversível: drop table public.metas_revisoes, ata_acoes, atas, demandas_comentarios, demandas_historico, demandas; drop sequence demanda_seq, ata_seq.

create sequence if not exists public.demanda_seq;
create sequence if not exists public.ata_seq;

create table public.demandas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default ('DEM-' || lpad(nextval('public.demanda_seq')::text, 5, '0')),
  tipo text not null check (tipo in ('solicitacao', 'tarefa', 'projeto_interno', 'decisao', 'incidente_sistema')),
  titulo text not null check (length(titulo) between 3 and 200),
  descricao text check (descricao is null or length(descricao) <= 4000),
  setor_id text not null references public.setores (id),                 -- diretoria responsável pela demanda
  principal_id uuid references public.demandas (id),                    -- demanda principal (subtarefas)
  responsavel uuid,                                                      -- pessoa; nulo = sem responsável (aparece nas exceções)
  solicitante uuid not null,
  prioridade text not null default 'normal' check (prioridade in ('baixa', 'normal', 'alta')),
  prazo date,
  estado text not null default 'triagem' check (estado in ('triagem', 'atribuida', 'aceita', 'andamento', 'bloqueada', 'revisao', 'encerrada', 'reaberta')),
  bloqueio_motivo text check (bloqueio_motivo is null or length(bloqueio_motivo) <= 500),
  criterio_de_aceite text check (criterio_de_aceite is null or length(criterio_de_aceite) <= 600),
  evidencia text check (evidencia is null or length(evidencia) <= 1500),
  origem text not null default 'manual' check (origem in ('manual', 'ata', 'meta', 'agente')),
  ambiente text not null default 'producao' check (ambiente in ('producao', 'demonstracao', 'homologacao', 'simulacao')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  encerrado_em timestamptz
);
create index demandas_estado on public.demandas (estado, prazo);
create index demandas_setor on public.demandas (setor_id, estado);
create index demandas_responsavel on public.demandas (responsavel) where responsavel is not null;

create table public.demandas_historico (
  id bigint generated always as identity primary key,
  demanda_id uuid not null references public.demandas (id),
  de_estado text,
  para_estado text not null,
  usuario uuid not null,
  nota text check (nota is null or length(nota) <= 800),
  em timestamptz not null default now()
);
create index demandas_historico_demanda on public.demandas_historico (demanda_id, em);

create table public.demandas_comentarios (
  id uuid primary key default gen_random_uuid(),
  demanda_id uuid not null references public.demandas (id),
  autor uuid not null,
  texto text not null check (length(texto) between 1 and 2000),
  mencoes text[] not null default '{}',                                  -- setores citados com @ (ex.: @cfo)
  em timestamptz not null default now()
);
create index demandas_comentarios_demanda on public.demandas_comentarios (demanda_id, em);

create table public.atas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default ('ATA-' || lpad(nextval('public.ata_seq')::text, 4, '0')),
  titulo text not null check (length(titulo) between 3 and 200),
  tipo text not null default 'semanal' check (tipo in ('semanal', 'conselho', 'outra')),
  reuniao_em timestamptz not null,
  participantes text[] not null default '{}',                            -- setores presentes
  ausentes text[] not null default '{}',                                 -- ausência de parecer é registrada, nunca vira aprovação
  pauta text check (pauta is null or length(pauta) <= 4000),
  resumo text check (resumo is null or length(resumo) <= 6000),
  divergencias text check (divergencias is null or length(divergencias) <= 3000),
  reservado_ao_fundador text check (reservado_ao_fundador is null or length(reservado_ao_fundador) <= 3000), -- itens que só o fundador decide
  estado text not null default 'rascunho' check (estado in ('rascunho', 'revisada')),
  criado_por uuid not null,
  revisado_por uuid,
  revisado_em timestamptz,
  ambiente text not null default 'producao' check (ambiente in ('producao', 'demonstracao', 'homologacao', 'simulacao')),
  criado_em timestamptz not null default now()
);

-- Decisões e ações da ata. Uma ata NÃO aprova política: 'decisao' é registro; 'acao' vira demanda rastreável ao revisar a ata.
create table public.ata_acoes (
  id uuid primary key default gen_random_uuid(),
  ata_id uuid not null references public.atas (id),
  tipo text not null check (tipo in ('decisao', 'acao')),
  texto text not null check (length(texto) between 3 and 600),
  setor_id text references public.setores (id),
  prazo date,
  demanda_id uuid references public.demandas (id),
  unique (ata_id, texto)
);

create table public.metas_revisoes (
  id uuid primary key default gen_random_uuid(),
  meta_ref text not null check (length(meta_ref) between 2 and 80),      -- identificador estável da meta (ex.: id do item do plano)
  setor_id text not null references public.setores (id),
  titulo text not null check (length(titulo) between 3 and 200),
  unidade text check (unidade is null or length(unidade) <= 30),
  valor_planejado numeric,                                               -- nulo = sem dado (NUNCA exibido como zero)
  valor_realizado numeric,
  fonte text not null check (length(fonte) between 3 and 300),
  data_referencia date not null,
  confianca text not null check (confianca in ('alta', 'media', 'baixa')),
  explicacao text check (explicacao is null or length(explicacao) <= 1500),
  plano_de_acao text check (plano_de_acao is null or length(plano_de_acao) <= 1500),
  proposta boolean not null default true,                                -- meta PROPOSTA x vigente: nunca misturar
  ambiente text not null default 'producao' check (ambiente in ('producao', 'demonstracao', 'homologacao', 'simulacao')),
  registrado_por uuid not null,
  em timestamptz not null default now()
);
create index metas_revisoes_ref on public.metas_revisoes (meta_ref, data_referencia desc);

-- Histórico imutável das demandas; RLS ligado e sem concessão a anon/authenticated (a API usa a chave de serviço).
create trigger demandas_historico_imutavel before update or delete on public.demandas_historico for each row execute function public.recusar_alteracao();
alter table public.demandas enable row level security;
alter table public.demandas_historico enable row level security;
alter table public.demandas_comentarios enable row level security;
alter table public.atas enable row level security;
alter table public.ata_acoes enable row level security;
alter table public.metas_revisoes enable row level security;
revoke all on table public.demandas, public.demandas_historico, public.demandas_comentarios, public.atas, public.ata_acoes, public.metas_revisoes from anon, authenticated;
