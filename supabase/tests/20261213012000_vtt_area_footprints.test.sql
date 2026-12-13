begin;

insert into auth.users (id, email) values
	('72200000-0000-0000-0000-000000000001', 'area-owner@example.invalid'),
	('72200000-0000-0000-0000-000000000002', 'area-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('72210000-0000-0000-0000-000000000001', '72200000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('72220000-0000-0000-0000-000000000001', '72200000-0000-0000-0000-000000000001',
	 '72210000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('72220000-0000-0000-0000-000000000001', '72200000-0000-0000-0000-000000000001', 'owner'),
	('72220000-0000-0000-0000-000000000001', '72200000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, is_active) values
	('72230000-0000-0000-0000-000000000001', '72220000-0000-0000-0000-000000000001', true);
insert into public.vtt_tokens (id, scene_id, name, layer, is_hidden) values
	('72240000-0000-0000-0000-000000000001', '72230000-0000-0000-0000-000000000001', 'Alvo', 'token', false);

set local role authenticated;

do $$
declare
	scene constant uuid := '72230000-0000-0000-0000-000000000001';
	batch constant uuid := '72250000-0000-0000-0000-000000000001';
	owner constant text := '72200000-0000-0000-0000-000000000001';
	viewer constant text := '72200000-0000-0000-0000-000000000002';
	target constant uuid := '72240000-0000-0000-0000-000000000001';
	outline constant jsonb := '{"origin":{"x":1,"y":2},"points":[{"x":0,"y":0},{"x":10,"y":0},{"x":0,"y":10}]}'::jsonb;
begin
	perform set_config('request.jwt.claim.sub', viewer, true);
	begin
		perform public.request_vtt_saves(scene, batch, array[target], 'dexterity', 14, 'Onda', outline);
		raise exception 'Player created an area batch';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', owner, true);
	begin
		perform public.request_vtt_saves(scene, batch, array[target], 'dexterity', 14, 'Onda',
			jsonb_set(outline, '{points,0,x}', '"inválido"'));
		raise exception 'Malformed coordinates were accepted';
	exception when invalid_parameter_value then null;
	end;
	if exists (select 1 from public.vtt_save_requests where batch_id = batch) then
		raise exception 'Invalid request wrote a partial batch';
	end if;

	perform public.request_vtt_saves(scene, batch, array[target], 'dexterity', 14, 'Onda', outline);
	perform public.request_vtt_saves(scene, batch, array[target], 'dexterity', 14, 'Onda',
		jsonb_set(outline, '{origin,x}', '90'));
	if (select count(*) from public.vtt_save_requests where batch_id = batch) <> 1
		or not exists (select 1 from public.vtt_save_area_footprints where batch_id = batch and footprint = outline) then
		raise exception 'Retry duplicated the requests or replaced the original contour';
	end if;

	perform set_config('request.jwt.claim.sub', viewer, true);
	if exists (select 1 from public.vtt_save_area_footprints where batch_id = batch) then
		raise exception 'Player can directly read a staff area snapshot';
	end if;
end;
$$;

rollback;
