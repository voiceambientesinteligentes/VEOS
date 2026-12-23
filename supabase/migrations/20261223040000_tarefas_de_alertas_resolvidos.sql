-- V19 da varredura de 23/12/2026: tarefas geradas pelas regras vivas que ficaram abertas depois que o alerta
-- foi resolvido (antes do conserto em varredura.ts, a reativacao e o fechamento nao alcancavam todas).
-- Limpeza unica: a tarefa aberta da regra (origem = sentinela, chave "<chave do alerta>:<i>:<dia>[...]") cujo
-- alerta esta resolvido, e sem alerta ativo/dispensado com o mesmo prefixo, fecha como cancelada pelo sistema.
-- Nao mexe em tarefa manual nem da agenda; nao cria tabela nem funcao.
update public.tarefas t
   set estado = 'cancelada', concluida_em = now()
 where t.estado = 'aberta'
   and t.origem <> 'manual'
   and t.chave is not null
   and exists (
     select 1 from public.alertas a
      where a.estado = 'resolvido'
        and a.sentinela = t.origem
        and left(t.chave, length(a.chave) + 1) = a.chave || ':')
   and not exists (
     select 1 from public.alertas v
      where v.estado in ('ativo', 'dispensado')
        and v.sentinela = t.origem
        and left(t.chave, length(v.chave) + 1) = v.chave || ':');
