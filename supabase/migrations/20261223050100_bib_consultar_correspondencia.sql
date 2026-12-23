-- CONSULTAR PRECEDENTES: o que so bate por PALAVRA SOLTA nao e aplicavel nem entra no conflito (varredura 23/12/2026, F11).
-- Na busca "qualquer palavra" (menos de 3 acertos com todas as palavras), o registro que so bate no OU recebia aplicavel=true
-- e o mesmo motivo de um acerto exato, entrava no calculo de conflito e a precificacao gravava como "precedente aplicavel".
-- Agora cada item traz "correspondencia": "exata" (todas as palavras) | "parcial" (palavra solta); o parcial sai com
-- aplicavel=false e o motivo "relacionado por palavra solta: conferir antes de aplicar"; o conflito conta so os exatos.
-- Mesma assinatura, mesmos filtros e o mesmo registro da consulta. Reversivel: reaplicar 20261223004100.
create or replace function public.bib_consultar(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  u uuid := (p ->> 'usuario')::uuid; v_setor text := nullif(p ->> 'setor', ''); v_data date := coalesce((p ->> 'data')::date, (now() at time zone 'America/Sao_Paulo')::date);
  q tsquery; q_ou tsquery; q_rank tsquery; n_e integer; res jsonb := '[]'; conflitos jsonb := '[]'; r record; v_aplic boolean; v_motivo text; v_id uuid; v_falt text;
  v_exato boolean;
begin
  q := websearch_to_tsquery('pg_catalog.portuguese'::regconfig, coalesce(p ->> 'termos', ''));
  q_rank := q;
  select count(*) into n_e from public.biblioteca_registros b
  where public.bib_tsv(b.titulo, b.conteudo, b.assuntos) @@ q
    and b.tipo in ('decisao', 'politica', 'excecao', 'proposta', 'aprendizado', 'incidente', 'preferencia')
    and public.bib_pode_ver(u, b.id);
  if n_e < 3 and q::text <> '' and position('!' in q::text) = 0 and position('&' in q::text) > 0 then
    q_ou := replace(q::text, ' & ', ' | ')::tsquery;
    q_rank := q_ou;
  end if;
  for r in
    select b.*, (select codigo from public.biblioteca_registros s where s.id = b.substituido_por) as substituto,
           public.bib_tsv(b.titulo, b.conteudo, b.assuntos) @@ q as exato
    from public.biblioteca_registros b
    where (public.bib_tsv(b.titulo, b.conteudo, b.assuntos) @@ q or (q_ou is not null and public.bib_tsv(b.titulo, b.conteudo, b.assuntos) @@ q_ou))
      and b.tipo in ('decisao', 'politica', 'excecao', 'proposta', 'aprendizado', 'incidente', 'preferencia')
      and public.bib_pode_ver(u, b.id)
    order by (public.bib_tsv(b.titulo, b.conteudo, b.assuntos) @@ q) desc, ts_rank(public.bib_tsv(b.titulo, b.conteudo, b.assuntos), q_rank) desc
    limit 30
  loop
    v_exato := coalesce(r.exato, false);
    v_aplic := false;
    if r.tipo in ('decisao', 'politica') and r.estado = 'vigente' then
      if r.vigente_desde is not null and r.vigente_desde > v_data then v_motivo := 'ainda não vale (vigente a partir de ' || r.vigente_desde || ')';
      elsif r.valido_ate is not null and r.valido_ate < v_data then v_motivo := 'validade vencida em ' || r.valido_ate;
      elsif v_setor is not null and cardinality(r.setores) > 0 and not (v_setor = any (r.setores)) then v_motivo := 'fora do escopo (vale para ' || array_to_string(r.setores, ', ') || ')';
      else v_aplic := true; v_motivo := 'vigente, dentro do escopo e da validade; autoridade: ' || coalesce(r.autoridade, '—') || '. Orienta a análise, não autoriza executar.';
      end if;
    elsif r.estado = 'substituida' then v_motivo := 'substituída por ' || coalesce(r.substituto, 'nova versão') || ': não vale mais';
    elsif r.estado in ('revogada', 'expirada') then v_motivo := r.estado || ': não vale mais';
    elsif r.tipo = 'excecao' then v_motivo := 'exceção do caso de origem: não vira regra geral';
    elsif r.tipo = 'proposta' and r.estado = 'rejeitada' then v_motivo := 'proposta rejeitada (motivo preservado: ' || coalesce(r.dados ->> 'motivo_rejeitada', '—') || '); não é proibição permanente';
    elsif r.tipo = 'proposta' then v_motivo := 'proposta ainda não decidida (' || r.estado || '): não vale como regra';
    elsif r.tipo = 'aprendizado' and r.estado = 'validado' then v_aplic := true; v_motivo := 'aprendizado validado: considerar para não repetir o erro';
    elsif r.tipo = 'aprendizado' then v_motivo := 'aprendizado ainda não validado (' || r.estado || ')';
    elsif r.tipo = 'incidente' then v_aplic := true; v_motivo := 'caso anterior relacionado (' || r.estado || ')';
    else v_motivo := r.tipo || ' (' || r.estado || '): referência, não regra';
    end if;
    -- so bateu por palavra solta: nao e aplicavel (conferir antes de aplicar), seja qual for o tipo e o estado
    if not v_exato then
      v_motivo := 'relacionado por palavra solta: conferir antes de aplicar (' || v_motivo || ')';
      v_aplic := false;
    end if;
    res := res || jsonb_build_object('id', r.id, 'codigo', r.codigo, 'tipo', r.tipo, 'estado', r.estado, 'titulo', r.titulo, 'autoridade', r.autoridade, 'versao', r.versao,
      'aplicavel', v_aplic, 'motivo', v_motivo, 'correspondencia', case when v_exato then 'exata' else 'parcial' end);
  end loop;
  -- conflito: mais de uma decisao/politica aplicavel (acerto exato) com autoridades diferentes sobre o mesmo tema
  if (select count(distinct x ->> 'autoridade') from jsonb_array_elements(res) x
      where (x ->> 'aplicavel')::boolean and x ->> 'correspondencia' = 'exata' and x ->> 'tipo' in ('decisao', 'politica')) > 1 then
    conflitos := jsonb_build_array(jsonb_build_object('motivo', 'há decisões/políticas aplicáveis de autoridades diferentes; a precedência não está definida: encaminhar à autoridade apropriada', 'registros',
      (select jsonb_agg(x ->> 'codigo') from jsonb_array_elements(res) x
       where (x ->> 'aplicavel')::boolean and x ->> 'correspondencia' = 'exata' and x ->> 'tipo' in ('decisao', 'politica'))));
  end if;
  v_falt := case when jsonb_array_length(res) = 0 then 'Nenhum precedente encontrado: a análise segue, mas sem base anterior registrada.' end;
  insert into public.biblioteca_consultas (contexto, referencia, termos, setor, considerados, conflitos, faltantes, usuario)
  values (coalesce(p ->> 'contexto', 'biblioteca'), p ->> 'referencia', coalesce(p ->> 'termos', ''), v_setor, res, conflitos, v_falt, u)
  returning id into v_id;
  return jsonb_build_object('consulta_id', v_id, 'considerados', res, 'conflitos', conflitos, 'faltantes', v_falt,
    'busca', case when q_ou is null then 'todas as palavras' else 'qualquer palavra' end);
end $$;
revoke execute on function public.bib_consultar(jsonb) from public, anon, authenticated;
