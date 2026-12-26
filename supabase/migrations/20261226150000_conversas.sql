-- CONVERSAS (26/12/2026): WhatsApp e Instagram da VOICE na mesma tela (Vender > Conversas).
-- meta_eventos continua sendo o registro bruto dos avisos; aqui fica o que a tela mostra. Dado pessoal de cliente: RLS sem
-- policy, so a Edge Function le e grava. Arquivos no balde privado "conversas" (<conversa>/<arquivo>), abertos por link temporario.
-- Reversivel: drop function conversa_evento, conversa_confirmar; drop table conversa_mensagens, conversa_respostas, conversas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conversas', 'conversas', false, 52428800, null)
on conflict (id) do nothing;

create table public.conversas (
  id uuid primary key default gen_random_uuid(),
  canal text not null check (canal in ('whatsapp', 'instagram')),
  conta text not null check (length(conta) between 1 and 60),       -- numero ou perfil da VOICE que recebeu
  contato text not null check (length(contato) between 1 and 80),   -- telefone (WhatsApp) ou identificacao do Instagram
  nome text check (length(nome) <= 200),                            -- nome do perfil da pessoa
  apelido text check (length(apelido) <= 120),                      -- nome dado pela VOICE (vence o do perfil)
  usuario text check (length(usuario) <= 100),                      -- @ do Instagram
  foto text check (length(foto) <= 300),
  cliente_id uuid references public.clientes (id) on delete set null,
  etiquetas text[] not null default '{}' check (cardinality(etiquetas) <= 20),
  nota text check (length(nota) <= 4000),
  fixada_em timestamptz,
  arquivada boolean not null default false,
  silenciada boolean not null default false,
  marcada boolean not null default false,                           -- marcada como nao lida
  nao_lidas integer not null default 0 check (nao_lidas >= 0),
  ultima jsonb,                                                     -- {tipo, texto, minha, situacao, id}
  ultima_em timestamptz,
  recebida_em timestamptz,                                          -- ultima mensagem da pessoa: abre a janela de 24 h
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (canal, conta, contato)
);
create index conversas_recentes on public.conversas (ultima_em desc nulls last);
create index conversas_mudou on public.conversas (atualizado_em);
create index conversas_cliente on public.conversas (cliente_id) where cliente_id is not null;

create table public.conversa_mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.conversas (id) on delete cascade,
  chave text unique check (length(chave) between 16 and 64),        -- envio repetido (internet caiu) nao manda duas vezes
  provedor_id text unique check (length(provedor_id) <= 300),
  minha boolean not null,
  tipo text not null check (tipo in ('texto', 'imagem', 'video', 'audio', 'figurinha', 'documento', 'local', 'contato', 'modelo', 'comentario', 'historia', 'publicacao', 'apagada', 'outro')),
  texto text check (length(texto) <= 5000),
  midia jsonb not null default '[]' check (jsonb_typeof(midia) = 'array'),  -- [{tipo, id|url, mime, nome, tamanho, caminho, voz, segundos, erro}]
  extra jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'),
  resposta_a text check (length(resposta_a) <= 300),                -- provedor_id da mensagem citada
  situacao text check (situacao in ('enviando', 'enviada', 'entregue', 'lida', 'falhou')),
  erro text check (length(erro) <= 400),
  reacoes jsonb not null default '{}' check (jsonb_typeof(reacoes) = 'object'), -- {minha: emoji, dele: emoji}
  favorita boolean not null default false,
  oculta boolean not null default false,                            -- "apagar para mim"
  autor uuid,
  ocorrido_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (minha = (situacao is not null))
);
create index conversa_mensagens_ordem on public.conversa_mensagens (conversa_id, ocorrido_em desc);
create index conversa_mensagens_mudou on public.conversa_mensagens (conversa_id, atualizado_em);

create table public.conversa_respostas (
  id uuid primary key default gen_random_uuid(),
  atalho text not null check (atalho ~ '^[a-z0-9-]{1,30}$'),
  texto text not null check (length(texto) between 1 and 4000),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  unique (atalho)
);

