-- ENDURECIMENTO DE PRIVILEGIOS (22/12/2026) · AGUARDANDO PUBLICACAO. Aditiva e reversivel (grant ... to ... desfaz).
-- Achados da auditoria docs/SEGURANCA_MATRIZ_DE_ACESSO.md (L3 e visao). Nao toca nos fluxos congelados: so funcoes de gatilho/auxiliares
-- e a visao de medicao dos agentes. A API usa a chave de servico, que continua com acesso total.

-- L3: funcoes de gatilho e auxiliares nao precisam ser chamaveis por anon/authenticated.
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as f
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in ('bib_trava', 'bib_tsv', 'numerar', 'recusar_alteracao', 'evento_cliente', 'evento_compra', 'evento_contrato_suporte',
                         'evento_email_problema', 'evento_orcamento_comercial', 'evento_pedido')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.f);
  end loop;
end $$;

-- A visao de uso por diretor roda com os privilegios de quem consulta (nao do dono).
alter view public.ia_uso_por_diretor set (security_invoker = true);

-- Novas tabelas do subsistema dos agentes (retorno, licoes, controle, feedback): sem concessao a anon/authenticated.
revoke all on table public.pareceres_agentes, public.pareceres_feedback, public.licoes_agentes, public.eventos_negocio from anon, authenticated;
do $$ begin
  if to_regclass('public.agentes_controle') is not null then
    execute 'revoke all on table public.agentes_controle, public.agentes_controle_historico from anon, authenticated';
  end if;
end $$;
-- Reversao: grant execute on function <nome> to anon, authenticated;  alter view public.ia_uso_por_diretor reset (security_invoker);
