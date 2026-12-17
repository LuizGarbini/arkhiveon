begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(6);

insert into auth.users (id, email) values
	('74000000-0000-0000-0000-000000000001', 'mestra@exemplo.test'),
	('74000000-0000-0000-0000-000000000002', 'jogador@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('74100000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('74200000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001',
	 '74100000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('74200000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001', 'owner'),
	('74200000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000002', 'viewer')
on conflict do nothing;
insert into public.characters (id, campaign_id, user_id, created_by, data) values
	('74300000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000001',
	 '74000000-0000-0000-0000-000000000002', '74000000-0000-0000-0000-000000000002', '{"characterName":"Odila"}');
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('74400000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000001', 'Cais', true);
insert into public.vtt_tokens (id, scene_id, character_id, name, x, y, layer) values
	('74500000-0000-0000-0000-000000000001', '74400000-0000-0000-0000-000000000001',
	 '74300000-0000-0000-0000-000000000001', 'Odila', 0, 0, 'token');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"74000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

select throws_ok(
	$$ update public.vtt_tokens set name = 'Outra' where id = '74500000-0000-0000-0000-000000000001' $$,
	'42501', null, 'com a campanha viva, o jogador continua sem mudar o nome'
);
select throws_ok(
	$$ update public.vtt_tokens set character_id = null where id = '74500000-0000-0000-0000-000000000001' $$,
	'42501', null, 'nem solta a ficha do token'
);
delete from public.campaigns where id = '74200000-0000-0000-0000-000000000001';
reset role;
select isnt_empty(
	$$ select 1 from public.campaigns where id = '74200000-0000-0000-0000-000000000001' $$,
	'o jogador não exclui a campanha'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"74000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
	$$ delete from public.campaigns where id = '74200000-0000-0000-0000-000000000001' $$,
	'a dona exclui a campanha com ficha na mesa'
);
reset role;
select is_empty(
	$$ select 1 from public.vtt_tokens where id = '74500000-0000-0000-0000-000000000001' $$,
	'os tokens saem junto'
);
select is_empty(
	$$ select 1 from public.characters where id = '74300000-0000-0000-0000-000000000001' $$,
	'e as fichas também'
);
select * from finish();
rollback;
