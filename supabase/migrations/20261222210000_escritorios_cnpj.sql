-- ESCRITORIOS PELO CNPJ (CSO-17): lista de escritorios de arquitetura (CNAE 7111-1/00) e design de interiores (7410-2/02),
-- principal OU secundario, situacao ATIVA, da regiao configurada (padrao: SC inteiro), tirada dos dados abertos do CNPJ da
-- Receita Federal. Gravada pelo job mensal do GitHub Actions (scripts/cnpj-escritorios.mjs, upsert por CNPJ, idempotente).
-- So dados publicos de empresa da Receita. Nasce VAZIA: nenhum dado de exemplo.
-- Quem saiu da lista (baixou, mudou de CNAE ou de cidade) fica com situacao "fora_da_lista" na rodada completa seguinte.
-- "Virar lead" (POST /prospeccao/escritorios/:cnpj/lead) cria o registro "lead" do Comercial e anota aqui o id.
-- Acesso so pela API (chave de servico); o navegador nao le a tabela direto.
-- Aditiva e reversivel: drop function public.escritorios_cnpj_municipios(); drop table public.escritorios_cnpj_rodadas, public.escritorios_cnpj;

create table public.escritorios_cnpj (
  cnpj text primary key check (cnpj ~ '^\d{14}$'),
  cnpj_basico text not null check (cnpj_basico ~ '^\d{8}$'),
  matriz boolean not null default true,
  razao_social text,
  nome_fantasia text,
  area text not null check (area in ('arquitetura', 'interiores', 'ambos')),
  cnae_principal text not null check (cnae_principal ~ '^\d{7}$'),
  cnaes_secundarios text[] not null default '{}',
  uf text not null check (uf ~ '^[A-Z]{2}$'),
  municipio_codigo text,                                                 -- codigo de municipio da Receita (tabela Municipios)
  municipio text,                                                        -- nome, como a Receita escreve (maiusculas)
  bairro text,
  logradouro text,
  cep text,
  telefones text[] not null default '{}',                                -- "(47) 3333-4444"
  email text,
  tem_telefone boolean generated always as (cardinality(telefones) > 0) stored,
  tem_email boolean generated always as (email is not null) stored,
  data_inicio date,
  situacao text not null default 'ativa' check (situacao in ('ativa', 'fora_da_lista')),
  porte text check (porte is null or porte in ('nao_informado', 'micro', 'pequeno', 'demais')),
  busca text not null default '',                                        -- nomes/bairro/cidade sem acento e minusculos (filtro por texto)
  competencia text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'), -- AAAA-MM da publicacao da Receita
  atualizado_em timestamptz not null default now(),
  lead_registro_id uuid references public.registros (id),                -- lead criado no Comercial (o job nunca mexe nestas 3)
  lead_em timestamptz,
  lead_por uuid
);
create index escritorios_cnpj_lista on public.escritorios_cnpj (situacao, municipio, razao_social);
create index escritorios_cnpj_competencia on public.escritorios_cnpj (competencia);

-- Cada rodada do job (para a tela mostrar de quando e a lista e quantos vieram).
create table public.escritorios_cnpj_rodadas (
  id bigint generated always as identity primary key,
  competencia text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  regiao jsonb not null,
  completa boolean not null,                                             -- false = rodada parcial (teste com limite/arquivos escolhidos)
  linhas_lidas bigint not null default 0,
  encontrados integer not null default 0,
  gravados integer not null default 0,
  sairam integer not null default 0,
  iniciada_em timestamptz not null,
  concluida_em timestamptz not null default now()
);

-- Contagem por cidade (filtro da tela). Chamada so pela API com a chave de servico.
create function public.escritorios_cnpj_municipios()
returns table (municipio text, total bigint)
language sql stable
set search_path = public
as $$
  select e.municipio, count(*) from public.escritorios_cnpj e
   where e.situacao = 'ativa' and e.municipio is not null
   group by e.municipio
   order by count(*) desc, e.municipio;
$$;

alter table public.escritorios_cnpj enable row level security;
alter table public.escritorios_cnpj_rodadas enable row level security;
revoke all on table public.escritorios_cnpj, public.escritorios_cnpj_rodadas from anon, authenticated;
revoke all on sequence public.escritorios_cnpj_rodadas_id_seq from anon, authenticated;
revoke execute on function public.escritorios_cnpj_municipios() from public, anon, authenticated;
