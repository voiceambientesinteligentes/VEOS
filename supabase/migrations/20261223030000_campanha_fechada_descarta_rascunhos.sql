-- Campanha do Marketing que fecha (encerrada, analisada ou cancelada) nao envia mais nada (V6 da varredura de 23/12/2026):
-- os rascunhos da Caixa de saida ligados a ela (mensagens_saida.campanha_id) viram "descartada" com o motivo, e a trilha
-- (mensagens_historico) registra o descarte automatico. O envio (POST /mensagens/:id/enviar e /enviada) tambem recusa
-- mensagem de campanha fechada. Rascunho sendo enviado agora (reserva de 2 minutos) fica de fora.
-- Sem tabela nova; a funcao do gatilho nao e chamada pelo cliente (revoke de anon/authenticated).
create or replace function public.campanha_fechada_descarta_rascunhos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_motivo text;
begin
  if new.setor_id = 'marketing' and new.tipo = 'campanha' and new.estado in ('encerrada', 'analisada', 'cancelada')
     and old.estado is distinct from new.estado then
    v_motivo := format('campanha %s (%s): a mensagem não sai mais', new.estado, left(new.titulo, 120));
    with descartadas as (
      update public.mensagens_saida set estado = 'descartada', motivo_descarte = v_motivo
      where campanha_id = new.id and estado = 'rascunho'
        and (enviando_em is null or enviando_em < now() - interval '2 minutes')
      returning id, criado_por)
    insert into public.mensagens_historico (mensagem_id, acao, detalhe, usuario)
    select d.id, 'descartada', jsonb_build_object('motivo', v_motivo, 'automatico', true, 'campanha_id', new.id), d.criado_por
    from descartadas d;
  end if;
  return null;
end $$;

drop trigger if exists registros_campanha_fechada on public.registros;
create trigger registros_campanha_fechada after update of estado on public.registros
  for each row execute function public.campanha_fechada_descarta_rascunhos();

revoke all on function public.campanha_fechada_descarta_rascunhos() from public, anon, authenticated;
