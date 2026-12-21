-- LOTE F (22/12/2026) · AGUARDANDO PUBLICAÇÃO. Esta migração só vale junto com o código do ramo trabalho/escopo-2026-12-21
-- (agentes.ts/parecer.ts). Ela é ADITIVA e reversível (colunas novas com padrão seguro, funções novas; nada é apagado).
-- Não toca nos fluxos congelados (seção 5): só o subsistema comum dos agentes.
--
-- 1) Parecer verificável: evidência estruturada, versão da regra, ambiente e "alerta gerado" (para recuperar o alerta sem refazer o parecer).
-- 2) Fila: adiamento (acabou o tempo) NÃO consome tentativa; falha transitória espera de forma progressiva; definitiva esgota.
-- 3) Controle por setor e evento: ativo, só observação (parecer sem alerta) ou pausado, com trilha.
--
-- Reversão: alter table ... drop column evidencia, regra_versao, alerta_gerado, ambiente; drop function evento_agente_concluir_v2;
-- drop table agentes_controle_historico, agentes_controle; recriar evento_agente_reservar a partir de 20261221100000.

alter table public.pareceres_agentes
  add column if not exists evidencia jsonb,
  add column if not exists regra_versao text,
  add column if not exists ambiente text not null default 'producao' check (ambiente in ('producao', 'demonstracao', 'homologacao', 'simulacao')),
  add column if not exists modo text not null default 'ativo' check (modo in ('ativo', 'observacao')),
  add column if not exists alerta_gerado boolean not null default true; -- pareceres antigos já tinham o alerta; o código novo grava false até criar o alerta
create index if not exists pareceres_agentes_alerta_pendente on public.pareceres_agentes (criado_em) where not alerta_gerado;

alter table public.eventos_negocio
  add column if not exists proxima_tentativa_em timestamptz,
  add column if not exists adiamentos integer not null default 0,
  add column if not exists ambiente text not null default 'producao' check (ambiente in ('producao', 'demonstracao', 'homologacao', 'simulacao'));

-- A reserva respeita a espera progressiva.
create or replace function public.evento_agente_reservar() returns jsonb language plpgsql set search_path = '' as $$
declare e public.eventos_negocio;
begin
  update public.eventos_negocio
     set estado = 'processando', tentativas = tentativas + 1, em_processo_desde = now(), erro = null
   where id = (
     select id from public.eventos_negocio
      where ((estado = 'pendente' and (proxima_tentativa_em is null or proxima_tentativa_em <= now()))
             or (estado = 'processando' and em_processo_desde < now() - interval '5 minutes'))
        and tentativas < 3
      order by criado_em
      limit 1
      for update skip locked)
  returning * into e;
  if e.id is null then return null; end if;
  return to_jsonb(e);
end $$;

-- Desfechos distintos: ok | adiado (acabou o tempo: não consome tentativa) | transitoria (provedor indisponível ou limite: espera
-- progressiva 2, 4 min) | falha (definitiva).
create or replace function public.evento_agente_concluir_v2(p_id uuid, p_resultado text, p_erro text) returns void language plpgsql set search_path = '' as $$
begin
  if p_resultado not in ('ok', 'adiado', 'transitoria', 'falha') then
    raise exception 'resultado invalido: %', p_resultado;
  end if;
  update public.eventos_negocio e
     set estado = case p_resultado
           when 'ok' then 'feito'
           when 'adiado' then 'pendente'
           when 'falha' then 'falhou'
           else case when e.tentativas >= 3 then 'falhou' else 'pendente' end end,
         tentativas = case when p_resultado = 'adiado' then greatest(e.tentativas - 1, 0) else e.tentativas end,
         adiamentos = e.adiamentos + case when p_resultado = 'adiado' then 1 else 0 end,
         proxima_tentativa_em = case when p_resultado = 'transitoria' then now() + (power(2, e.tentativas) * interval '1 minute') else null end,
         erro = left(p_erro, 500),
         concluido_em = case when p_resultado = 'ok' then now() else null end,
         em_processo_desde = null
   where e.id = p_id;
end $$;
revoke execute on function public.evento_agente_concluir_v2(uuid, text, text) from public, anon, authenticated;

-- Controle por setor e por evento. Sem linha = ativo. 'observacao' = o diretor opina mas NÃO gera alerta; 'pausado' = não acorda.
create table if not exists public.agentes_controle (
  setor_id text not null references public.setores (id),
  evento_tipo text not null check (evento_tipo ~ '^[a-z_]+\.[a-z_]+$' or evento_tipo = '*'),
  modo text not null check (modo in ('ativo', 'observacao', 'pausado')),
  motivo text check (motivo is null or length(motivo) <= 300),
  alterado_por uuid,
  alterado_em timestamptz not null default now(),
  primary key (setor_id, evento_tipo)
);
create table if not exists public.agentes_controle_historico (
  id bigint generated always as identity primary key,
  setor_id text not null,
  evento_tipo text not null,
  de_modo text,
  para_modo text not null,
  motivo text,
  por uuid,
  em timestamptz not null default now()
);
alter table public.agentes_controle enable row level security;
alter table public.agentes_controle_historico enable row level security;
create trigger agentes_controle_historico_imutavel before update or delete on public.agentes_controle_historico for each row execute function public.recusar_alteracao();
