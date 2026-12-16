begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

insert into auth.users (id, email) values
	('77000000-0000-0000-0000-000000000001', 'mestra@exemplo.test'),
	('77000000-0000-0000-0000-000000000002', 'jogador@exemplo.test'),
	('77000000-0000-0000-0000-000000000003', 'de-fora@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('77100000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('77200000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000001',
	 '77100000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('77200000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000001', 'owner'),
	('77200000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000002', 'viewer')
on conflict do nothing;
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('77400000-0000-0000-0000-000000000001', '77200000-0000-0000-0000-000000000001', 'Cais', true),
	('77400000-0000-0000-0000-000000000002', '77200000-0000-0000-0000-000000000001', 'Estalagem', false);
insert into public.vtt_tokens (scene_id, name, is_hidden) values
	('77400000-0000-0000-0000-000000000001', 'Barqueiro', false),
	('77400000-0000-0000-0000-000000000001', 'Espreitador', true),
	('77400000-0000-0000-0000-000000000002', 'Traidor', false);
insert into public.vtt_walls (scene_id, x1, y1, x2, y2)
	select id, 0, 0, 10, 0 from public.vtt_scenes where campaign_id = '77200000-0000-0000-0000-000000000001';
insert into public.vtt_light_zones (scene_id, shape, level, geometry)
	select id, 'circle', 'bright', '{"x":0,"y":0,"radius":50}' from public.vtt_scenes where campaign_id = '77200000-0000-0000-0000-000000000001';
insert into public.vtt_fog_states (scene_id)
	select id from public.vtt_scenes where campaign_id = '77200000-0000-0000-0000-000000000001';

create function pg_temp.entra(n int) returns void language sql as $$
	select set_config('request.jwt.claims',
		format('{"sub":"77000000-0000-0000-0000-00000000000%s","role":"authenticated"}', n), true)
$$;
create function pg_temp.conta() returns text language sql as $$
	select (select count(*) from public.vtt_tokens) || ',' || (select count(*) from public.vtt_walls)
		|| ',' || (select count(*) from public.vtt_light_zones) || ',' || (select count(*) from public.vtt_fog_states)
$$;
set local role authenticated;

select pg_temp.entra(2);
select results_eq($$ select name from public.vtt_tokens $$, array['Barqueiro'],
	'o jogador recebe só a peça visível da cena em jogo');
select is(pg_temp.conta(), '1,1,1,1', 'e só as paredes, luzes e névoa dela');
select is_empty($$ select 1 from public.vtt_tokens where scene_id = '77400000-0000-0000-0000-000000000002' $$,
	'perguntar pela cena fechada não traz nada');
select is((select count(*)::int from public.vtt_scenes), 1, 'a cena fechada continua invisível');

select pg_temp.entra(1);
select is(pg_temp.conta(), '3,2,2,2', 'a mestra recebe tudo');
select pg_temp.entra(3);
select is(pg_temp.conta(), '0,0,0,0', 'quem é de fora não recebe nada');

reset role;
update public.vtt_scenes set is_active = false where id = '77400000-0000-0000-0000-000000000001';
set local role authenticated;
select pg_temp.entra(2);
select is(pg_temp.conta(), '0,0,0,0', 'sem cena em jogo, o jogador não recebe nada');
reset role;
update public.vtt_scenes set is_active = true where id = '77400000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.entra(2);
select results_eq($$ select name from public.vtt_tokens $$, array['Traidor'], 'publicar a cena libera as peças dela');
select is(pg_temp.conta(), '1,1,1,1', 'com paredes, luzes e névoa');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is_empty($$ select 1 from public.vtt_tokens union all select 1 from public.vtt_walls $$, 'visitante recebe vazio, sem erro');
reset role;
select is((select count(*)::int from pg_policies where tablename in ('vtt_tokens', 'vtt_walls', 'vtt_light_zones', 'vtt_fog_states')
	and cmd = 'SELECT' and qual like '%can_read_vtt_scene%'), 4, 'as quatro leituras usam a mesma regra');
select * from finish();
rollback;
