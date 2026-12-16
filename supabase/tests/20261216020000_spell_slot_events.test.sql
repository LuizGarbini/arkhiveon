-- Apenas em Postgres local descartável, com todas as migrações aplicadas.
begin;
create extension if not exists pgtap with schema extensions;

do $$
declare
	gm constant uuid := '74100000-0000-0000-0000-000000000001';
	player constant uuid := '74100000-0000-0000-0000-000000000002';
	other constant uuid := '74100000-0000-0000-0000-000000000003';
	outsider constant uuid := '74100000-0000-0000-0000-000000000004';
	world constant uuid := gen_random_uuid();
	campaign constant uuid := '74120000-0000-0000-0000-000000000001';
	scene constant uuid := '74130000-0000-0000-0000-000000000001';
begin
	insert into auth.users (id, email) values
		(gm, 'slots-gm@example.invalid'), (player, 'slots-player@example.invalid'),
		(other, 'slots-other@example.invalid'), (outsider, 'slots-out@example.invalid');
	insert into public.worlds (id, owner_user_id, name) values (world, gm, 'Mundo');
	insert into public.campaigns (id, owner_id, world_id, name, member_limit) values (campaign, gm, world, 'Mesa', 10);
	insert into public.memberships (campaign_id, user_id, role) values
		(campaign, gm, 'owner'), (campaign, player, 'viewer'), (campaign, other, 'viewer')
		on conflict (campaign_id, user_id) do update set role = excluded.role;
	insert into public.characters (id, campaign_id, name, user_id, created_by, system, data) values
		('74140000-0000-0000-0000-000000000001', campaign, 'Maga', player, player, 'dnd5e',
			'{"notes":"fica","hitDiceUsed":3,"deathSaves":{"successes":1,"failures":2},"spellSlotsState":{"slots":{"1":{"total":4,"used":3},"3":{"total":2,"used":0}},"pact":{"level":2,"total":2,"used":1}}}'),
		('74140000-0000-0000-0000-000000000002', campaign, 'Antiga', player, player, 'dnd5e', '{"spellSlots":"Nv1: 2"}');
	insert into public.vtt_scenes (id, campaign_id, name, is_active) values (scene, campaign, 'Cripta', true);
	insert into public.vtt_tokens (id, scene_id, name, hp_current, hp_max, has_independent_sheet)
		values ('74150000-0000-0000-0000-000000000001', scene, 'Cópia', 10, 10, true);
	insert into public.vtt_token_sheets (token_id, scene_id, data) values
		('74150000-0000-0000-0000-000000000001', scene, '{"spellSlotsState":{"slots":{"1":{"total":1,"used":0}}}}');
end;
$$;

create function pg_temp.used(pool text) returns integer language sql security definer as $$
	select s.used from public.characters c, public._spell_slot_pools(c.data->'spellSlotsState') s
	where c.id = '74140000-0000-0000-0000-000000000001' and s.pool = $1
$$;
create function pg_temp.slots(one integer, three integer, pact integer) returns jsonb language sql as $$
	select jsonb_build_object('spellSlotsState', jsonb_build_object(
		'slots', jsonb_build_object('1', jsonb_build_object('total', 4, 'used', one), '3', jsonb_build_object('total', 2, 'used', three)),
		'pact', jsonb_build_object('level', 2, 'total', 2, 'used', pact)))
$$;
set local role authenticated;
select plan(39);

-- Último espaço e id repetido ------------------------------------------------
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000002';
select is(public.change_spell_slots('74160000-0000-0000-0000-000000000001', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)->>'replayed', 'false', 'O jogador lança com a própria ficha');
select is(pg_temp.used('1'), 4, 'Gastou o último espaço');
select is(public.change_spell_slots('74160000-0000-0000-0000-000000000001', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)->>'replayed', 'true', 'Repetir o id é reconhecido');
select is(pg_temp.used('1'), 4, 'Repetir o id não gasta de novo');
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000002', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)$$, '23514', null, 'Sem saldo, o segundo pedido é recusado');
select is(pg_temp.used('1'), 4, 'A recusa não altera a ficha');
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000001', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '3', p_spell_level => 1)$$, '22023', null, 'O mesmo id não vale para outro espaço');
select is(pg_temp.used('3'), 0, 'E o outro espaço continua inteiro');

-- Escolha do espaço -----------------------------------------------------------
select lives_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000003', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '3', p_spell_level => 1)$$, 'Círculo superior é aceito');
select is(pg_temp.used('3'), 1, 'E gasta do círculo escolhido');
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000004', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => 'pact', p_spell_level => 3)$$, '22023', null, 'Pacto de nível 2 não lança magia de 3º círculo');
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000004', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '9', p_spell_level => 3)$$, '23514', null, 'Espaço que a ficha não tem');
select lives_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000004', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => 'pact', p_spell_level => 2)$$, 'O id recusado continua livre para tentar de novo');
select is(pg_temp.used('pact'), 2, 'Espaço de Pacto gasto');
select lives_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000005', 'cast', '74140000-0000-0000-0000-000000000001',
	p_spell_level => 0)$$, 'Truque não pede espaço');
