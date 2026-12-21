-- PROJETOS REAIS (21/12/2026): a empresa comeca zerada e preenche pelo uso. A funcao passa a aceitar o ambiente (PRODUCAO para quem usa de verdade; TESTE continua para os robos).
-- Reversivel: recriar a funcao de 20260930150000_financeiro_projetos.sql.
create or replace function public.registrar_financeiro(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_evento bigint;
  v_existente uuid;
  v_tipo text := p ->> 'tipo';
  v_amb public.ambiente := coalesce(nullif(p ->> 'ambiente', ''), 'TESTE')::public.ambiente; -- real (PRODUCAO) ou robô (TESTE)
  d jsonb := p -> 'dados';
  v_projeto uuid := nullif(p ->> 'projeto_id', '')::uuid;
  v_fase uuid;
begin
  if v_tipo not in ('projeto', 'fase', 'recebimento', 'compromisso') then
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
    insert into public.recebimentos (id, projeto_id, fase_id, data, valor, descricao, criado_por)
    values (v_id, v_projeto, v_fase, (d ->> 'data')::date, (d ->> 'valor')::numeric,
            nullif(d ->> 'descricao', ''), (p ->> 'usuario_id')::uuid);
  else
    insert into public.compromissos (id, projeto_id, descricao, contraparte, valor, pago, vencimento, criado_por)
    values (v_id, v_projeto, d ->> 'descricao', nullif(d ->> 'contraparte', ''), (d ->> 'valor')::numeric,
            coalesce(nullif(d ->> 'pago', ''), '0')::numeric, nullif(d ->> 'vencimento', '')::date,
            (p ->> 'usuario_id')::uuid);
  end if;
  return jsonb_build_object('id', v_id, 'repetido', false);
end;
$$;
revoke all on function public.registrar_financeiro(jsonb) from public, anon, authenticated;
grant execute on function public.registrar_financeiro(jsonb) to service_role;
