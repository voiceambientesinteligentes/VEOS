-- Cadencias do Comercial (varredura de 23/12/2026, frente mensagens-campanha):
-- V37: o rascunho da cadencia assina com o responsavel comercial, nao com quem cadastrou (a recepcao/secretaria cadastra o
--      lead e passa adiante). cadencia_candidatos passa a devolver tambem o papel de quem criou o registro (autor_papel);
--      o vigia (supabase/functions/_shared/comercial_vigia.ts) usa o nome so quando o autor e de vendas ou da direcao, e
--      "Equipe VOICE" nos demais casos.
-- V7:  os rascunhos da cadencia de parceiro (e-mail frio) nasciam como "avulsa" e sem registro_id: ficavam fora do limite
--      diario de prospeccao e da trava da campanha do parceiro. O vigia agora grava tipo e registro_id; aqui so os
--      rascunhos que ja existem sao corrigidos (nada enviado muda; nenhum dado novo).
-- Sem tabela nova. A funcao continua so do servidor (security definer, search_path fixo, revoke de anon/authenticated).
drop function if exists public.cadencia_candidatos(text, date);
create function public.cadencia_candidatos(p_setor text default 'vendas', p_desde date default '2026-10-07')
returns table (id uuid, tipo text, estado text, titulo text, dados jsonb, criado_por uuid, autor text, desde timestamptz, autor_papel text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.tipo, r.estado, r.titulo, r.dados, r.criado_por, m.nome,
         coalesce((select max(h.em) from public.registros_historico h where h.registro_id = r.id and h.para_estado = r.estado), r.criado_em),
         m.papel::text
  from public.registros r
  join auth.users u on u.id = r.criado_por and coalesce(u.email, '') not like '%@veos-teste.invalid'
  left join public.membros m on m.user_id = r.criado_por
  where r.setor_id = p_setor and r.criado_em >= p_desde
$$;
revoke all on function public.cadencia_candidatos(text, date) from public, anon, authenticated;

-- rascunhos ja criados pela cadencia de parceiro: tipo prospeccao e o parceiro como registro
update public.mensagens_saida
set tipo = 'prospeccao',
    registro_id = coalesce(registro_id, (substring(origem from '^cadencia:([0-9a-f-]{36}):'))::uuid)
where estado = 'rascunho'
  and origem ~ '^cadencia:[0-9a-f-]{36}:parceiro_prospeccao$'
  and exists (select 1 from public.registros r where r.id = (substring(origem from '^cadencia:([0-9a-f-]{36}):'))::uuid);
