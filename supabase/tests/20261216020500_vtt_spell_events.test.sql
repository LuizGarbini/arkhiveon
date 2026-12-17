-- Apenas em Postgres local descartável, com todas as migrações aplicadas.
begin;
create extension if not exists pgtap with schema extensions;

do $$
declare
	gm constant uuid := '75100000-0000-0000-0000-000000000001';
	player constant uuid := '75100000-0000-0000-0000-000000000002';
	other constant uuid := '75100000-0000-0000-0000-000000000003';
	outsider constant uuid := '75100000-0000-0000-0000-000000000004';
	world constant uuid := gen_random_uuid();
	campaign constant uuid := '75120000-0000-0000-0000-000000000001';
	scene constant uuid := '75130000-0000-0000-0000-000000000001';
	draft constant uuid := '75130000-0000-0000-0000-000000000002';
	sheet constant uuid := '75140000-0000-0000-0000-000000000001';
	lich constant uuid := '75140000-0000-0000-0000-000000000002';
begin
	insert into auth.users (id, email) values
		(gm, 'fx-gm@example.invalid'), (player, 'fx-player@example.invalid'),
		(other, 'fx-other@example.invalid'), (outsider, 'fx-out@example.invalid');
	insert into public.worlds (id, owner_user_id, name) values (world, gm, 'Mundo');
	insert into public.campaigns (id, owner_id, world_id, name, member_limit) values (campaign, gm, world, 'Mesa', 10);
	insert into public.memberships (campaign_id, user_id, role) values
		(campaign, gm, 'owner'), (campaign, player, 'viewer'), (campaign, other, 'viewer')
		on conflict (campaign_id, user_id) do update set role = excluded.role;
	insert into public.characters (id, campaign_id, name, user_id, created_by, system, data) values
		(sheet, campaign, 'Maga', player, player, 'dnd5e', '{"spellSlotsState":{"slots":{"3":{"total":9,"used":0}},"pact":{"level":5,"total":2,"used":0}}}'),
		(lich, campaign, 'Lich', gm, gm, 'dnd5e', '{"spellSlotsState":{"slots":{"3":{"total":9,"used":0}}}}');
	insert into public.vtt_scenes (id, campaign_id, name, is_active) values (scene, campaign, 'Cripta', true), (draft, campaign, 'Rascunho', false);
	insert into public.vtt_tokens (id, scene_id, name, character_id, is_hidden, layer) values
		('75150000-0000-0000-0000-000000000001', scene, 'Maga', sheet, false, 'token'),
		('75150000-0000-0000-0000-000000000002', scene, 'Guarda', null, false, 'token'),
		('75150000-0000-0000-0000-000000000003', scene, 'Oculto', null, true, 'token'),
		('75150000-0000-0000-0000-000000000004', scene, 'Do mestre', null, false, 'gm'),
		('75150000-0000-0000-0000-000000000005', scene, 'Lich', lich, true, 'token'),
		('75150000-0000-0000-0000-000000000006', draft, 'Maga no rascunho', sheet, false, 'token');
end;
$$;

create function pg_temp.cast_it(event text, targets uuid[], caster uuid default '75150000-0000-0000-0000-000000000001',
	place uuid default '75130000-0000-0000-0000-000000000001', sheet uuid default '75140000-0000-0000-0000-000000000001',
	share boolean default true, slot text default '3')
returns jsonb language sql as $$
	select public.cast_vtt_spell(event::uuid, 3, slot, sheet, null, null, place, caster, targets, 'dnd5e.0013-119', share)
$$;
set local role authenticated;
select plan(19);

