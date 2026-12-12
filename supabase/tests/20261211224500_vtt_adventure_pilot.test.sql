-- Run on disposable Postgres with the VTT migrations through prepared enemy sheets applied.
begin;

insert into auth.users (id, email) values
	('71300000-0000-0000-0000-000000000001', 'adventure-owner@example.invalid'),
	('71300000-0000-0000-0000-000000000002', 'adventure-player@example.invalid');

insert into public.worlds (id, owner_user_id, name) values
	('71310000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001', 'Costa de Salmoura');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001',
	 '71310000-0000-0000-0000-000000000001', 'Mesa piloto', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001', 'owner'),
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;

set local role authenticated;

do $$
declare
	master constant uuid := '71300000-0000-0000-0000-000000000001';
	player constant uuid := '71300000-0000-0000-0000-000000000002';
	campaign constant uuid := '71320000-0000-0000-0000-000000000001';
	tavern constant uuid := '71330000-0000-0000-0000-000000000001';
	crypt constant uuid := '71330000-0000-0000-0000-000000000002';
	hero constant uuid := '71340000-0000-0000-0000-000000000001';
	guard constant uuid := '71340000-0000-0000-0000-000000000002';
	note constant uuid := '71350000-0000-0000-0000-000000000001';
	guard_token constant jsonb := jsonb_build_object(
		'scene_id', crypt, 'name', 'Guardião', 'layer', 'token', 'miniature_style', 'guard',
		'x', 550, 'y', 650, 'size_cells', 1, 'rotation', 0, 'hp_current', 14,
		'hp_max', 14, 'temp_hp', 0, 'elevation', 0, 'conditions', '[]'::jsonb,
		'auras', '[]'::jsonb, 'vision_range', 6, 'is_hidden', true
	);
	party constant jsonb := jsonb_build_array(jsonb_build_object('id', hero, 'x', 200, 'y', 300));
begin
	perform set_config('request.jwt.claim.sub', master::text, true);
	insert into public.vtt_scene_folders (id, campaign_id, name) values (tavern, campaign, 'O Sino sob a Água');
	insert into public.vtt_scenes (id, campaign_id, folder_id, name, studio_environment, is_active, width, height)
	values
		(tavern, campaign, tavern, 'Estalagem da Lanterna Baixa', 'tavern', false, 1000, 800),
		(crypt, campaign, tavern, 'Cripta de Salmoura', 'crypt', false, 1000, 800);
	insert into public.vtt_scene_passages (scene_id, destination_scene_id, label, x_ratio, y_ratio)
	values (tavern, crypt, 'Descer pelo alçapão', 0.8, 0.4), (crypt, tavern, 'Subir para a despensa', 0.2, 0.6);
	insert into public.vtt_notes (id, campaign_id, title, body) values (note, campaign, 'O Sino sob a Água', 'Aurel');
	perform public.create_vtt_token_clone(guard_token, '{"health":14,"armorClass":13}', guard);
	perform public.create_vtt_token_clone(guard_token, '{"health":1}', guard);

	if not exists (
		select 1 from public.vtt_token_sheets where token_id = guard and data = '{"health":14,"armorClass":13}'
	) or not exists (select 1 from public.vtt_notes where id = note and author_id = master) then
		raise exception 'A importação alterou a ficha ao repetir a chamada ou perdeu o roteiro do mestre.';
	end if;

	perform set_config('request.jwt.claim.sub', player::text, true);
	if exists (select 1 from public.vtt_scenes where campaign_id = campaign)
		or exists (select 1 from public.vtt_scene_passages where scene_id in (tavern, crypt))
		or exists (select 1 from public.vtt_notes where id = note)
		or exists (select 1 from public.vtt_tokens where id = guard)
		or exists (select 1 from public.vtt_token_sheets where token_id = guard) then
		raise exception 'O jogador recebeu conteúdo privado da aventura.';
	end if;
	begin
		perform public.create_vtt_token_clone(guard_token, '{}', guard);
		raise exception 'O jogador conseguiu criar uma ficha independente.';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', master::text, true);
	update public.vtt_scenes
	set studio_entry_x_ratio = 0.75, studio_entry_y_ratio = 0.45
	where id = tavern;
	perform public.publish_scene_at(tavern, 0.75, 0.45);
	perform set_config('request.jwt.claim.sub', player::text, true);
	if not exists (select 1 from public.vtt_scenes where id = tavern and is_active
		and arrival_x_ratio = 0.75 and arrival_y_ratio = 0.45) then
		raise exception 'A chegada do Studio não apareceu na cena publicada ao jogador.';
	end if;
	perform set_config('request.jwt.claim.sub', master::text, true);
	insert into public.vtt_tokens (id, scene_id, name, x, y, hp_current, controlled_by)
	values (hero, tavern, 'Batedora', 700, 400, 7, jsonb_build_array(player));
	perform public.vtt_publish_passage_party(tavern, crypt, 0.2, 0.6, party);

	perform set_config('request.jwt.claim.sub', player::text, true);
	if (select array_agg(id) from public.vtt_scenes where campaign_id = campaign) is distinct from array[crypt]
		or not exists (select 1 from public.vtt_scenes where id = crypt and studio_environment = 'crypt'
			and arrival_x_ratio = 0.2 and arrival_y_ratio = 0.6 and folder_id = tavern)
		or not exists (select 1 from public.vtt_tokens where id = hero and scene_id = crypt and hp_current = 7)
		or exists (select 1 from public.vtt_tokens where id = guard) then
		raise exception 'A travessia deixou o jogador na cena anterior, perdeu o herói ou revelou o inimigo.';
	end if;

	perform set_config('request.jwt.claim.sub', master::text, true);
	update public.vtt_tokens set is_hidden = false where id = guard;
	perform set_config('request.jwt.claim.sub', player::text, true);
	if not exists (select 1 from public.vtt_tokens where id = guard)
		or exists (select 1 from public.vtt_token_sheets where token_id = guard) then
		raise exception 'Revelar o inimigo precisa mostrar o token e preservar a privacidade da ficha.';
	end if;

	perform set_config('request.jwt.claim.sub', master::text, true);
	perform public.vtt_publish_passage_party(crypt, tavern, 0.8, 0.4, party);
	perform set_config('request.jwt.claim.sub', player::text, true);
	if (select array_agg(id) from public.vtt_scenes where campaign_id = campaign) is distinct from array[tavern]
		or not exists (select 1 from public.vtt_scenes where id = tavern
			and arrival_x_ratio = 0.8 and arrival_y_ratio = 0.4
			and studio_entry_x_ratio = 0.75 and studio_entry_y_ratio = 0.45)
		or not exists (select 1 from public.vtt_tokens where id = hero and scene_id = tavern and hp_current = 7)
		or exists (select 1 from public.vtt_notes where id = note) then
		raise exception 'O retorno à estalagem perdeu o herói ou expôs o roteiro.';
	end if;
end;
$$;

rollback;
