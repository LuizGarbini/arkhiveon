begin;

insert into auth.users (id, email) values
	('72100000-0000-0000-0000-000000000001', 'spell-owner@example.invalid'),
	('72100000-0000-0000-0000-000000000002', 'spell-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('72110000-0000-0000-0000-000000000001', '72100000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('72120000-0000-0000-0000-000000000001', '72100000-0000-0000-0000-000000000001',
	 '72110000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('72120000-0000-0000-0000-000000000001', '72100000-0000-0000-0000-000000000001', 'owner'),
	('72120000-0000-0000-0000-000000000001', '72100000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, is_active) values
	('72130000-0000-0000-0000-000000000001', '72120000-0000-0000-0000-000000000001', true);
insert into public.vtt_tokens (id, scene_id, name, layer, is_hidden) values
	('72140000-0000-0000-0000-000000000001', '72130000-0000-0000-0000-000000000001', 'Maga', 'token', false),
	('72140000-0000-0000-0000-000000000002', '72130000-0000-0000-0000-000000000001', 'Guarda', 'token', false);

set local role authenticated;

do $$
declare
	campaign constant uuid := '72120000-0000-0000-0000-000000000001';
	scene constant uuid := '72130000-0000-0000-0000-000000000001';
	owner constant text := '72100000-0000-0000-0000-000000000001';
	viewer constant text := '72100000-0000-0000-0000-000000000002';
	mage constant uuid := '72140000-0000-0000-0000-000000000001';
	guard constant uuid := '72140000-0000-0000-0000-000000000002';
	spell uuid;
	secret uuid;
	arrow uuid;
begin
	perform set_config('request.jwt.claim.sub', viewer, true);
	begin
		perform public.roll_vtt_targeted_attack(campaign, scene, mage, guard, '1d20', null, false, null, 'spell'::text);
		raise exception 'Uncontrolled token cast a spell';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', owner, true);
	begin
		perform public.roll_vtt_targeted_attack(campaign, scene, mage, guard, '1d20', null, false, null, 'unknown'::text);
		raise exception 'Unknown projectile accepted';
	exception when invalid_parameter_value then null;
	end;
	spell := (public.roll_vtt_targeted_attack(campaign, scene, mage, guard,
		'1d20', 'Magia pública', false, null, 'spell'::text)->>'id')::uuid;
	secret := (public.roll_vtt_targeted_attack(campaign, scene, mage, guard,
		'1d20', 'Magia secreta', true, null, 'spell'::text)->>'id')::uuid;
	arrow := (public.roll_vtt_targeted_attack(campaign, scene, mage, guard,
		'1d20', 'Flecha', false, null, true)->>'id')::uuid;

	if exists (select 1 from public.vtt_roll_results where roll_id = secret and details ? 'attack_check') then
		raise exception 'A secret result includes public animation metadata';
	end if;

	perform set_config('request.jwt.claim.sub', viewer, true);
	if not exists (select 1 from public.vtt_roll_results where roll_id = spell
		and details #>> '{attack_check,projectile}' = 'spell')
		or not exists (select 1 from public.vtt_roll_results where roll_id = arrow
			and details #> '{attack_check,projectile}' = 'true'::jsonb)
		or exists (select 1 from public.vtt_roll_results where roll_id = secret) then
		raise exception 'A spectator received incorrect combat visuals';
	end if;
end;
$$;

rollback;
