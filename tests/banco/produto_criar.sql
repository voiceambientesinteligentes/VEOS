-- Produto novo do VEOS (produto_criar): idempotencia pela chave, inclusive com duas chamadas ao mesmo tempo (FL6, 20261223020300).
-- Roda numa transacao e desfaz tudo no fim. Uso: npx supabase db query --linked -f tests/banco/produto_criar.sql
-- A concorrencia de verdade (duas sessoes) nao cabe numa transacao so: aqui confere-se a trava na chave e o caminho repetido.
-- Para o teste com duas sessoes, rode o bloco "duas sessoes" do fim em dois terminais ao mesmo tempo (veja o comentario).
begin;
create temp table resultado (n serial, passo text, ok boolean, detalhe text) on commit drop;

do $$
declare u uuid := '00000000-0000-0000-0000-0000000f0601'; r1 jsonb; r2 jsonb; antes bigint; depois bigint;
begin
  r1 := public.produto_criar(jsonb_build_object('chave', 'TESTE-FL6-chave-0001', 'nome', 'Produto TESTE FL6', 'custo', 10), u);
  select last_value into antes from public.produto_numero_seq;
  r2 := public.produto_criar(jsonb_build_object('chave', 'TESTE-FL6-chave-0001', 'nome', 'Produto TESTE FL6', 'custo', 10), u);
  select last_value into depois from public.produto_numero_seq;
  insert into resultado (passo, ok, detalhe) values ('1. mesma chave devolve o mesmo produto (repetido) sem gastar número PRD',
    not (r1 ->> 'repetido')::boolean and (r2 ->> 'repetido')::boolean and r1 ->> 'produto_id' = r2 ->> 'produto_id' and antes = depois, r1::text || ' / ' || r2::text);
  insert into resultado (passo, ok, detalhe) values ('2. a chave é travada antes da checagem (segunda chamada simultânea espera e devolve repetido, sem 23505)',
    pg_get_functiondef('public.produto_criar(jsonb, uuid)'::regprocedure) like '%pg_advisory_xact_lock(hashtext(''produto_criar:''%', null);
  insert into resultado (passo, ok, detalhe) values ('3. só o servidor executa', not has_function_privilege('authenticated', 'public.produto_criar(jsonb, uuid)', 'execute'), null);
end $$;

select n, passo, ok, left(detalhe, 200) as detalhe from resultado order by n;
rollback;

-- Duas sessoes (manual, banco de teste): em cada uma, ao mesmo tempo:
--   begin; select public.produto_criar('{"chave":"TESTE-FL6-paralelo","nome":"Produto TESTE paralelo"}', '00000000-0000-0000-0000-0000000f0601'); select pg_sleep(3); rollback;
-- Esperado: a segunda sessao fica esperando a primeira (trava na chave) e nunca da erro 23505. Sempre rollback: nada fica gravado.
