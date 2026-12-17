begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

insert into auth.users (id, email) values
	('79000000-0000-0000-0000-000000000001', 'mestra@exemplo.test'),
	('79000000-0000-0000-0000-000000000002', 'bento@exemplo.test'),
	('79000000-0000-0000-0000-000000000003', 'odila@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('79100000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001',
	 '79100000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001', 'owner'),
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000002', 'viewer'),
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000003', 'viewer')
on conflict do nothing;
insert into public.characters (id, campaign_id, user_id, created_by, system, data)
select id, '79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000002',
	'79000000-0000-0000-0000-000000000002', 'generic',
	jsonb_build_object('system', system) || '{"characterName":"Bento","health":15,"healthMax":21,"tempHealth":4,"hitDiceUsed":2,
	  "spellSlotsState":{"slots":{"1":{"total":4,"used":2},"2":{"total":2,"used":1}}}}'
from (values ('79300000-0000-0000-0000-000000000001'::uuid, 'dnd5e'), ('79300000-0000-0000-0000-000000000002', 'tormenta20')) v(id, system);
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('79400000-0000-0000-0000-000000000001', '79200000-0000-0000-0000-000000000001', 'Cais', true);
insert into public.vtt_tokens (id, scene_id, name, hp_current, hp_max, temp_hp, has_independent_sheet) values
	('79500000-0000-0000-0000-000000000001', '79400000-0000-0000-0000-000000000001', 'Cópia', 3, 30, 2, true);
insert into public.vtt_token_sheets (token_id, scene_id, data) values
	('79500000-0000-0000-0000-000000000001', '79400000-0000-0000-0000-000000000001',
	 '{"system":"dnd5e","spellSlotsState":{"slots":{"1":{"total":2,"used":2}}}}');

create function pg_temp.entra(n int) returns void language sql as $$
	select set_config('request.jwt.claims',
		format('{"sub":"79000000-0000-0000-0000-00000000000%s","role":"authenticated"}', n), true)
$$;
create function pg_temp.ev(n int) returns uuid language sql as $$
	select format('79600000-0000-0000-0000-00000000000%s', n)::uuid
$$;
create function pg_temp.bento() returns jsonb language sql as $$
	select data from public.characters where id = '79300000-0000-0000-0000-000000000001'
$$;
create temp table antes as select pg_temp.bento() d;
grant select on antes to authenticated;
set local role authenticated;

select pg_temp.entra(3);
select throws_ok($$ select public.take_long_rest(pg_temp.ev(1), '79300000-0000-0000-0000-000000000001') $$,
	'42501', null, 'outro jogador não descansa por ele');
select pg_temp.entra(2);
select is((public.take_long_rest(pg_temp.ev(1), '79300000-0000-0000-0000-000000000001', null, null, 1))->>'health',
	'21', 'o descanso devolve todo o PV');
select is(pg_temp.bento()->'spellSlotsState'->'slots'->'1'->>'used', '0', 'os espaços voltam');
select is(pg_temp.bento()->>'hitDiceUsed', '1', 'e parte dos dados de vida');
select is(pg_temp.bento()->>'tempHealth', '0', 'a vida temporária acaba');
select is((public.take_long_rest(pg_temp.ev(1), '79300000-0000-0000-0000-000000000001', null, null, 1))->>'replayed',
	'true', 'repetir o pedido não descansa de novo');
select is(pg_temp.bento()->>'hitDiceUsed', '1', 'os dados continuam iguais');

select pg_temp.entra(1);
select throws_ok($$ select public.undo_long_rest(pg_temp.ev(1)) $$, 'P0002', null, 'só quem descansou desfaz');
select pg_temp.entra(2);
select is((public.undo_long_rest(pg_temp.ev(1)))->>'health', '15', 'desfaz');
select is(pg_temp.bento(), (select d from antes), 'a ficha volta exatamente ao que era');
select lives_ok($$ select public.undo_long_rest(pg_temp.ev(1)) $$, 'repetir o desfazer não faz mal');

select public.take_long_rest(pg_temp.ev(2), '79300000-0000-0000-0000-000000000001');
select public.set_character_hp('79300000-0000-0000-0000-000000000001', 10);
select throws_ok($$ select public.undo_long_rest(pg_temp.ev(2)) $$, '23514', null, 'com a ficha mudada depois, não desfaz');
select is(pg_temp.bento()->>'health', '10', 'e o PV novo fica');

select is((public.take_long_rest(pg_temp.ev(3), '79300000-0000-0000-0000-000000000002'))->>'health',
	'15', 'em outro sistema, o PV não muda');
select is((select data->'spellSlotsState'->'slots'->'1'->>'used' from public.characters
	where id = '79300000-0000-0000-0000-000000000002'), '0', 'só os espaços');

select throws_ok($$ select public.take_long_rest(pg_temp.ev(4), null, '79500000-0000-0000-0000-000000000001') $$,
	'42501', null, 'o jogador não descansa a cópia do mestre');
select pg_temp.entra(1);
select public.take_long_rest(pg_temp.ev(4), null, '79500000-0000-0000-0000-000000000001');
select results_eq($$ select hp_current, temp_hp from public.vtt_tokens where id = '79500000-0000-0000-0000-000000000001' $$,
	$$ values (30, 0) $$, 'a cópia recupera o PV da peça');
select public.undo_long_rest(pg_temp.ev(4));
select results_eq($$ select hp_current, temp_hp from public.vtt_tokens where id = '79500000-0000-0000-0000-000000000001' $$,
	$$ values (3, 2) $$, 'e volta ao desfazer');
select is((select data->'spellSlotsState'->'slots'->'1'->>'used' from public.vtt_token_sheets
	where token_id = '79500000-0000-0000-0000-000000000001'), '2', 'com os espaços gastos de novo');
select throws_ok($$ select * from public.long_rests $$, '42501', null, 'o registro não é lido pela mesa');
reset role;
select ok(not has_function_privilege('anon', 'public.take_long_rest(uuid, uuid, uuid, jsonb, integer)', 'execute')
	and not has_function_privilege('anon', 'public.undo_long_rest(uuid)', 'execute'), 'visitante não chama');
select * from finish();
rollback;
