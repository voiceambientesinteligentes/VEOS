-- ESTOQUE (22/12/2026): busca sem depender de acento (com marca e categoria) e inventario inicial com custo.
-- (1) produtos.busca_norm = minusculas e sem acento de nome, marca, modelo, codigo, categoria e item do Zoho, mantida por
--     gatilho. A API normaliza o termo do mesmo jeito ("presenca" acha "Presença"). Uso: GET fluxo/estoque (e quem mais quiser).
-- (2) o custo medio com o AJUSTE POSITIVO com custo (inventario inicial em lote) ficou na migracao 20261223005000.
create extension if not exists unaccent with schema extensions;

create or replace function public.texto_busca(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;
revoke execute on function public.texto_busca(text) from public, anon, authenticated;

alter table public.produtos add column if not exists busca_norm text;

create or replace function public.produtos_busca_norm() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.busca_norm := public.texto_busca(concat_ws(' ', new.nome, new.marca, new.modelo, new.codigo, new.categoria, new.zoho_item_id));
  return new;
end $$;
revoke execute on function public.produtos_busca_norm() from public, anon, authenticated;

drop trigger if exists produtos_busca_norm on public.produtos;
create trigger produtos_busca_norm before insert or update of nome, marca, modelo, codigo, categoria, zoho_item_id on public.produtos
  for each row execute function public.produtos_busca_norm();

-- carga das linhas que ja existem (sem mexer em atualizado_em)
update public.produtos set busca_norm = public.texto_busca(concat_ws(' ', nome, marca, modelo, codigo, categoria, zoho_item_id))
where busca_norm is distinct from public.texto_busca(concat_ws(' ', nome, marca, modelo, codigo, categoria, zoho_item_id));

-- a view estoque_saldos final (custo medio por ciclo + ajuste positivo com custo + sem robos) esta em 20261223005000
