begin;

insert into auth.users (id, email) values
	('71600000-0000-0000-0000-000000000001', 'turn-owner@example.invalid'),
	('71600000-0000-0000-0000-000000000002', 'turn-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('71610000-0000-0000-0000-000000000001', '71600000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71620000-0000-0000-0000-000000000001', '71600000-0000-0000-0000-000000000001',
	 '71610000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71620000-0000-0000-0000-000000000001', '71600000-0000-0000-0000-000000000001', 'owner'),
	('71620000-0000-0000-0000-000000000001', '71600000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, is_active) values
	('71630000-0000-0000-0000-000000000001', '71620000-0000-0000-0000-000000000001', true);
insert into public.vtt_tokens (id, scene_id, name, controlled_by) values
	('71640000-0000-0000-0000-000000000001', '71630000-0000-0000-0000-000000000001',
	 'Batedora', '["71600000-0000-0000-0000-000000000002"]'),
	('71640000-0000-0000-0000-000000000002', '71630000-0000-0000-0000-000000000001',
	 'Guardião', '[]');

insert into public.vtt_combatants (id, scene_id, token_id, initiative, sort_key) values
	('71650000-0000-0000-0000-000000000001', '71630000-0000-0000-0000-000000000001',
	 '71640000-0000-0000-0000-000000000001', 18, 0),
	('71650000-0000-0000-0000-000000000002', '71630000-0000-0000-0000-000000000001',
	 '71640000-0000-0000-0000-000000000002', 10, 1);

set local role authenticated;

do $$
declare
	owner constant text := '71600000-0000-0000-0000-000000000001';
	player constant text := '71600000-0000-0000-0000-000000000002';
	scene constant uuid := '71630000-0000-0000-0000-000000000001';
	hero constant uuid := '71640000-0000-0000-0000-000000000001';
	guard constant uuid := '71640000-0000-0000-0000-000000000002';
	hero_turn constant uuid := '71650000-0000-0000-0000-000000000001';
	guard_turn constant uuid := '71650000-0000-0000-0000-000000000002';
	combat uuid;
begin
	perform set_config('request.jwt.claim.sub', owner, true);
	update public.vtt_scenes set combat_round = 1, combat_turn_id = hero_turn
	where id = scene returning combat_id into combat;
	update public.vtt_tokens set is_locked = true where id = hero;

	perform set_config('request.jwt.claim.sub', player, true);
	begin
		perform public.vtt_player_end_turn(scene, combat, 1, hero_turn);
		raise exception 'A locked token allowed ending the turn';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', owner, true);
	update public.vtt_tokens set is_locked = false where id = hero;
	update public.vtt_tokens set is_hidden = true where id = guard;

	perform set_config('request.jwt.claim.sub', player, true);
	if public.vtt_player_end_turn(scene, combat, 2, hero_turn) then
		raise exception 'Stale round was accepted';
	end if;
	if not public.vtt_player_end_turn(scene, combat, 1, hero_turn) then
		raise exception 'Player could not finish their turn';
	end if;
	if public.vtt_player_end_turn(scene, combat, 1, hero_turn) then
		raise exception 'Duplicate action advanced twice';
	end if;
	begin
		perform public.vtt_player_end_turn(scene, combat, 1, guard_turn);
		raise exception 'Player advanced the hidden enemy';
	exception when insufficient_privilege then null;
	end;
	if exists (select 1 from public.vtt_combatants where id = guard_turn) then
		raise exception 'Hidden combatant visible to the player';
	end if;

	perform set_config('request.jwt.claim.sub', owner, true);
	if not exists (select 1 from public.vtt_scenes where id = scene and combat_turn_id = guard_turn and combat_round = 1) then
		raise exception 'The next turn skipped the hidden enemy';
	end if;
	delete from public.vtt_combatants where id = guard_turn;
	update public.vtt_scenes set combat_turn_id = hero_turn where id = scene;
	perform set_config('request.jwt.claim.sub', player, true);
	if not public.vtt_player_end_turn(scene, combat, 1, hero_turn) then
		raise exception 'Player could not finish the last turn';
	end if;
	if not exists (select 1 from public.vtt_scenes where id = scene and combat_turn_id = hero_turn and combat_round = 2) then
		raise exception 'The last turn did not wrap to the next round';
	end if;
end;
$$;

rollback;
