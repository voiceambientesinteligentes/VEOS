-- REGISTROS DOS SETORES REAIS (21/12/2026): quem usa de verdade grava como PRODUCAO; os robos de teste continuam separados por autor
-- (filtroAutor/idsTeste), como antes. Reversivel: alter table public.registros alter column ambiente set default 'TESTE';
alter table public.registros alter column ambiente set default 'PRODUCAO';
