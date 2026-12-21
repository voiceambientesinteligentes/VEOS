-- ENTREVISTA · conferência com origem, aceite individual e versões (lote H1). AGUARDANDO PUBLICAÇÃO. Aditiva e reversível.
-- Uma resposta "estimado" ou recuperada de conversa só vale para os módulos depois do ACEITE do Fernando; toda alteração guarda a versão anterior.
alter table public.entrevista_respostas
  add column if not exists origem text not null default 'chat' check (origem in ('chat', 'portal', 'recuperada')),
  add column if not exists aceita_por uuid,
  add column if not exists aceita_em timestamptz,
  add column if not exists versao integer not null default 1;
update public.entrevista_respostas set origem = 'recuperada' where observacao like '%Recuperado da conversa do ChatGPT%' and origem = 'chat';

create table if not exists public.entrevista_respostas_versoes (
  id bigint generated always as identity primary key,
  pergunta_id text not null,
  versao integer not null,
  resposta text,
  certeza text,
  observacao text,
  origem text,
  alterada_em timestamptz not null default now()
);
alter table public.entrevista_respostas_versoes enable row level security;
revoke all on table public.entrevista_respostas_versoes from anon, authenticated;
create trigger entrevista_respostas_versoes_imutavel before update or delete on public.entrevista_respostas_versoes for each row execute function public.recusar_alteracao();

-- Antes de cada alteração, guarda a versão anterior e zera o aceite (a nova redação precisa ser aceita de novo).
create or replace function public.entrevista_resposta_versionar() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.resposta is distinct from old.resposta or new.certeza is distinct from old.certeza or new.observacao is distinct from old.observacao then
    insert into public.entrevista_respostas_versoes (pergunta_id, versao, resposta, certeza, observacao, origem)
      values (old.pergunta_id, old.versao, old.resposta, old.certeza, old.observacao, old.origem);
    new.versao := old.versao + 1;
    new.aceita_em := null;
    new.aceita_por := null;
  end if;
  return new;
end $$;
drop trigger if exists entrevista_respostas_versionar on public.entrevista_respostas;
create trigger entrevista_respostas_versionar before update on public.entrevista_respostas for each row execute function public.entrevista_resposta_versionar();
-- Reversão: drop trigger entrevista_respostas_versionar ...; drop function ...; drop table entrevista_respostas_versoes; alter table ... drop column origem, aceita_por, aceita_em, versao;