create function public.conversas_carimbo() returns trigger language plpgsql set search_path = '' as $$
begin new.atualizado_em := clock_timestamp(); return new; end $$;
create trigger conversas_carimbo before update on public.conversas for each row execute function public.conversas_carimbo();
create trigger conversa_mensagens_carimbo before update on public.conversa_mensagens for each row execute function public.conversas_carimbo();

-- A situacao so anda para a frente: "entregue" que chega depois de "lida" nao volta atras.
create function public.conversa_ordem(s text) returns integer language sql immutable set search_path = '' as $$
  select case s when 'enviando' then 0 when 'enviada' then 1 when 'entregue' then 2 when 'lida' then 3 when 'falhou' then 2 else -1 end $$;

create function public.conversa_situar(p_provedor text, p_situacao text, p_erro text) returns uuid language plpgsql set search_path = '' as $$
declare m public.conversa_mensagens;
begin
  update public.conversa_mensagens set situacao = p_situacao, erro = left(p_erro, 400)
   where provedor_id = p_provedor and minha and public.conversa_ordem(p_situacao) > public.conversa_ordem(situacao) and situacao <> 'falhou'
  returning * into m;
  if m.id is null then return null; end if;
  update public.conversas set ultima = jsonb_set(ultima, '{situacao}', to_jsonb(p_situacao)) where id = m.conversa_id and ultima ->> 'id' = m.id::text;
  return m.conversa_id;
end $$;

