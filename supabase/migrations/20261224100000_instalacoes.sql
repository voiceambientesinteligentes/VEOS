-- INSTALACOES RESIDENCIAIS (24/12/2026): o dossie tecnico de cada imovel do cliente.
--   cliente 1-N imoveis 1-1 instalacao (com projeto, pedido/OS e orcamento opcionais)
--   ficha (jsonb) = modalidade, etapa, equipamentos com entidade e ponto na planta, rede, notas e passos feitos.
--   Cada gravacao vira uma REVISAO imutavel; arquivos (planta, backup, orcamento, evidencia) ficam no bucket privado
--   "instalacoes", em <cliente>/<sha256>: conteudo igual do mesmo cliente e guardado uma vez so e nunca cruza clientes.
--   A bancada do escritorio (127.0.0.1) troca o dossie com o VEOS por um acesso temporario de UMA instalacao.
-- So a Edge Function "api" le e grava (RLS sem policy).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('instalacoes', 'instalacoes', false, 52428800, null)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- imoveis do cliente
create table public.imoveis (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id),
  nome text not null check (length(nome) between 2 and 120),
  endereco text check (endereco is null or length(endereco) <= 300),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  unique (id, cliente_id)
);
create unique index imoveis_cliente_nome on public.imoveis (cliente_id, lower(nome));

-- ---------------------------------------------------------------- instalacoes
create sequence public.instalacao_codigo_seq;
create sequence public.instalacao_codigo_teste_seq;

create table public.instalacoes (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  cliente_id uuid not null references public.clientes (id),
  imovel_id uuid not null unique,
  projeto_id uuid references public.projetos (id),
  pedido_id uuid references public.pedidos (id),
  orcamento_id uuid references public.comercial_orcamentos (id),
  modo text not null check (modo in ('Zigbee local', 'Alexa nativa', 'Assist local com satélite de voz')),
  etapa text not null default 'Planejada' check (etapa in ('Planejada', 'Em bancada', 'Pronta para visita', 'Instalada', 'Aceita')),
  revisao integer not null default 1 check (revisao >= 1),
  ficha jsonb not null check (jsonb_typeof(ficha) = 'object'),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (imovel_id, cliente_id) references public.imoveis (id, cliente_id)  -- imovel do MESMO cliente
);
create index instalacoes_cliente on public.instalacoes (cliente_id);
create index instalacoes_projeto on public.instalacoes (projeto_id) where projeto_id is not null;
create index instalacoes_pedido on public.instalacoes (pedido_id) where pedido_id is not null;
create trigger instalacoes_numerar before insert on public.instalacoes
  for each row execute function public.numerar('codigo', 'INS-', 'instalacao_codigo');

create table public.instalacao_revisoes (
  instalacao_id uuid not null references public.instalacoes (id),
  revisao integer not null,
  chave text not null,
  ficha jsonb not null,
  origem text not null default 'veos' check (origem in ('veos', 'bancada', 'ia')),
  estacao text check (estacao is null or length(estacao) <= 80),
  resumo text check (resumo is null or length(resumo) <= 300),
  usuario uuid not null,
  em timestamptz not null default now(),
  primary key (instalacao_id, revisao),
  unique (instalacao_id, chave)          -- repetir o mesmo envio devolve a mesma revisao
);
create trigger instalacao_revisoes_imutavel before update or delete on public.instalacao_revisoes
  for each row execute function public.recusar_alteracao();

create table public.instalacao_arquivos (
  id uuid primary key default gen_random_uuid(),
  instalacao_id uuid not null references public.instalacoes (id),
  tipo text not null check (tipo in ('Planta', 'Backup', 'Orçamento', 'Evidência')),
  nome text not null check (length(nome) between 1 and 200),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  tamanho bigint not null check (tamanho > 0),
  mime text not null default 'application/octet-stream' check (length(mime) <= 100),
  caminho text check (caminho is null or caminho ~ '^[0-9a-f-]{36}/[0-9a-f]{64}$'),   -- nulo = grande demais para a nuvem: esta so na bancada
  revisao integer not null,                                                            -- revisao da ficha quando o arquivo entrou
  detalhe jsonb not null default '{}'::jsonb,                                          -- backup: versao do HA, restauracao testada, observacao
  enviado_por uuid not null,
  enviado_em timestamptz not null default now(),
  unique (instalacao_id, tipo, sha256)
);
create index instalacao_arquivos_caminho on public.instalacao_arquivos (caminho) where caminho is not null;

