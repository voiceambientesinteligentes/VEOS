-- PULSO AO ASSISTENTE (30/12/2026, pedido do Fernando): quando o Claude Code termina um pedido, o Muse (e cada assistente
-- conectado) precisa saber que ja pode usar a funcao nova. Antes, contado_em era um so: quem falasse primeiro com o VEOS
-- gastava o recado e os outros nao ficavam sabendo. contado_a guarda quem ja soube; '*' = nao ha o que contar.
-- Aditiva. Reversivel: alter table public.pedidos_avisos drop column contado_a;
alter table public.pedidos_avisos add column if not exists contado_a text[] not null default '{}';
update public.pedidos_avisos set contado_a = array['*'] where resolvido_em is not null and contado_a = '{}';
