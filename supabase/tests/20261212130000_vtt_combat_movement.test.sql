begin;

insert into auth.users (id, email) values
	('71500000-0000-0000-0000-000000000001', 'movement-owner@example.invalid'),
	('71500000-0000-0000-0000-000000000002', 'movement-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('71510000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71520000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000001',
	 '71510000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71520000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000001', 'owner'),
	('71520000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, is_active) values
	('71530000-0000-0000-0000-000000000001', '71520000-0000-0000-0000-000000000001', true);
insert into public.vtt_tokens (id, scene_id, name, controlled_by) values
	('71540000-0000-0000-0000-000000000001', '71530000-0000-0000-0000-000000000001',
	 'Batedora', '["71500000-0000-0000-0000-000000000002"]'),
	('71540000-0000-0000-0000-000000000002', '71530000-0000-0000-0000-000000000001',
	 'Guardião', '[]');

set local role authenticated;

do $$
declare
	owner constant uuid := '71500000-0000-0000-0000-000000000001';
	player constant uuid := '71500000-0000-0000-0000-000000000002';
	scene constant uuid := '71530000-0000-0000-0000-000000000001';
	hero constant uuid := '71540000-0000-0000-0000-000000000001';
	guard constant uuid := '71540000-0000-0000-0000-000000000002';
	first uuid;
	second uuid;
begin
	perform set_config('request.jwt.claim.sub', owner::text, true);
	update public.vtt_scenes set combat_round = 1 where id = scene returning combat_id into first;
	if first is null then raise exception 'The first combat is missing its id'; end if;
	update public.vtt_scenes set combat_round = 2 where id = scene returning combat_id into second;
	if first is distinct from second then raise exception 'Changing rounds reset the combat id'; end if;

	insert into public.vtt_token_moves (scene_id, token_id, token_name, from_x, from_y, to_x, to_y, distance, round, combat_id)
	values (scene, hero, 'Batedora', 0, 0, 50, 0, 1.5, 2, first),
		(scene, guard, 'Guardião', 0, 0, 50, 0, 1.5, 2, first),
		(scene, hero, 'Batedora', 0, 0, 50, 0, 1.5, null, null);
	perform set_config('request.jwt.claim.sub', player::text, true);
	if (select array_agg(token_id) from public.vtt_token_moves where scene_id = scene) is distinct from array[hero]
	then raise exception 'The player did not receive exactly their combat movement'; end if;

	perform set_config('request.jwt.claim.sub', owner::text, true);
	update public.vtt_scenes set combat_round = null where id = scene returning combat_id into second;
	if second is not null then raise exception 'The ended combat retained an id'; end if;
	update public.vtt_scenes set combat_round = 1 where id = scene returning combat_id into second;
	if second is null or first = second then raise exception 'The new combat reused an id'; end if;
	perform set_config('request.jwt.claim.sub', player::text, true);
	if exists (select 1 from public.vtt_token_moves where scene_id = scene)
	then raise exception 'The new combat reused history from the previous one'; end if;
end;
$$;

rollback;
