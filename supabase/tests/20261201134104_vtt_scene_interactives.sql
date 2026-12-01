-- Teste em um Postgres local, com migrations aplicadas. Tudo termina em rollback.
begin;

insert into auth.users (id, email) values
	('00100000-0000-0000-0000-000000000001', 'interacoes-mestre@teste.local'),
	('00100000-0000-0000-0000-000000000002', 'interacoes-jogador@teste.local'),
	('00100000-0000-0000-0000-000000000003', 'interacoes-fora@teste.local');

insert into public.worlds (id, owner_user_id, name) values
	('00200000-0000-0000-0000-000000000001', '00100000-0000-0000-0000-000000000001', 'Mundo interativo');

insert into public.campaigns (id, owner_id, name, world_id) values
	('00300000-0000-0000-0000-000000000001', '00100000-0000-0000-0000-000000000001', 'Campanha interativa', '00200000-0000-0000-0000-000000000001'),
	('00300000-0000-0000-0000-000000000002', '00100000-0000-0000-0000-000000000003', 'Outra campanha', '00200000-0000-0000-0000-000000000001');

insert into public.memberships (campaign_id, user_id, role) values
	('00300000-0000-0000-0000-000000000001', '00100000-0000-0000-0000-000000000001', 'owner'),
	('00300000-0000-0000-0000-000000000001', '00100000-0000-0000-0000-000000000002', 'viewer'),
	('00300000-0000-0000-0000-000000000002', '00100000-0000-0000-0000-000000000003', 'owner')
on conflict (campaign_id, user_id) do nothing;

insert into public.vtt_scenes (id, campaign_id, name, is_active, grid_size) values
	('00400000-0000-0000-0000-000000000001', '00300000-0000-0000-0000-000000000001', 'Sala', true, 50),
	('00400000-0000-0000-0000-000000000002', '00300000-0000-0000-0000-000000000001', 'Rascunho', false, 50),
	('00400000-0000-0000-0000-000000000003', '00300000-0000-0000-0000-000000000002', 'Fora', true, 50);

insert into public.characters (id, campaign_id, name, user_id, created_by, system, data) values
	('00500000-0000-0000-0000-000000000001', '00300000-0000-0000-0000-000000000001', 'Anara', '00100000-0000-0000-0000-000000000002', '00100000-0000-0000-0000-000000000002', 'dnd5e', '{"health":20,"healthMax":20}'),
	('00500000-0000-0000-0000-000000000002', '00300000-0000-0000-0000-000000000001', 'Narin', '00100000-0000-0000-0000-000000000002', '00100000-0000-0000-0000-000000000002', 'dnd5e', '{"health":12,"intelligence":16,"level":5,"skillProficiencies":{"investigation":"expertise"}}'),
	('00500000-0000-0000-0000-000000000003', '00300000-0000-0000-0000-000000000001', 'Mestre', '00100000-0000-0000-0000-000000000001', '00100000-0000-0000-0000-000000000001', 'dnd5e', '{"health":16}');

insert into public.vtt_tokens (id, scene_id, character_id, name, x, y, hp_current, temp_hp, controlled_by, placed_by) values
	('00600000-0000-0000-0000-000000000001', '00400000-0000-0000-0000-000000000001', '00500000-0000-0000-0000-000000000001', 'Anara', 100, 100, null, 2, '[]', '00100000-0000-0000-0000-000000000001'),
	('00600000-0000-0000-0000-000000000002', '00400000-0000-0000-0000-000000000001', '00500000-0000-0000-0000-000000000002', 'Narin', 100, 100, null, 0, '[]', '00100000-0000-0000-0000-000000000001'),
	('00600000-0000-0000-0000-000000000003', '00400000-0000-0000-0000-000000000001', '00500000-0000-0000-0000-000000000001', 'Anara 2', 100, 100, null, 0, '[]', '00100000-0000-0000-0000-000000000002'),
	('00600000-0000-0000-0000-000000000004', '00400000-0000-0000-0000-000000000001', '00500000-0000-0000-0000-000000000003', 'Mestre 2', 100, 100, null, 0, '["00100000-0000-0000-0000-000000000002"]', '00100000-0000-0000-0000-000000000002'),
	('00600000-0000-0000-0000-000000000005', '00400000-0000-0000-0000-000000000003', null, 'Fora', 100, 100, 20, 0, '[]', '00100000-0000-0000-0000-000000000003');

