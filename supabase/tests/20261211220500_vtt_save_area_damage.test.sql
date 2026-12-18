-- Disposable PostgreSQL only. All fixture data is rolled back.
begin;

insert into auth.users (id, email) values
	('71500000-0000-0000-0000-000000000001', 'damage-owner@example.invalid'),
	('71500000-0000-0000-0000-000000000002', 'damage-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('71510000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71520000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000001',
	 '71510000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71520000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000001', 'owner'),
	('71520000-0000-0000-0000-000000000001', '71500000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('71530000-0000-0000-0000-000000000001', '71520000-0000-0000-0000-000000000001', 'Cripta', true);
insert into public.characters (id, campaign_id, name, user_id, created_by, system, data) values
	('71560000-0000-0000-0000-000000000001', '71520000-0000-0000-0000-000000000001', 'Ficha',
	 '71500000-0000-0000-0000-000000000002', '71500000-0000-0000-0000-000000000002', 'dnd5e',
	 '{"health":20,"healthMax":20,"tempHealth":2}');
insert into public.vtt_tokens (id, scene_id, name, character_id, hp_current, hp_max, temp_hp, has_independent_sheet) values
	('71540000-0000-0000-0000-000000000001', '71530000-0000-0000-0000-000000000001', 'Batedora', '71560000-0000-0000-0000-000000000001', 20, 20, 2, false),
	('71540000-0000-0000-0000-000000000002', '71530000-0000-0000-0000-000000000001', 'Cópia vinculada', '71560000-0000-0000-0000-000000000001', 20, 20, 2, false),
	('71540000-0000-0000-0000-000000000003', '71530000-0000-0000-0000-000000000001', 'Clone independente', null, 20, 20, 1, true),
	('71540000-0000-0000-0000-000000000004', '71530000-0000-0000-0000-000000000001', 'Sentinela sem PV', null, null, null, null, false);
insert into public.vtt_token_sheets (token_id, scene_id, data) values
	('71540000-0000-0000-0000-000000000003', '71530000-0000-0000-0000-000000000001', '{"name":"Clone","level":3}');
insert into public.vtt_save_requests (batch_id, scene_id, token_id, ability, dc, label, total) values
	('71550000-0000-0000-0000-000000000001', '71530000-0000-0000-0000-000000000001', '71540000-0000-0000-0000-000000000001', 'dexterity', 15, 'Bola de fogo', 13),
	('71550000-0000-0000-0000-000000000001', '71530000-0000-0000-0000-000000000001', '71540000-0000-0000-0000-000000000002', 'dexterity', 15, 'Bola de fogo', 15),
	('71550000-0000-0000-0000-000000000001', '71530000-0000-0000-0000-000000000001', '71540000-0000-0000-0000-000000000003', 'dexterity', 15, 'Bola de fogo', 20),
	('71550000-0000-0000-0000-000000000001', '71530000-0000-0000-0000-000000000001', '71540000-0000-0000-0000-000000000004', 'dexterity', 15, 'Bola de fogo', 7),
	('71550000-0000-0000-0000-000000000002', '71530000-0000-0000-0000-000000000001', '71540000-0000-0000-0000-000000000003', 'dexterity', 15, 'Teste sem dano', 16);

set local role authenticated;

do $$
declare
	scene constant uuid := '71530000-0000-0000-0000-000000000001';
	batch constant uuid := '71550000-0000-0000-0000-000000000001';
	clone constant uuid := '71540000-0000-0000-0000-000000000003';
	sheet constant uuid := '71560000-0000-0000-0000-000000000001';
	sentinel constant uuid := '71540000-0000-0000-0000-000000000004';
	zero_batch constant uuid := '71550000-0000-0000-0000-000000000002';
	attack jsonb;
begin
	perform set_config('request.jwt.claim.sub', '71500000-0000-0000-0000-000000000002', true);
	begin
		perform public.apply_vtt_save_area_damage(scene, batch, 13, 'half');
		raise exception 'Viewer applied area damage';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', '71500000-0000-0000-0000-000000000001', true);
	begin
		perform public.apply_vtt_save_area_damage(scene, batch, 13, 'half');
		raise exception 'Missing hit points did not stop the batch';
	exception when invalid_parameter_value then null;
	end;
	if (select hp_current from public.vtt_tokens where id = clone) is distinct from 20
		or exists (select 1 from public.vtt_save_requests where damage_applied is not null)
	then
		raise exception 'The failed batch partially changed other characters';
	end if;

	update public.vtt_tokens set hp_current = 20, hp_max = 20 where id = sentinel;
	if public.apply_vtt_save_area_damage(scene, batch, 13, 'half') is distinct from 4
		or public.apply_vtt_save_area_damage(scene, batch, 300, 'none') is distinct from 4 then
		raise exception 'Apply or retry returned an unexpected count';
	end if;

	if (select data->>'health' from public.characters where id = sheet) is distinct from '9'
		or (select data->>'tempHealth' from public.characters where id = sheet) is distinct from '0'
		or (select hp_current from public.vtt_tokens where id = clone) is distinct from 15
		or (select temp_hp from public.vtt_tokens where id = clone) is distinct from 0
		or (select hp_current from public.vtt_tokens where id = sentinel) is distinct from 7
		or (select damage_applied from public.vtt_save_requests where token_id = clone and batch_id = batch) is distinct from 6
	then
		raise exception 'Damage, temporary HP, mirrored tokens or rounding differed from the review';
	end if;

	perform public.apply_vtt_save_area_damage(scene, zero_batch, 4, 'none');
	if (select hp_current from public.vtt_tokens where id = clone) is distinct from 15
		or (select damage_applied from public.vtt_save_requests where batch_id = zero_batch) is distinct from 0
	then
		raise exception 'A successful save did not prevent the damage';
	end if;

	attack := public.roll_vtt_targeted_damage(
		'71520000-0000-0000-0000-000000000001', scene, sentinel, clone, '1d2+1', 'Ataque', false
	);
	perform public.apply_vtt_targeted_damage((attack->>'id')::uuid);
	perform public.apply_vtt_targeted_damage((attack->>'id')::uuid);
	if (select hp_current from public.vtt_tokens where id = clone)
		is distinct from 15 - (attack->>'total')::integer
	then
		raise exception 'The original single-target damage path regressed';
	end if;

end;
$$;

rollback;
