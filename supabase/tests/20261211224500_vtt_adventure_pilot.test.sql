-- Run on disposable Postgres with the VTT migrations for scene ambience and shared letters applied.
begin;

insert into auth.users (id, email) values
	('71300000-0000-0000-0000-000000000001', 'adventure-owner@example.invalid'),
	('71300000-0000-0000-0000-000000000002', 'adventure-player@example.invalid'),
	('71300000-0000-0000-0000-000000000003', 'adventure-companion@example.invalid');

insert into public.worlds (id, owner_user_id, name) values
	('71310000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001', 'Costa de Salmoura');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001',
	 '71310000-0000-0000-0000-000000000001', 'Mesa piloto', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000001', 'owner'),
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000002', 'viewer'),
	('71320000-0000-0000-0000-000000000001', '71300000-0000-0000-0000-000000000003', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;

set local role authenticated;

do $$
declare
	master constant uuid := '71300000-0000-0000-0000-000000000001';
	player constant uuid := '71300000-0000-0000-0000-000000000002';
	second_player constant uuid := '71300000-0000-0000-0000-000000000003';
	campaign constant uuid := '71320000-0000-0000-0000-000000000001';
	tavern constant uuid := '71330000-0000-0000-0000-000000000001';
	crypt constant uuid := '71330000-0000-0000-0000-000000000002';
	hero constant uuid := '71340000-0000-0000-0000-000000000001';
	guard constant uuid := '71340000-0000-0000-0000-000000000002';
	note constant uuid := '71350000-0000-0000-0000-000000000001';
	companion constant uuid := '71340000-0000-0000-0000-000000000003';
	clue constant uuid := '71350000-0000-0000-0000-000000000002';
	guard_token constant jsonb := jsonb_build_object(
		'scene_id', crypt, 'name', 'Guardião', 'layer', 'token', 'miniature_style', 'guard',
		'x', 550, 'y', 650, 'size_cells', 1, 'rotation', 0, 'hp_current', 14,
		'hp_max', 14, 'temp_hp', 0, 'elevation', 0, 'conditions', '[]'::jsonb,
		'auras', '[]'::jsonb, 'vision_range', 6, 'is_hidden', true
	);
	party constant jsonb := jsonb_build_array(
		jsonb_build_object('id', hero, 'x', 200, 'y', 300),
		jsonb_build_object('id', companion, 'x', 270, 'y', 300)
	);
	viewer uuid;
	first_turn uuid;
	encounter_id uuid;
	damage_roll jsonb;
	shared_card jsonb;
	revision_before_share bigint;
	revision_after_share bigint;
begin
	perform set_config('request.jwt.claim.sub', master::text, true);
	insert into public.vtt_scene_folders (id, campaign_id, name) values (tavern, campaign, 'O Sino sob a Água');
	insert into public.vtt_scenes (id, campaign_id, folder_id, name, studio_environment, ambience_preset, is_active, width, height)
	values
		(tavern, campaign, tavern, 'Estalagem da Lanterna Baixa', 'tavern', 'hearth', false, 1000, 800),
		(crypt, campaign, tavern, 'Cripta de Salmoura', 'crypt', 'crypt', false, 1000, 800);
	insert into public.vtt_scene_passages (scene_id, destination_scene_id, label, x_ratio, y_ratio)
	values (tavern, crypt, 'Descer pelo alçapão', 0.8, 0.4), (crypt, tavern, 'Subir para a despensa', 0.2, 0.6);
	insert into public.vtt_notes (id, campaign_id, title, body) values (note, campaign, 'O Sino sob a Água', 'Aurel');
	insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body)
	values (clue, tavern, 0.75, 0.5, 'Baú', 'Percepção', 11, 'A última entrega', 'O sino está sob a água.');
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
	if not exists (select 1 from public.vtt_scenes where id = tavern and is_active and ambience_preset = 'hearth'
		and arrival_x_ratio = 0.75 and arrival_y_ratio = 0.45) then
		raise exception 'A chegada do Studio não apareceu na cena publicada ao jogador.';
	end if;
	perform set_config('request.jwt.claim.sub', master::text, true);
	insert into public.vtt_tokens (id, scene_id, name, x, y, hp_current, controlled_by)
	values
		(hero, tavern, 'Batedora', 700, 400, 7, jsonb_build_array(player)),
		(companion, tavern, 'Vigia', 770, 400, 9, jsonb_build_array(second_player));

	perform set_config('request.jwt.claim.sub', player::text, true);
	if public.vtt_attempt_discovery(tavern, clue, hero, 10)->>'found' is distinct from 'false'
		or public.vtt_discoveries_for_player(tavern, null) <> '[]'::jsonb then
		raise exception 'A primeira tentativa revelou a carta apesar da falha.';
	end if;
	perform set_config('request.jwt.claim.sub', second_player::text, true);
	if public.vtt_attempt_discovery(tavern, clue, companion, 13)->>'body' is distinct from 'O sino está sob a água.' then
		raise exception 'O segundo jogador não conseguiu abrir a carta na própria tentativa.';
	end if;

	perform set_config('request.jwt.claim.sub', master::text, true);
	perform public.vtt_publish_passage_party(tavern, crypt, 0.2, 0.6, party);

	perform set_config('request.jwt.claim.sub', player::text, true);
	if (select array_agg(id) from public.vtt_scenes where campaign_id = campaign) is distinct from array[crypt]
		or not exists (select 1 from public.vtt_scenes where id = crypt and studio_environment = 'crypt'
			and ambience_preset = 'crypt' and arrival_x_ratio = 0.2 and arrival_y_ratio = 0.6 and folder_id = tavern)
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
	perform public.vtt_roll_initiative(crypt, jsonb_build_array(
		jsonb_build_object('token_id', hero, 'modifier', 3),
		jsonb_build_object('token_id', companion, 'modifier', 2),
		jsonb_build_object('token_id', guard, 'modifier', 0)
	));
	select id into strict first_turn from public.vtt_combatants where scene_id = crypt and token_id = hero;
	update public.vtt_scenes set combat_round = 1, combat_turn_id = first_turn
	where id = crypt returning combat_id into encounter_id;

	begin
		perform public.vtt_publish_passage_party(crypt, tavern, 0.8, 0.4, party);
		raise exception 'A passagem aceitou retirar o grupo de uma iniciativa em andamento.';
	exception when check_violation then null;
	end;

	perform set_config('request.jwt.claim.sub', second_player::text, true);
	begin
		perform public.vtt_player_end_turn(crypt, encounter_id, 1, first_turn);
		raise exception 'O segundo jogador avançou o turno da Batedora.';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', player::text, true);
	damage_roll := public.roll_vtt_targeted_damage(campaign, crypt, hero, guard, '1d4', 'Dano', false);
	if not public.vtt_player_end_turn(crypt, encounter_id, 1, first_turn) then
		raise exception 'A Batedora não conseguiu encerrar o próprio turno.';
	end if;

	perform set_config('request.jwt.claim.sub', master::text, true);
	perform public.apply_vtt_targeted_damage((damage_roll->>'id')::uuid);
	perform public.apply_vtt_targeted_damage((damage_roll->>'id')::uuid);
	if not exists (select 1 from public.vtt_tokens where id = guard and hp_current = 14 - (damage_roll->>'total')::int) then
		raise exception 'O dano confirmado alterou os PV do inimigo incorretamente.';
	end if;

	update public.vtt_scenes set combat_round = null, combat_turn_id = null where id = crypt;
	perform public.vtt_publish_passage_party(crypt, tavern, 0.8, 0.4, party);

	foreach viewer in array array[player, second_player]
	loop
		perform set_config('request.jwt.claim.sub', viewer::text, true);
		if (select array_agg(id) from public.vtt_scenes where campaign_id = campaign) is distinct from array[tavern]
			or not exists (select 1 from public.vtt_scenes where id = tavern
				and arrival_x_ratio = 0.8 and arrival_y_ratio = 0.4
				and studio_entry_x_ratio = 0.75 and studio_entry_y_ratio = 0.45)
			or not exists (select 1 from public.vtt_tokens where id = hero and scene_id = tavern and hp_current = 7)
			or not exists (select 1 from public.vtt_tokens where id = companion and scene_id = tavern and hp_current = 9)
			or exists (select 1 from public.vtt_notes where id = note) then
			raise exception 'O retorno à estalagem perdeu o grupo ou expôs o roteiro.';
		end if;
		if public.vtt_discoveries_for_player(tavern, null)->0->>'body' is distinct from
			(case when viewer = second_player then 'O sino está sob a água.' end)
		then
			raise exception 'O retorno perdeu ou compartilhou indevidamente a carta descoberta.';
		end if;
	end loop;
	-- Sharing is explicit. It never grants another attempt or exposes the source coordinates.
	perform set_config('request.jwt.claim.sub', player::text, true);
	begin
		perform public.vtt_share_discovery_letter(tavern, clue, 'A última entrega', 'O sino está sob a água.');
		raise exception 'Uma tentativa fracassada pôde compartilhar a carta.';
	exception when insufficient_privilege then null;
	end;

	perform set_config('request.jwt.claim.sub', second_player::text, true);
	begin
		perform public.vtt_share_discovery_letter(tavern, clue, 'A última entrega', 'Versão desatualizada.');
		raise exception 'Foi possível compartilhar um texto que o jogador não conferiu.';
	exception when serialization_failure then null;
	end;
	select revision into strict revision_before_share from public.vtt_scene_discovery_revisions where scene_id = tavern;
	if public.vtt_share_discovery_letter(tavern, clue, 'A última entrega', 'O sino está sob a água.') is distinct from true then
		raise exception 'Quem descobriu a carta não conseguiu compartilhá-la.';
	end if;
	select revision into strict revision_after_share from public.vtt_scene_discovery_revisions where scene_id = tavern;
	if revision_after_share is distinct from revision_before_share + 1 then
		raise exception 'A primeira publicação não sinalizou uma revisão da cena.';
	end if;
	perform public.vtt_share_discovery_letter(tavern, clue, 'A última entrega', 'O sino está sob a água.');
	if (select revision from public.vtt_scene_discovery_revisions where scene_id = tavern)
		is distinct from revision_after_share then
		raise exception 'Reenviar a mesma carta gerou outra atualização.';
	end if;

	perform set_config('request.jwt.claim.sub', master::text, true);
	update public.vtt_scene_discoveries set body = 'Anotação nova e privada.' where id = clue;
	perform set_config('request.jwt.claim.sub', player::text, true);
	shared_card := public.vtt_discoveries_for_player(tavern, hero)->0;
	if shared_card->>'body' is distinct from 'O sino está sob a água.'
		or shared_card->>'share_status' is distinct from 'shared'
		or shared_card ?| array['total', 'x_ratio', 'y_ratio', 'reward']
		or exists (select 1 from public.vtt_scene_discoveries where id = clue) then
		raise exception 'A cópia da mesa revelou o conteúdo bruto da pista ou perdeu a carta compartilhada.';
	end if;

	perform set_config('request.jwt.claim.sub', master::text, true);
	perform public.publish_scene_at(crypt, 0.2, 0.6);
	perform set_config('request.jwt.claim.sub', second_player::text, true);
	if public.vtt_discoveries_for_player(tavern, null) <> '[]'::jsonb then
		raise exception 'Foi possível acessar uma carta fora da cena publicada.';
	end if;

	begin
		perform public.vtt_share_discovery_letter(tavern, clue, 'A última entrega', 'O sino está sob a água.');
		raise exception 'Foi possível compartilhar a carta de uma cena que saiu do ar.';
	exception when insufficient_privilege then null;
	end;

end;
$$;

rollback;