create function pg_temp.assert_denied(p_query text)
returns void language plpgsql as $$
begin
	execute p_query;
	raise exception 'Permitido indevidamente: %', p_query;
exception when insufficient_privilege then
	return;
end;
$$;

do $$
declare
	v_owner uuid := '00100000-0000-0000-0000-000000000001';
	v_player uuid := '00100000-0000-0000-0000-000000000002';
	v_outsider uuid := '00100000-0000-0000-0000-000000000003';
	v_scene uuid := '00400000-0000-0000-0000-000000000001';
	v_first uuid := '00600000-0000-0000-0000-000000000001';
	v_second uuid := '00600000-0000-0000-0000-000000000002';
	v_duplicate uuid := '00600000-0000-0000-0000-000000000003';
	v_copy uuid := '00600000-0000-0000-0000-000000000004';
	v_clue uuid := '00700000-0000-0000-0000-000000000001';
	v_digital uuid := '00700000-0000-0000-0000-000000000002';
	v_chest uuid := '00700000-0000-0000-0000-000000000003';
	v_trap uuid := '00700000-0000-0000-0000-000000000004';
	v_drop uuid := '00700000-0000-0000-0000-000000000005';
	v_party uuid := '00700000-0000-0000-0000-000000000006';
	v_crossing uuid := '00700000-0000-0000-0000-000000000007';
	v_remote_clue uuid := '00700000-0000-0000-0000-000000000008';
	v_teleport uuid := '00700000-0000-0000-0000-000000000009';
	v_request uuid := '00800000-0000-0000-0000-000000000001';
	v_result jsonb;
	v_prompts jsonb;
	v_inventory jsonb;
