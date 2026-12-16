-- Apenas em Postgres local descartável, com todas as migrações aplicadas.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(5);

select is((select count(*)::int from public.spells where not is_homebrew and catalog_key is null), 0, 'toda magia do catálogo tem chave');
select is((select count(*)::int from public.spells where catalog_key is not null), (select count(distinct catalog_key)::int from public.spells), 'nenhuma chave se repete');
select is((select name from public.spells where catalog_key = 'dnd5e.0013-119'), 'Bola de Fogo', 'a chave aponta para a magia certa');
update public.spells set name = 'Outro nome' where catalog_key = 'dnd5e.0013-119';
select is((select level from public.spells where catalog_key = 'dnd5e.0013-119'), 3, 'a chave sobrevive a uma retradução');
select is((select count(*)::int from public.spells where is_homebrew and catalog_key is not null), 0, 'magia personalizada fica sem chave');

select * from finish();
rollback;
