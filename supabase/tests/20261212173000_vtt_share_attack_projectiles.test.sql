begin;

insert into auth.users (id, email) values
	('71900000-0000-0000-0000-000000000001', 'projectile-owner@example.invalid'),
	('71900000-0000-0000-0000-000000000002', 'projectile-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('71910000-0000-0000-0000-000000000001', '71900000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71920000-0000-0000-0000-000000000001', '71900000-0000-0000-0000-000000000001',
	 '71910000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71920000-0000-0000-0000-000000000001', '71900000-0000-0000-0000-000000000001', 'owner'),
	('71920000-0000-0000-0000-000000000001', '71900000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, is_active) values
	('71930000-0000-0000-0000-000000000001', '71920000-0000-0000-0000-000000000001', true);
insert into public.vtt_tokens (id, scene_id, name, is_hidden) values
	('71940000-0000-0000-0000-000000000001', '71930000-0000-0000-0000-000000000001', 'Arqueira', false),
	('71940000-0000-0000-0000-000000000002', '71930000-0000-0000-0000-000000000001', 'Guardião', false),
	('71940000-0000-0000-0000-000000000003', '71930000-0000-0000-0000-000000000001', 'Invisível', true);

set local role authenticated;

do $$
declare
	owner constant text := '71900000-0000-0000-0000-000000000001';
	player constant text := '71900000-0000-0000-0000-000000000002';
	campaign constant uuid := '71920000-0000-0000-0000-000000000001';
	scene constant uuid := '71930000-0000-0000-0000-000000000001';
	archer constant uuid := '71940000-0000-0000-0000-000000000001';
	guard constant uuid := '71940000-0000-0000-0000-000000000002';
	hidden constant uuid := '71940000-0000-0000-0000-000000000003';
	public_id uuid;
	old_id uuid;
	secret_id uuid;
begin
	perform set_config('request.jwt.claim.sub', owner, true);
	public_id := (public.roll_vtt_targeted_attack(
		campaign, scene, archer, guard, '1d20', 'Arco', false, null, true
	)->>'id')::uuid;
	old_id := (public.roll_vtt_targeted_attack(
		campaign, scene, archer, guard, '1d20', 'Espada', false, null
	)->>'id')::uuid;
	secret_id := (public.roll_vtt_targeted_attack(
		campaign, scene, archer, hidden, '1d20', 'Arco', false, null, true
	)->>'id')::uuid;

	if not exists (select 1 from public.vtt_roll_results
		where roll_id = secret_id and not (details ? 'attack_check'))
	then raise exception 'A secret roll contains projectile metadata'; end if;

	perform set_config('request.jwt.claim.sub', player, true);
	if not exists (select 1 from public.vtt_roll_results where roll_id = public_id
		and details->'attack_check' = jsonb_build_object(
			'attacker_id', archer, 'target_id', guard, 'projectile', true
		) and not (details ? 'attack_damage'))
	then raise exception 'The spectator did not receive the authorized projectile'; end if;

	if not exists (select 1 from public.vtt_roll_results where roll_id = old_id
		and details->'attack_check' = jsonb_build_object(
			'attacker_id', archer, 'target_id', guard
		))
	then raise exception 'The legacy attack signature changed its result'; end if;

	if exists (select 1 from public.vtt_roll_results where roll_id = secret_id)
	then raise exception 'A spectator received a secret attack'; end if;

	begin
		perform public.roll_vtt_targeted_attack(
			campaign, scene, archer, guard, '1d20', 'Arco', false, null, true
		);
		raise exception 'A spectator rolled for a token they do not control';
	exception when insufficient_privilege then null;
	end;
end;
$$;

rollback;
