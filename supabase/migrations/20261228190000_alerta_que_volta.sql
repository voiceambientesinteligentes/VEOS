-- ALERTA QUE VOLTA AVISA DE NOVO (28/12/2026). O alerta resolvido que acontece outra vez reaproveita a mesma linha, e a marca de
-- "avisado no aparelho" ficava: o problema voltava calado. Vale para toda vigia (setores, fluxo, caixa, saude, pedidos e SIS_).
-- Quem so piscou (resolvido ha menos de 6 horas) nao avisa outra vez.
create function public.alerta_que_volta() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.estado = 'resolvido' and new.estado = 'ativo' and old.resolvido_em < now() - interval '6 hours' then
    new.push_enviado_em := null;
  end if;
  return new;
end $$;
create trigger alertas_que_volta before update of estado on public.alertas for each row execute function public.alerta_que_volta();

-- ate hoje o alerta era marcado como avisado mesmo sem nenhum aparelho ligado: os que ainda valem voltam para a fila e saem,
-- juntos em um aviso so, quando alguem ligar os avisos
update public.alertas set push_enviado_em = null
where estado = 'ativo' and severidade in ('ALTO', 'CRITICO') and push_enviado_em is not null and not exists (select 1 from public.push_inscricoes);