select is(pg_temp.used('1') + pg_temp.used('3') + pg_temp.used('pact'), 7, 'Truque não gasta nada');
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000006', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 0)$$, '22023', null, 'Truque com espaço é recusado');

-- Descanso e tela atrasada ----------------------------------------------------
select is(public.change_spell_slots('74160000-0000-0000-0000-000000000007', 'short_rest', '74140000-0000-0000-0000-000000000001')
	->'spellSlotsState'->'pact'->>'used', '0', 'Descanso curto devolve o Pacto');
select is(pg_temp.used('1'), 4, 'Descanso curto não devolve os outros');
select is((public.change_spell_slots('74160000-0000-0000-0000-000000000008', 'long_rest', '74140000-0000-0000-0000-000000000001',
	p_hit_dice_recovered => 2) - 'spellSlotsState' - 'replayed'),
	'{"hitDiceUsed":1,"deathSaves":{"successes":0,"failures":0}}'::jsonb, 'Descanso longo ajusta dados de vida e salvaguardas');
select is(pg_temp.used('1') + pg_temp.used('3') + pg_temp.used('pact'), 0, 'Descanso longo devolve tudo');
select throws_ok($$select public.set_character_resources('74140000-0000-0000-0000-000000000001', pg_temp.slots(4, 2, 0))$$,
	'22023', null, 'Tela antiga não desfaz o descanso');
select throws_ok($$select public.set_character_resources('74140000-0000-0000-0000-000000000001', pg_temp.slots(1, 1, 0))$$,
	'22023', null, 'Nem com poucos espaços de diferença');
select is(pg_temp.used('1') + pg_temp.used('3') + pg_temp.used('pact'), 0, 'O descanso continua valendo');
select lives_ok($$select public.set_character_resources('74140000-0000-0000-0000-000000000001', pg_temp.slots(1, 0, 0))$$,
	'Versão anterior do app em dia ainda gasta um espaço');
select throws_ok($$select public.set_character_resources('74140000-0000-0000-0000-000000000001', pg_temp.slots(1, 0, 0))$$,
	'22023', null, 'Duas telas antigas no mesmo espaço: a segunda é recusada');
select lives_ok($$select public.set_character_resources('74140000-0000-0000-0000-000000000001', '{"inspiration":2}')$$,
	'Os outros recursos seguem como antes');
select lives_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000009', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)$$, 'Conjuração atrasada gasta só um do estado atual');
select is(pg_temp.used('1'), 2, 'Um gasto antigo mais um novo');
select lives_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000008', 'long_rest', '74140000-0000-0000-0000-000000000001',
	p_hit_dice_recovered => 2)$$, 'Reenvio do descanso');
select is(pg_temp.used('1'), 2, 'Reenviar o descanso não apaga gastos posteriores');
select is((select data->>'notes' from public.characters where id = '74140000-0000-0000-0000-000000000001'), 'fica', 'O resto da ficha não muda');

-- Ficha antiga, cópia e permissões --------------------------------------------
select is(public.change_spell_slots('74160000-0000-0000-0000-000000000010', 'spend', '74140000-0000-0000-0000-000000000002',
	p_slot => '1', p_initial_slots => '{"slots":{"1":{"total":2,"used":0}}}')#>>'{spellSlotsState,slots,1,used}', '1', 'Ficha só com texto ganha contador');
select is(public.change_spell_slots('74160000-0000-0000-0000-000000000011', 'spend', '74140000-0000-0000-0000-000000000002',
	p_slot => '1', p_initial_slots => '{"slots":{"1":{"total":9,"used":0}}}')#>>'{spellSlotsState,slots,1,used}', '2', 'Depois disso a leitura da tela é ignorada');
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000012', 'cast', p_token_id => '74150000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)$$, '42501', null, 'Jogador não mexe na cópia do mestre');
select throws_ok($$select * from public.spell_slot_events$$, '42501', null, 'O registro não é lido direto');
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000003';
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000013', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)$$, '42501', null, 'Outro jogador não gasta por você');
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000004';
select throws_ok($$select public.change_spell_slots('74160000-0000-0000-0000-000000000013', 'cast', '74140000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)$$, '42501', null, 'Quem é de fora também não');
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000001';
select is(public.change_spell_slots('74160000-0000-0000-0000-000000000014', 'cast', p_token_id => '74150000-0000-0000-0000-000000000001',
	p_slot => '1', p_spell_level => 1)#>>'{spellSlotsState,slots,1,used}', '1', 'O mestre gasta da cópia');

select * from finish();
rollback;
