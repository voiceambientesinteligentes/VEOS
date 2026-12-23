-- PROJETOS DO FINANCEIRO: ESTORNO, ENCERRAMENTO E TETO DO CONTRATO (varredura de 22/12/2026, bug 32).
-- (1) recebimentos_estornos: o recebimento continua imutavel (append-only); o estorno e uma linha propria, com motivo, quem e quando.
--     Recebimento estornado sai das somas (caixa do projeto e teto do contrato).
-- (2) registrar_financeiro ganha os tipos 'estorno' {recebimento_id, motivo} e 'status' {status: ativo|concluido|cancelado, motivo}.
--     Projeto concluido ou cancelado nao recebe fase, recebimento nem compromisso (reabrir = status ativo).
-- (3) recebimento que faria a soma passar do valor do contrato e recusado (a API ja avisa antes, com os valores).
-- Mesma assinatura e mesma idempotencia (eventos.chave_idempotencia). Reversivel: reaplicar 20261222160000_projetos_producao.sql e
-- dropar a tabela recebimentos_estornos.

create table public.recebimentos_estornos (
  id uuid primary key default gen_random_uuid(),
  recebimento_id uuid not null unique references public.recebimentos (id),
  projeto_id uuid not null references public.projetos (id),
  motivo text not null check (length(trim(motivo)) between 3 and 500),
  criado_por uuid references auth.users (id),
  criado_em timestamptz not null default now()
);
create index recebimentos_estornos_projeto_idx on public.recebimentos_estornos (projeto_id);
create trigger recebimentos_estornos_append_only before update or delete on public.recebimentos_estornos
  for each row execute function public.recusar_alteracao();
alter table public.recebimentos_estornos enable row level security;
revoke all on table public.recebimentos_estornos from anon, authenticated;

create or replace function public.registrar_financeiro(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_evento bigint;
  v_existente uuid;
  v_tipo text := p ->> 'tipo';
  v_amb public.ambiente := coalesce(nullif(p ->> 'ambiente', ''), 'TESTE')::public.ambiente; -- real (PRODUCAO) ou robo (TESTE)
  d jsonb := p -> 'dados';
  v_projeto uuid := nullif(p ->> 'projeto_id', '')::uuid;
  v_fase uuid;
  v_proj public.projetos;
  v_soma numeric;
  v_rec public.recebimentos;
begin
  if v_tipo not in ('projeto', 'fase', 'recebimento', 'compromisso', 'estorno', 'status') then
    raise exception 'tipo invalido: %', v_tipo;
  end if;

  insert into public.eventos (tipo, chave_idempotencia, ambiente, referencia, resumo)
  values ('financeiro.' || v_tipo, p ->> 'chave', v_amb, v_id,
          jsonb_build_object('projeto_id', v_projeto, 'usuario', p ->> 'usuario_id', 'dados', d))
  on conflict (chave_idempotencia) do nothing
  returning id into v_evento;
  if v_evento is null then
    select referencia into v_existente from public.eventos where chave_idempotencia = p ->> 'chave';
    return jsonb_build_object('id', v_existente, 'repetido', true);
  end if;

  if v_tipo <> 'projeto' then
    select * into v_proj from public.projetos where id = v_projeto for update;
    if v_proj.id is null then raise exception 'projeto inexistente'; end if;
    if v_tipo in ('fase', 'recebimento', 'compromisso') and v_proj.status <> 'ativo' then
      raise exception 'projeto %: reabra o projeto (situação ativo) para lançar', v_proj.status;
    end if;
  end if;

  if v_tipo = 'projeto' then
    insert into public.projetos (id, codigo, ambiente, nome, cliente, valor_contrato, criado_por)
    values (v_id, d ->> 'codigo', v_amb, d ->> 'nome', nullif(d ->> 'cliente', ''),
            nullif(d ->> 'valor_contrato', '')::numeric, (p ->> 'usuario_id')::uuid);
  elsif v_tipo = 'fase' then
    insert into public.fases (id, projeto_id, codigo, nome, custos, encargos)
    values (v_id, v_projeto, d ->> 'codigo', d ->> 'nome', (d ->> 'custos')::numeric, (d ->> 'encargos')::numeric);
  elsif v_tipo = 'recebimento' then
    if nullif(d ->> 'fase_codigo', '') is not null then
      select id into v_fase from public.fases where projeto_id = v_projeto and codigo = d ->> 'fase_codigo';
      if v_fase is null then raise exception 'fase inexistente no projeto: %', d ->> 'fase_codigo'; end if;
    end if;
    if v_proj.valor_contrato is not null then
      select coalesce(sum(r.valor), 0) into v_soma from public.recebimentos r
      where r.projeto_id = v_projeto and not exists (select 1 from public.recebimentos_estornos e where e.recebimento_id = r.id);
      if v_soma + (d ->> 'valor')::numeric > v_proj.valor_contrato then
        raise exception 'recebimentos somariam %, acima do valor do contrato (%)', v_soma + (d ->> 'valor')::numeric, v_proj.valor_contrato;
      end if;
    end if;
    insert into public.recebimentos (id, projeto_id, fase_id, data, valor, descricao, criado_por)
    values (v_id, v_projeto, v_fase, (d ->> 'data')::date, (d ->> 'valor')::numeric,
            nullif(d ->> 'descricao', ''), (p ->> 'usuario_id')::uuid);
  elsif v_tipo = 'compromisso' then
    insert into public.compromissos (id, projeto_id, descricao, contraparte, valor, pago, vencimento, criado_por)
    values (v_id, v_projeto, d ->> 'descricao', nullif(d ->> 'contraparte', ''), (d ->> 'valor')::numeric,
            coalesce(nullif(d ->> 'pago', ''), '0')::numeric, nullif(d ->> 'vencimento', '')::date,
            (p ->> 'usuario_id')::uuid);
  elsif v_tipo = 'estorno' then
    select * into v_rec from public.recebimentos where id = nullif(d ->> 'recebimento_id', '')::uuid and projeto_id = v_projeto;
    if v_rec.id is null then raise exception 'recebimento inexistente neste projeto'; end if;
    if exists (select 1 from public.recebimentos_estornos where recebimento_id = v_rec.id) then raise exception 'este recebimento já foi estornado'; end if;
    if length(trim(coalesce(d ->> 'motivo', ''))) < 3 then raise exception 'informe o motivo do estorno'; end if;
    insert into public.recebimentos_estornos (id, recebimento_id, projeto_id, motivo, criado_por)
    values (v_id, v_rec.id, v_projeto, trim(d ->> 'motivo'), (p ->> 'usuario_id')::uuid);
  else -- status
    if coalesce(d ->> 'status', '') not in ('ativo', 'concluido', 'cancelado') then raise exception 'situação inválida (ativo, concluido ou cancelado)'; end if;
    if length(trim(coalesce(d ->> 'motivo', ''))) < 3 then raise exception 'informe o motivo da mudança de situação'; end if;
    update public.projetos set status = d ->> 'status' where id = v_projeto;
    -- o evento (append-only) guarda de/para, motivo e quem; o id devolvido e o do evento
  end if;
  return jsonb_build_object('id', v_id, 'repetido', false);
end;
$$;
revoke all on function public.registrar_financeiro(jsonb) from public, anon, authenticated;
grant execute on function public.registrar_financeiro(jsonb) to service_role;
