-- Disposable PostgreSQL only. All fixture data is rolled back.
begin;

insert into auth.users (id, email) values
	('71400000-0000-0000-0000-000000000001', 'saves-owner@example.invalid'),
	('71400000-0000-0000-0000-000000000002', 'saves-player@example.invalid'),
	('71400000-0000-0000-0000-000000000003', 'saves-observer@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('71410000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71420000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000001',
	 '71410000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71420000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000001', 'owner'),
	('71420000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000002', 'viewer'),
	('71420000-0000-0000-0000-000000000001', '71400000-0000-0000-0000-000000000003', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('71430000-0000-0000-0000-000000000001', '71420000-0000-0000-0000-000000000001', 'Cripta', true);
insert into public.vtt_tokens (id, scene_id, name, controlled_by, is_hidden) values
	('71440000-0000-0000-0000-000000000001', '71430000-0000-0000-0000-000000000001', 'Batedora', '["71400000-0000-0000-0000-000000000002"]', false),
	('71440000-0000-0000-0000-000000000002', '71430000-0000-0000-0000-000000000001', 'Sentinela', '[]', true);

set local role authenticated;

do $$
declare
	scene constant uuid := '71430000-0000-0000-0000-000000000001';
	batch constant uuid := '71450000-0000-0000-0000-000000000001';
	player constant text := '71400000-0000-0000-0000-000000000002';
	gm constant text := '71400000-0000-0000-0000-000000000001';
	observer constant text := '71400000-0000-0000-0000-000000000003';
	targets constant uuid[] := array['71440000-0000-0000-0000-000000000001'::uuid, '71440000-0000-0000-0000-000000000002'::uuid];
	answer jsonb;
	request_id uuid;
	secret_id uuid;
begin
	perform set_config('request.jwt.claim.sub', player, true);
	begin
		perform public.request_vtt_saves(scene, batch, targets, 'dexterity', 15, 'Explosão');
		raise exception 'Viewer sent a request';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', gm, true);
	perform public.request_vtt_saves(scene, batch, targets, 'dexterity', 15, 'Explosão');
	perform public.request_vtt_saves(scene, batch, targets, 'dexterity', 15, 'Explosão');
	if (select count(*) from public.vtt_save_requests where batch_id = batch) <> 2 then
		raise exception 'Batch retry created duplicate rows';
	end if;
	select id into strict secret_id from public.vtt_save_requests where token_id = targets[2];
	select id into strict request_id from public.vtt_save_requests where token_id = targets[1];

	perform set_config('request.jwt.claim.sub', observer, true);
	if exists (select 1 from public.vtt_save_requests where batch_id = batch) then
		raise exception 'Observer can read another controller''s requests';
	end if;
	begin
		perform public.answer_vtt_save(request_id, 2, 'normal');
		raise exception 'Observer answered an assigned request';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', player, true);
	if (select count(*) from public.vtt_save_requests where batch_id = batch) <> 1 then
		raise exception 'Player does not see exactly the assigned request';
	end if;
	answer := public.answer_vtt_save(request_id, 2, 'kh1');
	if public.answer_vtt_save(request_id, 1, 'normal') is distinct from answer then
		raise exception 'Retry replaced the confirmed result';
	end if;
	if not exists (select 1 from public.vtt_rolls where id = (answer->>'roll_id')::uuid
		and formula = '2d20kh1+2')
	then
		raise exception 'The answer was not recorded in the shared roll history';
	end if;

	perform set_config('request.jwt.claim.sub', gm, true);
	perform public.cancel_vtt_saves(scene, batch);
	if not exists (select 1 from public.vtt_save_requests where id = secret_id and cancelled)
		or not exists (select 1 from public.vtt_save_requests where id = request_id and total is not null and not cancelled)
	then
		raise exception 'Cancellation changed an answered request or kept a pending one';
	end if;
	begin
		perform public.answer_vtt_save(secret_id, 0);
		raise exception 'A cancelled request was rolled';
	exception when invalid_parameter_value then null;
	end;
end;
$$;

rollback;