-- Um aviso da Meta, ja traduzido por domain/conversas.js. Repetir o mesmo aviso nao muda nada.
create function public.conversa_evento(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  c public.conversas; m public.conversa_mensagens; v_em timestamptz := (p ->> 'em')::timestamptz; v_minha boolean := coalesce((p ->> 'minha')::boolean, false); v_nova boolean := false;
begin
  if p ->> 'acao' = 'situacao' then
    return jsonb_build_object('conversa', public.conversa_situar(p ->> 'alvo', p ->> 'situacao', p ->> 'erro'));
  end if;
  if p ->> 'acao' in ('reacao', 'apagar', 'editar') then
    select * into m from public.conversa_mensagens where provedor_id = p ->> 'alvo' for update;
    if m.id is null then return '{}'::jsonb; end if;
    if p ->> 'acao' = 'reacao' then
      update public.conversa_mensagens set reacoes = case when p ->> 'emoji' is null then reacoes - 'dele' else reacoes || jsonb_build_object('dele', p ->> 'emoji') end where id = m.id;
    elsif p ->> 'acao' = 'apagar' then
      update public.conversa_mensagens set tipo = 'apagada', texto = null, midia = '[]', extra = '{}' where id = m.id;
      update public.conversas set ultima = ultima || '{"tipo":"apagada","texto":null}' where id = m.conversa_id and ultima ->> 'id' = m.id::text;
    else
      update public.conversa_mensagens set texto = left(p ->> 'texto', 5000), extra = extra || '{"editada":true}' where id = m.id;
    end if;
    return jsonb_build_object('conversa', m.conversa_id);
  end if;
  if p ->> 'acao' = 'lida' then
    select * into c from public.conversas where canal = p ->> 'canal' and conta = p ->> 'conta' and contato = p ->> 'contato';
    update public.conversa_mensagens set situacao = 'lida' where conversa_id = c.id and minha and situacao in ('enviada', 'entregue')
      and ocorrido_em <= coalesce((select x.ocorrido_em from public.conversa_mensagens x where x.provedor_id = p ->> 'alvo'), v_em);
    update public.conversas set ultima = jsonb_set(ultima, '{situacao}', '"lida"') where id = c.id and (ultima ->> 'minha')::boolean and ultima ->> 'situacao' in ('enviada', 'entregue');
    return jsonb_build_object('conversa', c.id);
  end if;
  if p ->> 'acao' is distinct from 'mensagem' then return '{}'::jsonb; end if;

  insert into public.conversas (canal, conta, contato, nome, usuario) values (p ->> 'canal', p ->> 'conta', p ->> 'contato', p ->> 'nome', p ->> 'usuario')
  on conflict (canal, conta, contato) do nothing returning * into c;
  v_nova := c.id is not null;
  if not v_nova then
    select * into c from public.conversas where canal = p ->> 'canal' and conta = p ->> 'conta' and contato = p ->> 'contato' for update;
  end if;
  insert into public.conversa_mensagens (conversa_id, provedor_id, minha, tipo, texto, midia, extra, resposta_a, situacao, ocorrido_em)
  values (c.id, p ->> 'provedor_id', v_minha, p ->> 'tipo', left(p ->> 'texto', 5000), coalesce(p -> 'midia', '[]'), coalesce(p -> 'extra', '{}'), p ->> 'resposta_a', case when v_minha then 'enviada' end, v_em)
  on conflict (provedor_id) do nothing returning * into m;
  if m.id is null then return jsonb_build_object('conversa', c.id); end if;
  update public.conversas set
    nome = coalesce(p ->> 'nome', nome), usuario = coalesce(p ->> 'usuario', usuario),
    ultima = case when ultima_em is null or v_em >= ultima_em then jsonb_build_object('id', m.id, 'tipo', m.tipo, 'texto', left(m.texto, 200), 'minha', v_minha, 'situacao', m.situacao) else ultima end,
    ultima_em = greatest(ultima_em, v_em),
    -- comentario nao abre a janela de 24 h da conversa
    recebida_em = case when v_minha or m.tipo = 'comentario' then recebida_em else greatest(recebida_em, v_em) end,
    nao_lidas = case when v_minha then nao_lidas else nao_lidas + 1 end,
    arquivada = case when v_minha or silenciada then arquivada else false end
  where id = c.id;
  return jsonb_build_object('conversa', c.id, 'mensagem', m.id, 'nova_conversa', v_nova, 'avisar', not v_minha and not c.silenciada);
end $$;

-- A Meta aceitou o envio. Se o eco da mesma mensagem chegou antes, ele sai; se a situacao chegou antes, ela vale.
create function public.conversa_confirmar(p_id uuid, p_provedor text) returns void language plpgsql set search_path = '' as $$
declare s record;
begin
  delete from public.conversa_mensagens where provedor_id = p_provedor and id <> p_id;
  update public.conversa_mensagens set provedor_id = p_provedor, situacao = 'enviada' where id = p_id;
  update public.conversas c set ultima = jsonb_build_object('id', m.id, 'tipo', m.tipo, 'texto', left(m.texto, 200), 'minha', true, 'situacao', 'enviada'), ultima_em = greatest(c.ultima_em, m.ocorrido_em)
    from public.conversa_mensagens m where m.id = p_id and c.id = m.conversa_id and (c.ultima_em is null or c.ultima_em <= m.ocorrido_em or c.ultima ->> 'id' = m.id::text or not exists (select 1 from public.conversa_mensagens x where x.id::text = c.ultima ->> 'id'));
  for s in select case e.detalhe when 'sent' then 'enviada' when 'delivered' then 'entregue' when 'read' then 'lida' when 'played' then 'lida' when 'failed' then 'falhou' end as situacao,
      e.dados #>> '{errors,0,title}' as erro
    from public.meta_eventos e where e.provedor_id = p_provedor and e.tipo = 'situacao' order by e.ocorrido_em loop
    if s.situacao is not null then perform public.conversa_situar(p_provedor, s.situacao, s.erro); end if;
  end loop;
end $$;

alter table public.conversas enable row level security;
alter table public.conversa_mensagens enable row level security;
alter table public.conversa_respostas enable row level security;
revoke all on public.conversas, public.conversa_mensagens, public.conversa_respostas from public, anon, authenticated;
revoke execute on function public.conversas_carimbo(), public.conversa_ordem(text), public.conversa_situar(text, text, text), public.conversa_evento(jsonb), public.conversa_confirmar(uuid, text) from public, anon, authenticated;
grant execute on function public.conversa_ordem(text), public.conversa_situar(text, text, text), public.conversa_evento(jsonb), public.conversa_confirmar(uuid, text) to service_role;
