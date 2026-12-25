-- CADASTRO COMPLETO DO CLIENTE (25/12/2026): dados da obra e da familia, pessoas do projeto, planta, projetos, orcamento de
-- terceiros, contrato e fotos, tudo na ficha do cliente. O checklist e calculado na aplicacao (dominio cadastro_cliente.js).
--   clientes.cadastro   campos extras {campo: texto, pessoas: [...], dispensados: {item: {em, por}}}
--   cliente_arquivos    arquivo no bucket privado "instalacoes" em <cliente>/<sha256> (o MESMO objeto serve a pasta da casa),
--                       ou so um link https, ou so o registro (orcamento de terceiros falado, sem papel)
-- Dados pessoais: so a Edge Function "api" le e grava (RLS sem policy). O historico guarda o NOME dos campos, nunca o valor.
alter table public.clientes add column cadastro jsonb not null default '{}'::jsonb
  check (jsonb_typeof(cadastro) = 'object' and octet_length(cadastro::text) <= 60000);

create table public.cliente_arquivos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id),
  tipo text not null check (length(tipo) between 2 and 40),
  nome text not null check (length(nome) between 1 and 200),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  tamanho bigint check (tamanho is null or tamanho > 0),
  mime text check (mime is null or length(mime) <= 100),
  caminho text,
  link text check (link is null or (link ~ '^https://' and length(link) <= 1000)),
  detalhe jsonb not null default '{}'::jsonb check (jsonb_typeof(detalhe) = 'object' and octet_length(detalhe::text) <= 12000),
  arquivado boolean not null default false,
  enviado_por uuid not null,
  enviado_em timestamptz not null default now(),
  unique (cliente_id, tipo, sha256),                     -- o mesmo arquivo nao entra duas vezes (sem arquivo = nulo, nao conta)
  check (caminho is null or caminho = cliente_id::text || '/' || sha256)   -- nunca aponta para o arquivo de outro cliente
);
create index cliente_arquivos_cliente on public.cliente_arquivos (cliente_id, enviado_em desc);
alter table public.cliente_arquivos enable row level security;
revoke all on public.cliente_arquivos from anon, authenticated;

-- Junta campo a campo (duas pessoas preenchendo ao mesmo tempo nao se apagam); null apaga o campo.
create function public.cliente_cadastro_salvar(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v_id uuid := (p ->> 'id')::uuid; antes jsonb; novo jsonb; disp jsonb; d jsonb := coalesce(p -> 'cadastro', '{}'::jsonb) - 'dispensados'; n jsonb := coalesce(p -> 'dispensados', '{}'::jsonb);
begin
  select cadastro into antes from public.clientes where id = v_id for update;
  if not found then raise exception 'cliente inexistente'; end if;
  disp := jsonb_strip_nulls(coalesce(antes -> 'dispensados', '{}'::jsonb) || n);
  novo := jsonb_strip_nulls((antes - 'dispensados') || d);
  if disp <> '{}'::jsonb then novo := novo || jsonb_build_object('dispensados', disp); end if;
  if novo = antes then return jsonb_build_object('id', v_id, 'mudou', false, 'cadastro', antes); end if;
  update public.clientes set cadastro = novo, atualizado_em = now() where id = v_id;
  insert into public.clientes_historico (cliente_id, acao, detalhe, usuario)
  values (v_id, 'cadastro', jsonb_build_object('campos', (select jsonb_agg(k order by k) from (select jsonb_object_keys(d) k union select jsonb_object_keys(n)) t)), (p ->> 'usuario')::uuid);
  return jsonb_build_object('id', v_id, 'mudou', true, 'cadastro', novo);
end $$;
revoke execute on function public.cliente_cadastro_salvar(jsonb) from public, anon, authenticated;
