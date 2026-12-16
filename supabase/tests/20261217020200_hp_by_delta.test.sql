begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(34);

insert into auth.users (id, email) values
	('78000000-0000-0000-0000-000000000001', 'mestra@exemplo.test'),
	('78000000-0000-0000-0000-000000000002', 'odila@exemplo.test'),
	('78000000-0000-0000-0000-000000000003', 'bento@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('78100000-0000-0000-0000-000000000001', '78000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('78200000-0000-0000-0000-000000000001', '78000000-0000-0000-0000-000000000001',
	 '78100000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('78200000-0000-0000-0000-000000000001', '78000000-0000-0000-0000-000000000001', 'owner'),
	('78200000-0000-0000-0000-000000000001', '78000000-0000-0000-0000-000000000002', 'viewer'),
	('78200000-0000-0000-0000-000000000001', '78000000-0000-0000-0000-000000000003', 'viewer')
on conflict do nothing;
insert into public.characters (id, campaign_id, user_id, created_by, system, data) values
	('78300000-0000-0000-0000-000000000001', '78200000-0000-0000-0000-000000000001',
	 '78000000-0000-0000-0000-000000000002', '78000000-0000-0000-0000-000000000002', 'dnd5e',
	 '{"characterName":"Odila","health":24,"healthMax":24,"deathSaves":{"successes":1,"failures":2}}');
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('78400000-0000-0000-0000-000000000001', '78200000-0000-0000-0000-000000000001', 'Cais', true);
insert into public.vtt_tokens (id, scene_id, character_id, name, hp_current, hp_max, temp_hp, controlled_by, has_independent_sheet) values
	('78500000-0000-0000-0000-000000000001', '78400000-0000-0000-0000-000000000001',
	 '78300000-0000-0000-0000-000000000001', 'Odila', null, null, 0, '[]', false),
	('78500000-0000-0000-0000-000000000002', '78400000-0000-0000-0000-000000000001',
	 null, 'Lobo', 20, 20, 3, '["78000000-0000-0000-0000-000000000003"]', false),
	('78500000-0000-0000-0000-000000000003', '78400000-0000-0000-0000-000000000001',
	 null, 'Cópia', 0, 20, 0, '[]', true);
insert into public.vtt_token_sheets (token_id, scene_id, data) values
	('78500000-0000-0000-0000-000000000003', '78400000-0000-0000-0000-000000000001',
	 '{"deathSaves":{"successes":0,"failures":2}}');

create function pg_temp.entra(n int) returns void language sql as $$
	select set_config('request.jwt.claims',
		format('{"sub":"78000000-0000-0000-0000-00000000000%s","role":"authenticated"}', n), true)
$$;
create function pg_temp.ficha(p_delta int, p_id uuid default gen_random_uuid()) returns text language sql as $$
	select (r->>'current') || '/' || (r->>'max') || ' +' || (r->>'temp') from public.change_hp(
		p_id, p_delta, '78300000-0000-0000-0000-000000000001', '78500000-0000-0000-0000-000000000001') r
$$;
create function pg_temp.lobo(p_delta int) returns text language sql as $$
	select (r->>'current') || '/' || (r->>'max') || ' +' || (r->>'temp') from public.change_hp(
		gen_random_uuid(), p_delta, null, '78500000-0000-0000-0000-000000000002') r
$$;
create function pg_temp.morte() returns jsonb language sql as $$
	select data->'deathSaves' from public.characters where id = '78300000-0000-0000-0000-000000000001'
$$;
create function pg_temp.marca(p jsonb) returns void language sql as $$
	update public.characters set data = data || p where id = '78300000-0000-0000-0000-000000000001'
$$;
set local role authenticated;

select pg_temp.entra(1);
select is(pg_temp.ficha(-5), '19/24 +0', 'a mestra tira 5');
select pg_temp.entra(2);
select is(pg_temp.ficha(-5), '14/24 +0', 'a jogadora tira mais 5 e os dois contam');
select is(pg_temp.ficha(-1, '78600000-0000-0000-0000-000000000001'), '13/24 +0', 'um pedido com id');
select is(pg_temp.ficha(-1, '78600000-0000-0000-0000-000000000001'), '13/24 +0', 'repetir o mesmo id não fere de novo');
select throws_ok($$ select pg_temp.ficha(-2, '78600000-0000-0000-0000-000000000001') $$, '22023', null, 'nem serve para outro ajuste');
select is(pg_temp.ficha(50), '24/24 +0', 'cura para no máximo');
select is(pg_temp.ficha(-99), '0/24 +0', 'dano para no zero');
select is(pg_temp.morte(), '{"successes":1,"failures":2}'::jsonb, 'cair não mexe nas salvaguardas');
select is(pg_temp.ficha(1), '1/24 +0', 'recupera 1');
select is(pg_temp.morte(), '{"successes":0,"failures":0}'::jsonb, 'qualquer PV recuperado zera as falhas');
select pg_temp.entra(1);
select pg_temp.marca('{"deathSaves":{"successes":0,"failures":1},"health":0}');
select is(pg_temp.morte()->>'failures', '1', 'marca a falha a 0 PV');
select is((public.set_character_hp('78300000-0000-0000-0000-000000000001', 5))->>'health', '5', 'cura pelo caminho antigo');
select is(pg_temp.morte()->>'failures', '0', 'também zera');
select pg_temp.marca('{"deathSaves":{"successes":0,"failures":1},"health":0}');
select pg_temp.marca('{"health":8}');
select is(pg_temp.morte()->>'failures', '0', 'e pela edição direta da ficha');
select pg_temp.marca('{"tempHealth":7,"health":20}');
select is(pg_temp.ficha(-5), '20/24 +2', 'o dano gasta primeiro a vida temporária');
select is(pg_temp.ficha(-5), '17/24 +0', 'e o resto sai do PV');

select pg_temp.marca('{"tempHealth":3}');
select is(pg_temp.ficha(-5, '78600000-0000-0000-0000-000000000002'), '15/24 +0', 'um golpe para desfazer');
select pg_temp.entra(2);
select throws_ok($$ select public.undo_hp_change('78600000-0000-0000-0000-000000000002') $$, 'P0002', null, 'só quem ajustou desfaz');
select pg_temp.entra(1);
select is(public.undo_hp_change('78600000-0000-0000-0000-000000000002'), '{"current":17,"temp":3}'::jsonb, 'o desfazer devolve PV e temporária');
select is(public.undo_hp_change('78600000-0000-0000-0000-000000000002'), '{"current":17,"temp":3}'::jsonb, 'repetir não muda nada');
select is(pg_temp.ficha(-4, '78600000-0000-0000-0000-000000000003'), '16/24 +0', 'outro golpe');
select is(pg_temp.ficha(-1), '15/24 +0', 'alguém mexe depois');
select throws_ok($$ select public.undo_hp_change('78600000-0000-0000-0000-000000000003') $$, '23514', null, 'então não desfaz');

select pg_temp.entra(3);
select throws_ok($$ select pg_temp.ficha(-5) $$, '42501', null, 'outro jogador não mexe na ficha');
select is(pg_temp.lobo(-5), '18/20 +0', 'quem controla a peça ajusta, com a temporária na conta');
select pg_temp.entra(2);
select throws_ok($$ select pg_temp.lobo(-5) $$, '42501', null, 'quem não controla, não');
select is_empty($$ select 1 from public.vtt_tokens where hp_current = 13 $$, 'nada mudou');
select pg_temp.entra(1);
update public.vtt_tokens set is_hidden = true where id = '78500000-0000-0000-0000-000000000002';
select pg_temp.entra(3);
select throws_ok($$ select pg_temp.lobo(-5) $$, '42501', null, 'peça escondida fica fora do alcance');
select throws_ok($$ select * from public.hp_changes $$, '42501', null, 'o registro não é lido pela mesa');

select pg_temp.entra(1);
select is((public.change_hp(gen_random_uuid(), 4, null, '78500000-0000-0000-0000-000000000003'))->>'current', '4', 'a cópia recupera PV');
select is((select data->'deathSaves'->>'failures' from public.vtt_token_sheets
	where token_id = '78500000-0000-0000-0000-000000000003'), '0', 'e as salvaguardas dela zeram');
select throws_ok($$ select public.change_hp(gen_random_uuid(), 0, '78300000-0000-0000-0000-000000000001') $$, '22023', null, 'zero é recusado');
select pg_temp.entra(9);
select throws_ok($$ select pg_temp.ficha(-5) $$, '42501', null, 'quem é de fora não mexe');
reset role;
select ok(not has_function_privilege('anon', 'public.change_hp(uuid, integer, uuid, uuid)', 'execute'), 'visitante não chama');
select * from finish();
rollback;
