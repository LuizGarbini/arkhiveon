-- Run against disposable PostgreSQL with the VTT dice migrations applied.
begin;

insert into auth.users (id, email) values
	('71300000-0000-0000-0000-000000000001', 'd20-owner@example.invalid'),
	('71300000-0000-0000-0000-000000000002', 'd20-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('71310000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001', 'Mundo de teste');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001',
	 '71310000-0000-0000-0000-000000000001', 'Mesa de teste', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001', 'owner'),
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;

set local role authenticated;

do $$
declare
	campaign constant uuid := '71320000-0000-0000-0000-000000000001';
	player constant text := '71300000-0000-0000-0000-000000000002';
	owner constant text := '71300000-0000-0000-0000-000000000001';
	response jsonb;
	details jsonb;
	stored_total integer;
	first_die integer;
	second_die integer;
	expected integer;
	mode text;
	secret_id uuid;
begin
	perform set_config('request.jwt.claim.sub', player, true);
	foreach mode in array array['kh1', 'kl1']
	loop
		for run in 1..8 loop
			response := public.roll_dice(campaign, null, '2D20' || mode || ' +05', false, null, null);
			select r.details, r.total into strict details, stored_total
			from public.vtt_roll_results r where r.roll_id = (response->>'id')::uuid;

			first_die := (details #>> '{rolls,0}')::integer;
			second_die := (details #>> '{rolls,1}')::integer;
			expected := case mode when 'kh1' then greatest(first_die, second_die)
				else least(first_die, second_die) end + 5;
			if jsonb_array_length(details->'rolls') is distinct from 2
				or first_die is null or first_die not between 1 and 20
				or second_die is null or second_die not between 1 and 20
				or stored_total is distinct from expected
				or (response->>'total')::integer is distinct from expected
				or details->>'formula' is distinct from '2d20' || mode || '+5'
			then
				raise exception 'Unexpected stored roll: % / %', response, details;
			end if;
		end loop;
	end loop;

	begin
		perform public.roll_dice(campaign, null, '2d20kh1+1d6', false, null, null);
		raise exception 'An unsupported keep pool was accepted';
	exception when invalid_parameter_value then null;
	end;

	perform set_config('request.jwt.claim.sub', owner, true);
	response := public.roll_dice(campaign, null, '2d20kl1-1', true, null, null);
	secret_id := (response->>'id')::uuid;
	perform set_config('request.jwt.claim.sub', player, true);
	if not exists (select 1 from public.vtt_rolls where id = secret_id and is_secret and formula is null)
		or exists (select 1 from public.vtt_roll_results where roll_id = secret_id)
	then
		raise exception 'The public history disclosed a secret roll';
	end if;
end;
$$;

rollback;