set local request.jwt.claim.sub = '75100000-0000-0000-0000-000000000002';
select ok(not (pg_temp.cast_it('75160000-0000-0000-0000-000000000001', array['75150000-0000-0000-0000-000000000002']::uuid[]) ? 'shared'), 'Conjuração comum');
select is(pg_temp.cast_it('75160000-0000-0000-0000-000000000001', array['75150000-0000-0000-0000-000000000002']::uuid[])->>'replayed', 'true', 'Reenvio reconhecido');
select is(pg_temp.cast_it('75160000-0000-0000-0000-000000000002',
	array['75150000-0000-0000-0000-000000000002', '75150000-0000-0000-0000-000000000003', '75150000-0000-0000-0000-000000000004']::uuid[]) - 'spellSlotsState',
	'{"replayed":false}'::jsonb, 'A resposta não conta que havia alvo oculto');
select lives_ok($$select pg_temp.cast_it('75160000-0000-0000-0000-000000000003', array['75150000-0000-0000-0000-000000000003']::uuid[])$$, 'Só alvo oculto: lança');
select lives_ok($$select pg_temp.cast_it('75160000-0000-0000-0000-000000000004', '{}', slot => 'pact')$$, 'Sem alvo');
select lives_ok($$select pg_temp.cast_it('75160000-0000-0000-0000-000000000005', '{}', '75150000-0000-0000-0000-000000000006', '75130000-0000-0000-0000-000000000002')$$, 'Em cena não publicada');
select throws_ok($$select pg_temp.cast_it('75160000-0000-0000-0000-000000000006', '{}', '75150000-0000-0000-0000-000000000002')$$,
	'22023', null, 'Não dá para lançar pelo token de outra pessoa');
select is((select (data#>>'{spellSlotsState,slots,3,used}')::integer from public.characters where id = '75140000-0000-0000-0000-000000000001'),
	4, 'O pedido recusado não gastou');

set local request.jwt.claim.sub = '75100000-0000-0000-0000-000000000001';
select lives_ok($$select pg_temp.cast_it('75160000-0000-0000-0000-000000000007', array['75150000-0000-0000-0000-000000000002']::uuid[],
	'75150000-0000-0000-0000-000000000005', sheet => '75140000-0000-0000-0000-000000000002')$$, 'Conjurador oculto');
select lives_ok($$select pg_temp.cast_it('75160000-0000-0000-0000-000000000008', '{}', sheet => '75140000-0000-0000-0000-000000000001', share => false)$$, 'Conjuração reservada ao mestre');

set local request.jwt.claim.sub = '75100000-0000-0000-0000-000000000003';
select is((select array_agg(right(id::text, 1) order by id) from public.vtt_spell_events), array['1', '2', '4'], 'A mesa só recebe os avisos públicos');
select is((select target_token_ids from public.vtt_spell_events where id = '75160000-0000-0000-0000-000000000002'),
	array['75150000-0000-0000-0000-000000000002']::uuid[], 'Alvo oculto e da camada do mestre saem da lista');
select is((select slot_level from public.vtt_spell_events where id = '75160000-0000-0000-0000-000000000004'), 5, 'Espaço de Pacto leva o próprio nível');
select is((select slot_level from public.vtt_spell_events where id = '75160000-0000-0000-0000-000000000001'), 3, 'Espaço comum também');
select throws_ok($$insert into public.vtt_spell_events (id, scene_id, caster_token_id) values
	(gen_random_uuid(), '75130000-0000-0000-0000-000000000001', '75150000-0000-0000-0000-000000000001')$$, '42501', null, 'Ninguém forja aviso');
select throws_ok($$delete from public.vtt_spell_events$$, '42501', null, 'Nem apaga');
set local request.jwt.claim.sub = '75100000-0000-0000-0000-000000000004';
select is((select count(*) from public.vtt_spell_events), 0::bigint, 'Quem é de fora não vê nada');
reset role;
set local role anon;
select throws_ok($$select * from public.vtt_spell_events$$, '42501', null, 'Anônimo não lê');
select ok(not has_function_privilege('public.cast_vtt_spell(uuid,integer,text,uuid,uuid,jsonb,uuid,uuid,uuid[],text,boolean)', 'execute')
	and not has_function_privilege('public.change_spell_slots(uuid,text,uuid,uuid,text,integer,jsonb,integer)', 'execute'), 'Anônimo não lança');

select * from finish();
rollback;
