begin;

insert into auth.users (id, email) values
	('71400000-0000-0000-0000-000000000001', 'initiative-owner@example.invalid'),
	('71400000-0000-0000-0000-000000000002', 'initiative-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('71410000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71420000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000001',
	 '71410000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71420000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000001', 'owner'),
	('71420000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, is_active) values
	('71430000-0000-0000-0000-000000000001', '71420000-0000-0000-0000-000000000001', true),
	('71430000-0000-0000-0000-000000000002', '71420000-0000-0000-0000-000000000001', false);
insert into public.vtt_tokens (id, scene_id, name, layer, is_hidden) values
	('71440000-0000-0000-0000-000000000001', '71430000-0000-0000-0000-000000000001', 'Lia', 'token', false),
	('71440000-0000-0000-0000-000000000002', '71430000-0000-0000-0000-000000000001', 'Sombra', 'token', true),
	('71440000-0000-0000-0000-000000000003', '71430000-0000-0000-0000-000000000001', 'Reserva', 'gm', false),
	('71440000-0000-0000-0000-000000000004', '71430000-0000-0000-0000-000000000002', 'Rascunho', 'token', false),
	('71440000-0000-0000-0000-000000000005', '71430000-0000-0000-0000-000000000001', 'Sentinela', 'token', false);

set local role authenticated;

do $$
declare
	campaign constant uuid := '71420000-0000-0000-0000-000000000001';
	scene constant uuid := '71430000-0000-0000-0000-000000000001';
	draft constant uuid := '71430000-0000-0000-0000-000000000002';
	owner constant text := '71400000-0000-0000-0000-000000000001';
	player constant text := '71400000-0000-0000-0000-000000000002';
	visible constant uuid := '71440000-0000-0000-0000-000000000001';
	hidden constant uuid := '71440000-0000-0000-0000-000000000002';
	gm_only constant uuid := '71440000-0000-0000-0000-000000000003';
	in_draft constant uuid := '71440000-0000-0000-0000-000000000004';
	sentinel constant uuid := '71440000-0000-0000-0000-000000000005';
	selection jsonb := jsonb_build_array(
		jsonb_build_object('token_id', visible, 'modifier', 4, 'dex', 18),
		jsonb_build_object('token_id', hidden, 'modifier', 0),
		jsonb_build_object('token_id', gm_only, 'modifier', 0)
	);
	initiative integer;
begin
	perform set_config('request.jwt.claim.sub', player, true);
	begin
		perform public.vtt_roll_initiative(scene, selection);
		raise exception 'Player wrote initiative';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', owner, true);
	begin
		perform public.vtt_roll_initiative(scene, jsonb_build_array(
			jsonb_build_object('token_id', sentinel, 'modifier', 0),
			jsonb_build_object('token_id', in_draft, 'modifier', 0)
		));
		raise exception 'Token from a different scene was accepted';
	exception when invalid_parameter_value then null;
	end;

	if exists (select 1 from public.vtt_rolls where campaign_id = campaign)
		or exists (select 1 from public.vtt_combatants where scene_id = scene) then
		raise exception 'A partially rejected batch wrote data';
	end if;
	if (select count(*) from public.vtt_roll_initiative(scene, selection)) <> 3 then
		raise exception 'Missing combatants';
	end if;
	select c.initiative into strict initiative from public.vtt_combatants c where c.token_id = visible;
	if initiative not between 5 and 24 or
		(select c.initiative from public.vtt_roll_initiative(scene, jsonb_build_array(
			jsonb_build_object('token_id', visible, 'modifier', 8)
		)) c) is distinct from initiative then
		raise exception 'Retry changed the original initiative';
	end if;
	perform public.vtt_roll_initiative(draft,
		jsonb_build_array(jsonb_build_object('token_id', in_draft, 'modifier', 0)));

	perform set_config('request.jwt.claim.sub', player, true);
	if (select count(*) from public.vtt_rolls where campaign_id = campaign) <> 1
		or (select count(*) from public.vtt_combatants where scene_id in (scene, draft)) <> 1
		or not exists (
			select 1 from public.vtt_rolls roll
			join public.vtt_roll_results result on roll.id = result.roll_id
			where roll.campaign_id = campaign and roll.label = 'Iniciativa · Lia'
				and roll.formula = '1d20+4' and result.total = initiative
		) then
		raise exception 'The public log and initiative disagree or exposed a private token';
	end if;
end;
$$;

rollback;