create table public.instalacao_eventos (
  id bigint generated always as identity primary key,
  instalacao_id uuid not null references public.instalacoes (id),
  tipo text not null check (length(tipo) <= 40),
  texto text not null check (length(texto) between 1 and 400),
  usuario uuid,
  em timestamptz not null default now()
);
create index instalacao_eventos_inst on public.instalacao_eventos (instalacao_id, id desc);
create trigger instalacao_eventos_imutavel before update or delete on public.instalacao_eventos
  for each row execute function public.recusar_alteracao();

-- ---------------------------------------------------------------- protocolo ausente -> e-mail pela Caixa de saida
create table public.instalacao_solicitacoes (
  id uuid primary key default gen_random_uuid(),
  instalacao_id uuid not null references public.instalacoes (id),
  modelo text not null check (length(modelo) between 2 and 200),
  funcao text not null check (length(funcao) between 2 and 200),
  detalhe text check (detalhe is null or length(detalhe) <= 2000),
  mensagem_id uuid references public.mensagens_saida (id),
  estado text not null default 'aberta' check (estado in ('aberta', 'resolvida')),
  retorno text check (retorno is null or length(retorno) <= 2000),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  resolvida_em timestamptz
);
create unique index instalacao_solicitacoes_abertas on public.instalacao_solicitacoes (instalacao_id, lower(modelo), lower(funcao)) where estado = 'aberta';

