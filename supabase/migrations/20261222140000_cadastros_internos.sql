-- CADASTROS INTERNOS · AGUARDANDO PUBLICAÇÃO. Catálogo TIPADO de cadastros que a empresa preenche pelo uso (funções, colaboradores,
-- certificados, pauta editorial, integrações, reuniões...). Nasce VAZIO: nenhum dado de exemplo é gravado. O catálogo de tipos e as regras
-- de campos ficam no código (domain/cadastros.js, copiado para _shared/dominio); aqui ficam só os registros e o histórico.
-- Privacidade (aplicada na API, que usa a chave de serviço): direção vê tudo; cada diretoria vê só o seu setor; tipos sensíveis (LGPD) só direção e setor dono.
-- Aditiva e reversível: drop table public.cadastros_historico, public.cadastros;

create table public.cadastros (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (length(tipo) between 3 and 60),               -- id do tipo no catálogo (validado na API)
  setor_id text not null references public.setores (id),                  -- diretoria dona do tipo
  titulo text not null check (length(titulo) between 2 and 200),
  dados jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 20000),
  responsavel uuid,                                                       -- pessoa do VEOS responsável (opcional)
  validade date,                                                          -- copiada do campo de validade do tipo, para os avisos de vencimento
  estado text not null default 'ativo' check (estado in ('ativo', 'arquivado')),   -- arquivar em vez de apagar
  ambiente text not null default 'producao' check (ambiente in ('producao', 'demonstracao', 'homologacao', 'simulacao')),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index cadastros_tipo_estado on public.cadastros (tipo, estado, atualizado_em desc);
create index cadastros_setor on public.cadastros (setor_id, estado);
create index cadastros_validade on public.cadastros (validade) where validade is not null and estado = 'ativo';

-- Histórico imutável de cada criação, alteração e arquivamento (guarda o antes e o depois).
create table public.cadastros_historico (
  id bigint generated always as identity primary key,
  cadastro_id uuid not null references public.cadastros (id),
  acao text not null check (acao in ('criado', 'atualizado', 'arquivado')),
  dados_antes jsonb,
  dados_depois jsonb,
  usuario uuid not null,
  nota text check (nota is null or length(nota) <= 800),
  em timestamptz not null default now()
);
create index cadastros_historico_cadastro on public.cadastros_historico (cadastro_id, em);

create trigger cadastros_historico_imutavel before update or delete on public.cadastros_historico for each row execute function public.recusar_alteracao();
alter table public.cadastros enable row level security;
alter table public.cadastros_historico enable row level security;
revoke all on table public.cadastros, public.cadastros_historico from anon, authenticated;
