-- Run on disposable Postgres with the VTT migrations through passage after combat applied.
-- All fixtures and assertions run inside a transaction that rolls back.
begin;

insert into auth.users (id, email) values
	('71200000-0000-0000-0000-000000000001', 'passage-owner@example.invalid'),
	('71200000-0000-0000-0000-000000000002', 'passage-player@example.invalid');

insert into public.worlds (id, owner_user_id, name) values
	('71210000-0000-0000-0000-000000000001', '71200000-0000-0000-0000-000000000001', 'Mundo de teste');

insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71220000-0000-0000-0000-000000000001', '71200000-0000-0000-0000-000000000001',
	 '71210000-0000-0000-0000-000000000001', 'Mesa de teste', 10);

insert into public.memberships (campaign_id, user_id, role) values
	('71220000-0000-0000-0000-000000000001', '71200000-0000-0000-0000-000000000001', 'owner'),
	('71220000-0000-0000-0000-000000000001', '71200000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;

insert into public.vtt_scenes (id, campaign_id, name, is_active, width, height, map_scale) values
	('71230000-0000-0000-0000-000000000001', '71220000-0000-0000-0000-000000000001', 'Pátio', true, 100, 100, 1),
	('71230000-0000-0000-0000-000000000002', '71220000-0000-0000-0000-000000000001', 'Salão', false, 100, 100, 2),
	('71230000-0000-0000-0000-000000000003', '71220000-0000-0000-0000-000000000001', 'Cena sem passagem', false, 100, 100, 1);

insert into public.vtt_scene_passages (scene_id, destination_scene_id, label, x_ratio, y_ratio) values
	('71230000-0000-0000-0000-000000000001', '71230000-0000-0000-0000-000000000002', 'Porta', 0.4, 0.6);

insert into public.vtt_tokens (id, scene_id, name, x, y, hp_current, temp_hp, conditions, has_independent_sheet) values
	('71240000-0000-0000-0000-000000000001', '71230000-0000-0000-0000-000000000001', 'Batedora', 20, 40, 7, 2, '["poisoned"]', false),
	('71240000-0000-0000-0000-000000000002', '71230000-0000-0000-0000-000000000001', 'Clone', 35, 45, 11, 0, '[]', true),
	('71240000-0000-0000-0000-000000000004', '71230000-0000-0000-0000-000000000001', 'Vigia', 55, 55, 16, 0, '[]', false);

insert into public.vtt_token_sheets (token_id, scene_id, data) values
	('71240000-0000-0000-0000-000000000002', '71230000-0000-0000-0000-000000000001', '{"name":"Clone","level":3}');

insert into public.vtt_combatants (scene_id, token_id, initiative, sort_key) values
	('71230000-0000-0000-0000-000000000001', '71240000-0000-0000-0000-000000000002', 17, 0),
	('71230000-0000-0000-0000-000000000001', '71240000-0000-0000-0000-000000000004', 15, 1);

set local role authenticated;

do $$
declare
	source constant uuid := '71230000-0000-0000-0000-000000000001';
	destination constant uuid := '71230000-0000-0000-0000-000000000002';
	unlinked constant uuid := '71230000-0000-0000-0000-000000000003';
	watchman constant uuid := '71240000-0000-0000-0000-000000000004';
	scout constant uuid := '71240000-0000-0000-0000-000000000001';
	clone constant uuid := '71240000-0000-0000-0000-000000000002';
	positions constant jsonb := jsonb_build_array(
		jsonb_build_object('id', scout, 'x', 125, 'y', 125),
		jsonb_build_object('id', clone, 'x', 175, 'y', 125)
	);
	missing_token constant jsonb := jsonb_build_object(
		'id', '71240000-0000-0000-0000-000000000003', 'x', 25, 'y', 25
	);
begin
	perform set_config('request.jwt.claim.sub', '71200000-0000-0000-0000-000000000002', true);
	begin
		perform public.vtt_publish_passage_party(source, destination, 0.5, 0.5, positions);
		raise exception 'Player transported tokens';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', '71200000-0000-0000-0000-000000000001', true);
	begin
		perform public.vtt_publish_passage_party(source, unlinked, 0.5, 0.5, positions);
		raise exception 'Transport succeeded without a passage';
	exception when insufficient_privilege then null;
	end;

	update public.vtt_scenes set combat_round = 1,
		combat_turn_id = (select id from public.vtt_combatants where token_id = clone)
	where id = source;
	begin
		perform public.vtt_publish_passage_party(source, destination, 0.5, 0.5, positions);
		raise exception 'Transport moved a token still in combat';
	exception when check_violation then null;
	end;

	update public.vtt_scenes set combat_round = null, combat_turn_id = null where id = source;

	begin
		perform public.vtt_publish_passage_party(
			source, destination, 0.5, 0.5, positions || missing_token
		);
		raise exception 'Transport accepted an absent token';
	exception when serialization_failure then null;
	end;

	-- Positions are valid, but the publication itself fails after the token update.
	begin
		perform public.vtt_publish_passage_party(source, destination, 1.25, 0.5, positions);
		raise exception 'Transport accepted an invalid arrival point';
	exception when invalid_parameter_value then null;
	end;

	if (select count(*) from public.vtt_tokens where scene_id = source and id in (scout, clone)) <> 2
		or not exists (select 1 from public.vtt_scenes where id = source and is_active)
		or not exists (select 1 from public.vtt_token_sheets where token_id = clone and scene_id = source)
		or not exists (select 1 from public.vtt_combatants where token_id = clone and scene_id = source)
	then
		raise exception 'A rejected transport partially updated the scene, tokens or sheet';
	end if;

	if public.vtt_publish_passage_party(source, destination, 0.5, 0.55, positions)
		is distinct from destination
	then
		raise exception 'Transport did not return the destination';
	end if;

	if not exists (select 1 from public.vtt_scenes where id = destination and is_active
		and arrival_x_ratio = 0.5 and arrival_y_ratio = 0.55)
		or exists (select 1 from public.vtt_scenes where id = source and is_active)
		or not exists (select 1 from public.vtt_tokens where id = scout and scene_id = destination
			and x = 125 and y = 125 and hp_current = 7 and temp_hp = 2 and conditions = '["poisoned"]')
		or not exists (select 1 from public.vtt_tokens where id = clone and scene_id = destination
			and x = 175 and y = 125 and hp_current = 11 and has_independent_sheet)
		or not exists (select 1 from public.vtt_token_sheets where token_id = clone
			and scene_id = destination and data = '{"name":"Clone","level":3}')
		or exists (select 1 from public.vtt_combatants where token_id in (scout, clone))
		or not exists (select 1 from public.vtt_combatants where token_id = watchman and scene_id = source)
	then
		raise exception 'Publication, token state or independent sheet changed unexpectedly';
	end if;

	begin
		insert into public.vtt_combatants (scene_id, token_id, initiative, sort_key)
		values (source, clone, 17, 0);
		raise exception 'Initiative accepted the moved token in the old scene';
	exception when check_violation then null;
	end;

	raise notice 'PASSAGE: permissions, initiative, atomic rollback and sheet preservation passed';
end;
$$;

rollback;