create table public.instalacao_config (
  id text primary key default 'geral' check (id in ('geral', 'teste')),
  destinatario_protocolos text check (destinatario_protocolos is null or destinatario_protocolos ~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$'),
  atualizado_por uuid,
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- acesso da bancada (um por instalacao, com prazo)
create table public.bancada_acessos (
  id uuid primary key default gen_random_uuid(),
  instalacao_id uuid not null references public.instalacoes (id),
  codigo_hash text not null unique check (codigo_hash ~ '^[0-9a-f]{64}$'),
  codigo_expira_em timestamptz not null,
  token_hash text unique check (token_hash is null or token_hash ~ '^[0-9a-f]{64}$'),
  expira_em timestamptz,
  revogado_em timestamptz,
  estacao text check (estacao is null or length(estacao) <= 80),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  ultimo_uso timestamptz,
  revisao_sincronizada integer,
  sincronizado_em timestamptz
);
create index bancada_acessos_inst on public.bancada_acessos (instalacao_id, criado_em desc);

alter table public.imoveis enable row level security;
alter table public.instalacoes enable row level security;
alter table public.instalacao_revisoes enable row level security;
alter table public.instalacao_arquivos enable row level security;
alter table public.instalacao_eventos enable row level security;
alter table public.instalacao_solicitacoes enable row level security;
alter table public.instalacao_config enable row level security;
alter table public.bancada_acessos enable row level security;
revoke all on public.imoveis, public.instalacoes, public.instalacao_revisoes, public.instalacao_arquivos, public.instalacao_eventos,
  public.instalacao_solicitacoes, public.instalacao_config, public.bancada_acessos from anon, authenticated;
revoke all on sequence public.instalacao_codigo_seq, public.instalacao_codigo_teste_seq from anon, authenticated;

-- ---------------------------------------------------------------- criar (ou abrir a que ja existe no imovel)
-- p: {usuario, cliente_id, imovel_id? | imovel_nome, imovel_endereco?, projeto_id?, pedido_id?, orcamento_id?, ficha, chave}
create function public.instalacao_criar(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v_cli uuid := (p ->> 'cliente_id')::uuid; v_im uuid := (p ->> 'imovel_id')::uuid; v_usr uuid := (p ->> 'usuario')::uuid; k public.instalacoes;
begin
  -- fila por cliente: dois cliques ao mesmo tempo nao criam dois imoveis nem duas instalacoes
  perform 1 from public.clientes where id = v_cli for update;
  if not found then raise exception 'cliente inexistente'; end if;
  if v_im is null then
    select id into v_im from public.imoveis where cliente_id = v_cli and lower(nome) = lower(trim(p ->> 'imovel_nome'));
    if v_im is null then
      insert into public.imoveis (cliente_id, nome, endereco, criado_por) values (v_cli, trim(p ->> 'imovel_nome'), p ->> 'imovel_endereco', v_usr) returning id into v_im;
    end if;
  elsif not exists (select 1 from public.imoveis where id = v_im and cliente_id = v_cli) then
    raise exception 'este imóvel não é deste cliente';
  end if;
  select * into k from public.instalacoes where imovel_id = v_im;
  if k.id is not null then return jsonb_build_object('id', k.id, 'codigo', k.codigo, 'imovel_id', v_im, 'revisao', k.revisao, 'repetido', true); end if;
  insert into public.instalacoes (cliente_id, imovel_id, projeto_id, pedido_id, orcamento_id, modo, ficha, criado_por)
  values (v_cli, v_im, (p ->> 'projeto_id')::uuid, (p ->> 'pedido_id')::uuid, (p ->> 'orcamento_id')::uuid, p -> 'ficha' ->> 'modo', p -> 'ficha', v_usr)
  returning * into k;
  insert into public.instalacao_revisoes (instalacao_id, revisao, chave, ficha, origem, resumo, usuario)
  values (k.id, 1, p ->> 'chave', k.ficha, coalesce(p ->> 'origem', 'veos'), 'Instalação preparada', v_usr);
  return jsonb_build_object('id', k.id, 'codigo', k.codigo, 'imovel_id', v_im, 'revisao', 1, 'repetido', false);
end $$;

-- Grava uma revisao nova. Mesma chave ou mesmo conteudo = devolve a que existe; base antiga = conflito (nada e gravado).
-- p: {id, base, chave, ficha, usuario, origem?, estacao?, resumo?}
create function public.instalacao_salvar(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare k public.instalacoes; v_rev integer;
begin
  select * into k from public.instalacoes where id = (p ->> 'id')::uuid for update;
  if k.id is null then raise exception 'instalação inexistente'; end if;
  select revisao into v_rev from public.instalacao_revisoes where instalacao_id = k.id and chave = p ->> 'chave';
  if v_rev is not null then return jsonb_build_object('revisao', v_rev, 'atual', k.revisao, 'repetido', true); end if;
  if k.ficha = p -> 'ficha' then return jsonb_build_object('revisao', k.revisao, 'atual', k.revisao, 'repetido', true); end if;
  if (p ->> 'base')::integer is distinct from k.revisao then return jsonb_build_object('conflito', true, 'atual', k.revisao, 'base', (p ->> 'base')::integer); end if;
  update public.instalacoes set ficha = p -> 'ficha', modo = p -> 'ficha' ->> 'modo', etapa = p -> 'ficha' ->> 'etapa', revisao = k.revisao + 1, atualizado_em = now()
    where id = k.id returning revisao into v_rev;
  insert into public.instalacao_revisoes (instalacao_id, revisao, chave, ficha, origem, estacao, resumo, usuario)
  values (k.id, v_rev, p ->> 'chave', p -> 'ficha', coalesce(p ->> 'origem', 'veos'), p ->> 'estacao', p ->> 'resumo', (p ->> 'usuario')::uuid);
  return jsonb_build_object('revisao', v_rev, 'atual', v_rev, 'repetido', false);
end $$;

-- Troca o codigo de uso unico (10 min) pelo acesso da estacao. Uma vez so.
create function public.bancada_parear(p_codigo_hash text, p_token_hash text, p_estacao text, p_dias integer) returns jsonb
language plpgsql set search_path = '' as $$
declare a public.bancada_acessos;
begin
  update public.bancada_acessos set token_hash = p_token_hash, estacao = left(p_estacao, 80), expira_em = now() + make_interval(days => p_dias), ultimo_uso = now()
    where codigo_hash = p_codigo_hash and token_hash is null and revogado_em is null and codigo_expira_em > now()
    returning * into a;
  if a.id is null then return null; end if;
  return jsonb_build_object('id', a.id, 'instalacao_id', a.instalacao_id, 'expira_em', a.expira_em);
end $$;

revoke execute on function public.instalacao_criar(jsonb), public.instalacao_salvar(jsonb), public.bancada_parear(text, text, text, integer) from public, anon, authenticated;
