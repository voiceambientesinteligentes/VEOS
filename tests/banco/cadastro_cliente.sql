-- Cadastro completo do cliente (25/12/2026): junta campo a campo, null apaga, historico sem valores, arquivo so do proprio
-- cliente e sem repeticao, sem acesso direto. Dados TESTE; tudo desfeito. Uso:
-- npx supabase db query --linked -f tests/banco/cadastro_cliente.sql
begin;
create temp table resultado (n serial, passo text, ok boolean, detalhe text) on commit drop;

do $$
declare robo uuid := '00000000-0000-0000-0000-0000000f1a02'; c1 uuid; c2 uuid; r jsonb; erro text; sha text := repeat('a', 64);
begin
  insert into auth.users (id, email, aud, role) values (robo, 'robo-cad@veos-teste.invalid', 'authenticated', 'authenticated');
  insert into public.clientes (nome, origem, criado_por, chave) values ('Cliente TESTE cadastro 1', 'outro', robo, 'TESTE-CAD-1') returning id into c1;
  insert into public.clientes (nome, origem, criado_por, chave) values ('Cliente TESTE cadastro 2', 'outro', robo, 'TESTE-CAD-2') returning id into c2;

  r := public.cliente_cadastro_salvar(jsonb_build_object('id', c1, 'usuario', robo, 'cadastro', '{"area_m2":"320","moradores":"segredo da familia"}'::jsonb, 'dispensados', '{"terceiros":{"em":"2026-12-25","por":"robo"}}'::jsonb));
  insert into resultado (passo, ok, detalhe) values ('1. grava campos e o que nao se aplica', (r ->> 'mudou')::boolean and r #>> '{cadastro,area_m2}' = '320' and r #>> '{cadastro,dispensados,terceiros,por}' = 'robo', r::text);
  r := public.cliente_cadastro_salvar(jsonb_build_object('id', c1, 'usuario', robo, 'cadastro', '{"pavimentos":"2"}'::jsonb));
  insert into resultado (passo, ok, detalhe) values ('2. o que nao veio continua', r #>> '{cadastro,area_m2}' = '320' and r #>> '{cadastro,pavimentos}' = '2' and r #> '{cadastro,dispensados,terceiros}' is not null, r::text);
  r := public.cliente_cadastro_salvar(jsonb_build_object('id', c1, 'usuario', robo, 'cadastro', '{"pavimentos":null}'::jsonb, 'dispensados', '{"terceiros":null}'::jsonb));
  insert into resultado (passo, ok, detalhe) values ('3. null apaga o campo e volta a pedir o item', not (r -> 'cadastro') ? 'pavimentos' and not (r -> 'cadastro') ? 'dispensados' and r #>> '{cadastro,area_m2}' = '320', r::text);
  r := public.cliente_cadastro_salvar(jsonb_build_object('id', c1, 'usuario', robo, 'cadastro', '{"area_m2":"320"}'::jsonb));
  insert into resultado (passo, ok, detalhe) values ('4. nada mudou, nada no historico', not (r ->> 'mudou')::boolean and (select count(*) = 3 from public.clientes_historico where cliente_id = c1 and acao = 'cadastro'), r::text);
  insert into resultado (passo, ok, detalhe) values ('5. historico guarda o nome do campo, nunca o valor', (select bool_and(detalhe::text not like '%segredo%') and bool_or(detalhe -> 'campos' ? 'moradores') from public.clientes_historico where cliente_id = c1), null);
  insert into resultado (passo, ok, detalhe) values ('6. o outro cliente continua vazio', (select cadastro = '{}'::jsonb from public.clientes where id = c2), null);

  insert into public.cliente_arquivos (cliente_id, tipo, nome, sha256, tamanho, caminho, enviado_por) values (c1, 'Planta', 'p.pdf', sha, 10, c1 || '/' || sha, robo);
  begin insert into public.cliente_arquivos (cliente_id, tipo, nome, sha256, tamanho, caminho, enviado_por) values (c1, 'Planta', 'q.pdf', sha, 10, c1 || '/' || sha, robo); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('7. mesmo arquivo nao entra duas vezes', erro is not null, erro);
  begin insert into public.cliente_arquivos (cliente_id, tipo, nome, sha256, tamanho, caminho, enviado_por) values (c2, 'Planta', 'p.pdf', sha, 10, c1 || '/' || sha, robo); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('8. nao aponta para arquivo de outro cliente', erro is not null, erro);
  begin insert into public.cliente_arquivos (cliente_id, tipo, nome, link, enviado_por) values (c1, 'Planta', 'link', 'javascript:alert(1)', robo); erro := null; exception when others then erro := sqlerrm; end;
  insert into resultado (passo, ok, detalhe) values ('9. link so https', erro is not null, erro);
  insert into public.cliente_arquivos (cliente_id, tipo, nome, detalhe, enviado_por) values (c1, 'Orçamento de terceiros', 'Empresa X', '{"valor":90000}', robo), (c1, 'Orçamento de terceiros', 'Empresa Y', '{"valor":80000}', robo);
  insert into resultado (passo, ok, detalhe) values ('10. orcamento de terceiros sem arquivo', (select count(*) = 2 from public.cliente_arquivos where cliente_id = c1 and tipo = 'Orçamento de terceiros'), null);
  insert into resultado (passo, ok, detalhe) values ('11. sem acesso direto', (select relrowsecurity from pg_class where oid = 'public.cliente_arquivos'::regclass) and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cliente_arquivos')
    and not has_table_privilege('authenticated', 'public.cliente_arquivos', 'select') and not has_function_privilege('authenticated', 'public.cliente_cadastro_salvar(jsonb)', 'execute'), null);
end $$;

select n, passo, ok, detalhe from resultado order by n;
rollback;
