-- Instalacoes residenciais (24/12/2026): uma instalacao por imovel, revisoes imutaveis, conflito, isolamento entre
-- clientes, arquivo sem repeticao e pareamento da bancada de uso unico. Dados TESTE; tudo desfeito. Uso:
-- npx supabase db query --linked -f tests/banco/instalacoes.sql
begin;
create temp table resultado (n serial, passo text, ok boolean, detalhe text) on commit drop;

do $$
declare robo uuid := '00000000-0000-0000-0000-0000000f1a01'; c1 uuid; c2 uuid; r jsonb; r2 jsonb; k uuid; k2 uuid; im uuid; erro text; s1 bigint; b1 boolean; s2 bigint; b2 boolean; f jsonb := '{"modo":"Zigbee local","etapa":"Planejada","itens":[]}'; sha text := repeat('a', 64);
begin
  select last_value, is_called into s1, b1 from public.instalacao_codigo_seq;
  select last_value, is_called into s2, b2 from public.instalacao_codigo_teste_seq;
  insert into auth.users (id, email, aud, role) values (robo, 'robo-ins@veos-teste.invalid', 'authenticated', 'authenticated');
  insert into public.clientes (nome, origem, criado_por, chave) values ('Cliente TESTE instalacao 1', 'manual', robo, 'TESTE-INS-1') returning id into c1;
  insert into public.clientes (nome, origem, criado_por, chave) values ('Cliente TESTE instalacao 2', 'manual', robo, 'TESTE-INS-2') returning id into c2;

  r := public.instalacao_criar(jsonb_build_object('usuario', robo, 'cliente_id', c1, 'imovel_nome', 'Casa TESTE', 'ficha', f, 'chave', 'k1'));
  k := (r ->> 'id')::uuid; im := (r ->> 'imovel_id')::uuid;
  insert into resultado (passo, ok, detalhe) values ('1. prepara com numero da serie de teste e revisao 1', (r ->> 'codigo') like 'INS-T%' and (r ->> 'revisao') = '1' and not (r ->> 'repetido')::boolean, r::text);
  r2 := public.instalacao_criar(jsonb_build_object('usuario', robo, 'cliente_id', c1, 'imovel_nome', ' casa teste ', 'ficha', f, 'chave', 'k2'));
  insert into resultado (passo, ok, detalhe) values ('2. mesmo imovel abre a existente', (r2 ->> 'repetido')::boolean and (r2 ->> 'id')::uuid = k, r2::text);
  r2 := public.instalacao_criar(jsonb_build_object('usuario', robo, 'cliente_id', c1, 'imovel_nome', 'Apartamento TESTE', 'ficha', f, 'chave', 'k3'));
  k2 := (r2 ->> 'id')::uuid;
  insert into resultado (passo, ok, detalhe) values ('3. segundo imovel do mesmo cliente e outra instalacao', k2 <> k and not (r2 ->> 'repetido')::boolean, r2::text);
  begin perform public.instalacao_criar(jsonb_build_object('usuario', robo, 'cliente_id', c2, 'imovel_id', im, 'ficha', f, 'chave', 'k4')); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('4. imovel de outro cliente e recusado', erro is not null, erro);

  r := public.instalacao_salvar(jsonb_build_object('id', k, 'base', 1, 'chave', 's1', 'usuario', robo, 'ficha', f || '{"etapa":"Em bancada"}'));
  r2 := public.instalacao_salvar(jsonb_build_object('id', k, 'base', 1, 'chave', 's1', 'usuario', robo, 'ficha', f || '{"etapa":"Em bancada"}'));
  insert into resultado (passo, ok, detalhe) values ('5. grava a revisao 2 e repetir o envio nao duplica', (r ->> 'revisao') = '2' and (r2 ->> 'repetido')::boolean and (select count(*) = 2 from public.instalacao_revisoes where instalacao_id = k), r2::text);
  r := public.instalacao_salvar(jsonb_build_object('id', k, 'base', 1, 'chave', 's2', 'usuario', robo, 'ficha', f || '{"etapa":"Instalada"}'));
  insert into resultado (passo, ok, detalhe) values ('6. base antiga vira conflito e nada muda', (r ->> 'conflito')::boolean and (select revisao = 2 and etapa = 'Em bancada' from public.instalacoes where id = k), r::text);
  insert into resultado (passo, ok, detalhe) values ('7. o outro imovel continua intacto', (select revisao = 1 and etapa = 'Planejada' from public.instalacoes where id = k2), null);
  begin update public.instalacao_revisoes set resumo = 'x' where instalacao_id = k; erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('8. revisao gravada nao se altera', erro is not null, erro);

  insert into public.instalacao_arquivos (instalacao_id, tipo, nome, sha256, tamanho, caminho, revisao, enviado_por) values (k, 'Backup', 'a.tar', sha, 10, c1 || '/' || sha, 2, robo);
  begin insert into public.instalacao_arquivos (instalacao_id, tipo, nome, sha256, tamanho, caminho, revisao, enviado_por) values (k, 'Backup', 'b.tar', sha, 10, c1 || '/' || sha, 2, robo); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('9. mesmo arquivo nao entra duas vezes', erro is not null, erro);
  insert into resultado (passo, ok, detalhe) values ('10. acervo privado e limitado', (select not public and file_size_limit = 52428800 from storage.buckets where id = 'instalacoes'), null);

  insert into public.bancada_acessos (instalacao_id, codigo_hash, codigo_expira_em, criado_por) values (k, repeat('b', 64), now() + interval '10 minutes', robo), (k, repeat('c', 64), now() - interval '1 minute', robo);
  r := public.bancada_parear(repeat('b', 64), repeat('d', 64), 'PC TESTE', 7);
  insert into resultado (passo, ok, detalhe) values ('11. codigo vale uma vez; vencido nao vale', (r ->> 'instalacao_id')::uuid = k and public.bancada_parear(repeat('b', 64), repeat('e', 64), 'PC', 7) is null and public.bancada_parear(repeat('c', 64), repeat('f', 64), 'PC', 7) is null, r::text);
  insert into resultado (passo, ok, detalhe) values ('12. sem acesso direto (RLS ligado, sem policy, anon sem permissao)',
    (select bool_and(relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relname in ('imoveis', 'instalacoes', 'instalacao_revisoes', 'instalacao_arquivos', 'instalacao_eventos', 'instalacao_solicitacoes', 'instalacao_config', 'bancada_acessos'))
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('imoveis', 'instalacoes', 'instalacao_revisoes', 'instalacao_arquivos', 'instalacao_eventos', 'instalacao_solicitacoes', 'instalacao_config', 'bancada_acessos'))
    and not has_table_privilege('authenticated', 'public.instalacoes', 'select') and not has_function_privilege('authenticated', 'public.instalacao_salvar(jsonb)', 'execute'), null);
  perform setval('public.instalacao_codigo_seq', s1, b1); perform setval('public.instalacao_codigo_teste_seq', s2, b2);
end $$;

select n, passo, ok, detalhe from resultado order by n;
rollback;
