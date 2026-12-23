-- ORCAMENTO DO VEOS: fila da direcao (23/12/2026).
-- (1) A direcao pode DEVOLVER o orcamento que exige a alcada dela, com motivo (antes so dava para "recusar", o que sujava
--     o funil com uma recusa que nao era do cliente). Volta para rascunho, grava 'devolvido_direcao' no historico e
--     quem criou e avisado pela API (tarefa). A fila "aguardando a direcao" (GET comercial/orcamentos?aguardando=direcao)
--     deixa de mostrar o devolvido; a nova versao (feita por vendas) entra na fila de novo.
-- (2) A tarefa da direcao (chave 'orc:<id>', criada pela API quando a alcada exige a direcao) fecha sozinha quando o
--     orcamento e aprovado ou devolvido (feita) ou deixa de valer: recusado, aceito ou substituido por nova versao (cancelada).
--     Trigger no banco: vale para todos os caminhos (tela, IA, MCP, pedido gerado pela direcao).
alter table public.comercial_orcamentos
  add column if not exists devolvido_em timestamptz,
  add column if not exists devolvido_por uuid references auth.users (id),
  add column if not exists motivo_devolucao text check (motivo_devolucao is null or length(motivo_devolucao) <= 500);

create or replace function public.orcamento_veos_devolver(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare o public.comercial_orcamentos; v_usuario uuid := (p ->> 'usuario')::uuid; v_motivo text := nullif(trim(coalesce(p ->> 'motivo', '')), '');
begin
  if not exists (select 1 from public.membros where user_id = v_usuario and papel = 'direcao' and ativo) then
    raise exception 'só a direção devolve o orçamento';
  end if;
  if v_motivo is null then raise exception 'informe o motivo da devolução'; end if;
  select * into o from public.comercial_orcamentos where id = (p ->> 'id')::uuid for update;
  if o.id is null then raise exception 'orçamento inexistente'; end if;
  if o.devolvido_em is not null and o.estado = 'rascunho' and o.aprovado_em is null then
    return jsonb_build_object('id', o.id, 'devolvido_em', o.devolvido_em, 'criado_por', o.criado_por, 'numero', o.numero, 'versao', o.versao, 'repetido', true);
  end if;
  if o.estado not in ('rascunho', 'enviado', 'expirado') then raise exception 'orçamento % não pode ser devolvido', o.estado; end if;
  if o.aprovado_em is not null then raise exception 'este orçamento já foi aprovado pela direção: para mudar, faça uma nova versão'; end if;
  update public.comercial_orcamentos set estado = 'rascunho', devolvido_em = now(), devolvido_por = v_usuario, motivo_devolucao = left(v_motivo, 500), atualizado_em = now()
  where id = o.id;
  insert into public.comercial_orcamentos_historico (orcamento_id, acao, detalhe, usuario)
  values (o.id, 'devolvido_direcao', jsonb_strip_nulls(jsonb_build_object('motivo', left(v_motivo, 500), 'de', o.estado, 'alcada', o.resumo ->> 'alcada')), v_usuario);
  return jsonb_build_object('id', o.id, 'devolvido_em', now(), 'criado_por', o.criado_por, 'numero', o.numero, 'versao', o.versao, 'repetido', false);
end $$;
revoke execute on function public.orcamento_veos_devolver(jsonb) from public, anon, authenticated;

-- Fecha a tarefa da direcao 'orc:<id>' quando a decisao foi tomada ou o orcamento deixou de valer; a tarefa de quem
-- criou ('orc-devolvido:<id>', aberta na devolucao) fecha quando sai a nova versao, o aceite, a recusa ou a aprovacao.
create or replace function public.orcamento_fechar_tarefa_direcao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.aprovado_em is not null and old.aprovado_em is null) or (new.devolvido_em is not null and new.devolvido_em is distinct from old.devolvido_em) then
    update public.tarefas set estado = 'feita', concluida_em = now(), concluida_por = coalesce(new.aprovado_por, new.devolvido_por)
    where chave = 'orc:' || new.id::text and estado = 'aberta';
  end if;
  if new.aprovado_em is not null and old.aprovado_em is null then
    update public.tarefas set estado = 'cancelada', concluida_em = now()
    where chave = 'orc-devolvido:' || new.id::text and estado = 'aberta';
  end if;
  if new.estado is distinct from old.estado and new.estado in ('aceito', 'recusado', 'substituido') then
    update public.tarefas set estado = case when new.estado = 'substituido' and chave like 'orc-devolvido:%' then 'feita' else 'cancelada' end, concluida_em = now()
    where chave in ('orc:' || new.id::text, 'orc-devolvido:' || new.id::text) and estado = 'aberta';
  end if;
  return new;
end $$;
revoke execute on function public.orcamento_fechar_tarefa_direcao() from public, anon, authenticated;

drop trigger if exists comercial_orcamentos_fecha_tarefa_direcao on public.comercial_orcamentos;
create trigger comercial_orcamentos_fecha_tarefa_direcao after update on public.comercial_orcamentos
  for each row execute function public.orcamento_fechar_tarefa_direcao();