begin
	if has_function_privilege('anon', 'public.discover_vtt_scene_interactives(uuid,uuid)', 'execute') then
		raise exception 'Anônimo tem acesso à descoberta.';
	end if;
	perform set_config('role', 'authenticated', true);
	perform set_config('request.jwt.claim.sub', v_owner::text, true);
	perform public.save_vtt_scene_interactives(v_scene, jsonb_build_array(
		jsonb_build_object('id',v_clue,'type','clue','x',100,'y',100,'skill','perception','dc',12,'reveal','Carta privada','revealUrl','https://example.com/carta.png'),
		jsonb_build_object('id',v_digital,'type','clue','x',100,'y',100,'skill','investigation','dc',1,'reveal','Outra carta'),
		jsonb_build_object('id',v_chest,'type','chest','x',100,'y',100,'loot','[{"name":"Mapa","quantity":1}]'::jsonb),
		jsonb_build_object('id',v_trap,'type','trap','x',100,'y',100,'damage',40),
		jsonb_build_object('id',v_drop,'type','drop','x',400,'y',400,'loot','[{"name":"Poção","quantity":2}]'::jsonb),
		jsonb_build_object('id',v_party,'type','clue','x',100,'y',100,'skill','perception','dc',20,'reveal','Carta da mesa','failureScope','party'),
		jsonb_build_object('id',v_crossing,'type','trap','x',250,'y',250),
		jsonb_build_object('id',v_remote_clue,'type','clue','x',250,'y',250,'skill','perception','dc',12),
		jsonb_build_object('id',v_teleport,'type','trap','x',600,'y',600)
	));
	if jsonb_array_length(public.get_vtt_scene_interactives(v_scene)) <> 9 then
		raise exception 'Lista de mestre incompleta.';
	end if;

	perform set_config('request.jwt.claim.sub', v_outsider::text, true);
	perform pg_temp.assert_denied(format('select public.discover_vtt_scene_interactives(%L,%L)', v_scene, v_first));
	perform set_config('request.jwt.claim.sub', v_player::text, true);
	perform pg_temp.assert_denied(format('select public.get_vtt_scene_interactives(%L)', v_scene));
	perform pg_temp.assert_denied(format('select public.save_vtt_scene_interactives(%L,%L)', v_scene, '[]'));
	perform pg_temp.assert_denied('select * from private.vtt_scene_interactives');
	perform pg_temp.assert_denied(format('select public.discover_vtt_scene_interactives(%L,%L)', '00400000-0000-0000-0000-000000000002', v_first));
	if public.discover_vtt_scene_interactives(v_scene, v_copy) <> '[]'::jsonb
		or public.discover_vtt_scene_interactives(v_scene, '00600000-0000-0000-0000-000000000005') <> '[]'::jsonb then
		raise exception 'Token copiado ou de outra cena pode descobrir interações.';
	end if;

	v_prompts := public.discover_vtt_scene_interactives(v_scene, v_first);
	if jsonb_array_length(v_prompts) <> 5 or exists (
		select 1 from jsonb_array_elements(v_prompts) prompt
		where prompt ?| array['dc', 'reveal', 'revealUrl', 'loot', 'damage'] or prompt->>'id' = v_drop::text
	) then
		raise exception 'Descoberta vaza segredos ou itens fora de alcance: %', v_prompts;
	end if;
	perform pg_temp.assert_denied(format('select public.resolve_vtt_scene_interactive(%L,%L,%L,%L)', v_scene, v_first, v_drop, 'claim'));
	perform pg_temp.assert_denied(format('select public.resolve_vtt_scene_interactive(%L,%L,%L,%L)', v_scene, v_first, v_chest, 'claim'));

	if public.resolve_vtt_scene_interactive(v_scene, v_first, v_clue, 'manual', 5) <> '{"status":"failure","total":5}'::jsonb then
		raise exception 'Falha revelou conteúdo.';
	end if;
	if public.discover_vtt_scene_interactives(v_scene, v_duplicate) @> jsonb_build_array(jsonb_build_object('id',v_clue)) then
		raise exception 'A cópia do token ignorou a falha da ficha.';
	end if;
	v_result := public.resolve_vtt_scene_interactive(v_scene, v_second, v_clue, 'manual', 12);
	if v_result->>'reveal' is distinct from 'Carta privada' or v_result->>'revealUrl' is distinct from 'https://example.com/carta.png'
		or public.resolve_vtt_scene_interactive(v_scene, v_second, v_clue, 'read') <> v_result then
		raise exception 'O segundo personagem não pôde revelar e reler a carta após o primeiro falhar.';
	end if;
	v_result := public.resolve_vtt_scene_interactive(v_scene, v_second, v_digital, 'digital');
	if (v_result->>'roll')::integer not between 1 and 20 or (v_result->>'total')::integer - (v_result->>'roll')::integer <> 9 then
		raise exception 'O total digital tem modificador inesperado: %', v_result;
	end if;
	perform public.resolve_vtt_scene_interactive(v_scene, v_first, v_party, 'manual', 5);
	if public.discover_vtt_scene_interactives(v_scene, v_second) @> jsonb_build_array(jsonb_build_object('id',v_party)) then
		raise exception 'Falha configurada para a mesa continua disponível.';
	end if;

	v_result := public.resolve_vtt_scene_interactive(v_scene, v_first, v_chest, 'open');
	if v_result->>'status' is distinct from 'opened' or v_result->'loot'->0->>'name' is distinct from 'Mapa' then
		raise exception 'Baú não abriu com seus itens: %', v_result;
	end if;
	v_result := public.resolve_vtt_scene_interactive(v_scene, v_first, v_chest, 'claim', null, v_request);
	if v_result->>'status' is distinct from 'claimed' or public.resolve_vtt_scene_interactive(v_scene, v_first, v_chest, 'claim', null, v_request) <> v_result then
		raise exception 'Recompensa ou idempotência do baú inválida.';
	end if;
	perform pg_temp.assert_denied(format('select public.resolve_vtt_scene_interactive(%L,%L,%L,%L)', v_scene, v_second, v_chest, 'claim'));

	perform set_config('role', 'postgres', true);
	select data->'inventoryList' into v_inventory from public.characters where id = '00500000-0000-0000-0000-000000000001';
	if jsonb_array_length(v_inventory) is distinct from 1 or v_inventory->0->>'name' is distinct from 'Mapa' then
		raise exception 'A ficha recebeu uma recompensa incorreta: %', v_inventory;
	end if;
	if (select data->>'health' from public.characters where id = '00500000-0000-0000-0000-000000000001') <> '20' then
		raise exception 'Descobrir a armadilha já alterou os PV.';
	end if;

	update public.vtt_tokens set x = 400, y = 400 where id = v_second;
	perform set_config('role', 'authenticated', true);
	if not public.discover_vtt_scene_interactives(v_scene, v_second) @> jsonb_build_array(jsonb_build_object('id',v_drop)) then
		raise exception 'Movimento persistido não liberou o saque.';
	end if;
	perform public.resolve_vtt_scene_interactive(v_scene, v_second, v_drop, 'claim');
	v_prompts := public.discover_vtt_scene_interactives(v_scene, v_second);
	if not (v_prompts @> jsonb_build_array(jsonb_build_object('id',v_crossing)))
		or v_prompts @> jsonb_build_array(jsonb_build_object('id',v_remote_clue)) then
		raise exception 'O trajeto persistido deve detectar só a armadilha atravessada.';
	end if;
	perform set_config('role', 'postgres', true);
	update private.vtt_scene_interactive_motion set moved_at = now() - interval '20 seconds' where token_id = v_second;
	perform set_config('role', 'authenticated', true);
	if public.discover_vtt_scene_interactives(v_scene, v_second) @> jsonb_build_array(jsonb_build_object('id',v_crossing)) then
		raise exception 'Travessia antiga ainda detecta a armadilha.';
	end if;
	perform pg_temp.assert_denied(format('select public.resolve_vtt_scene_interactive(%L,%L,%L,%L)', v_scene, v_second, v_crossing, 'trigger'));
	perform set_config('role', 'postgres', true);
	update public.vtt_tokens set x = 10000, y = 10000 where id = v_second;
	perform set_config('role', 'authenticated', true);
	if public.discover_vtt_scene_interactives(v_scene, v_second) @> jsonb_build_array(jsonb_build_object('id',v_teleport)) then
		raise exception 'Um salto longo foi interpretado como travessia.';
	end if;
	perform set_config('role', 'postgres', true);
	update public.vtt_tokens set x = 400, y = 400 where id = v_second;
	update public.vtt_tokens set x = 100, y = 100 where id = v_second;
	perform set_config('role', 'authenticated', true);
	if public.resolve_vtt_scene_interactive(v_scene, v_second, v_crossing, 'trigger') <> '{"status":"triggered","damage":0}'::jsonb then
		raise exception 'A travessia recente não disparou a armadilha fora do alcance direto.';
	end if;
	v_result := public.resolve_vtt_scene_interactive(v_scene, v_first, v_trap, 'trigger', null, v_request);
	if v_result <> '{"status":"triggered","damage":40}'::jsonb or public.resolve_vtt_scene_interactive(v_scene, v_first, v_trap, 'trigger', null, v_request) <> v_result
		or public.discover_vtt_scene_interactives(v_scene, v_first) <> '[]'::jsonb then
		raise exception 'Armadilha, idempotência ou derrota não foram registradas.';
	end if;
	perform set_config('role', 'postgres', true);
	if (select data->>'health' from public.characters where id = '00500000-0000-0000-0000-000000000001') <> '0'
		or (select temp_hp from public.vtt_tokens where id = v_first) <> 0
		or (select data->'inventoryList'->0->>'name' from public.characters where id = '00500000-0000-0000-0000-000000000002') <> 'Poção' then
		raise exception 'Dano, PV temporários ou saque persistido incorretamente.';
	end if;

	perform set_config('role', 'authenticated', true);
	perform set_config('request.jwt.claim.sub', v_owner::text, true);
	perform public.scale_scene_geometry(v_scene, 2::double precision);
	if not public.get_vtt_scene_interactives(v_scene) @> jsonb_build_array(jsonb_build_object('id',v_remote_clue,'x',500,'y',500)) then
		raise exception 'A escala da cena não reposicionou a carta.';
	end if;
	perform set_config('role', 'postgres', true);
	if exists (select 1 from private.vtt_scene_interactive_motion where scene_id = v_scene) then
		raise exception 'Redimensionar o mapa registrou uma travessia.';
	end if;
end;
$$;

rollback;
