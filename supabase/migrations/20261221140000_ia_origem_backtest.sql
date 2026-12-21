-- Teste de qualidade dos agentes com orcamentos antigos do Zoho: as execucoes ficam marcadas como 'backtest'
-- (a medicao de tokens por diretor continua separando uso real de teste).
alter table public.ia_execucoes drop constraint ia_execucoes_origem_check;
alter table public.ia_execucoes add constraint ia_execucoes_origem_check check (origem in ('pergunta', 'evento', 'backtest'));
