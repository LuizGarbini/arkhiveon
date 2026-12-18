-- Executar em Postgres local descartável após aplicar as migrações de descobertas.
begin;

do $$
begin
	if exists (select 1 from public.campaigns) then
		raise exception 'Rode apenas num banco descartável sem campanhas.';
	end if;
end $$;

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-000000000201', 'gm-discovery@example.invalid'),
	('00000000-0000-0000-0000-000000000202', 'a-discovery@example.invalid'),
	('00000000-0000-0000-0000-000000000203', 'b-discovery@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('00000000-0000-0000-0000-000000000210', '00000000-0000-0000-0000-000000000201', 'Arquipélago');
insert into public.campaigns (id, owner_id, name, world_id, member_limit) values
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000201', 'Maré', '00000000-0000-0000-0000-000000000210', 20);
insert into public.memberships (campaign_id, user_id, role) values
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000201', 'owner'),
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000202', 'viewer'),
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000203', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, name, width, height, grid_size, is_active, fog_enabled) values
	('00000000-0000-0000-0000-000000000212', '00000000-0000-0000-0000-000000000211', 'Cripta', 1000, 1000, 70, true, false);
insert into public.vtt_tokens (id, scene_id, x, y, controlled_by) values
	('00000000-0000-0000-0000-000000000221', '00000000-0000-0000-0000-000000000212', 210, 200, '["00000000-0000-0000-0000-000000000202"]'),
	('00000000-0000-0000-0000-000000000222', '00000000-0000-0000-0000-000000000212', 210, 200, '["00000000-0000-0000-0000-000000000203"]');
insert into public.vtt_walls (scene_id, x1, y1, x2, y2, kind, is_open) values
	('00000000-0000-0000-0000-000000000212', 230, 100, 230, 300, 'door', false);

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000201';
set local role authenticated;
insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body, entity_links) values
	('00000000-0000-0000-0000-000000000230', '00000000-0000-0000-0000-000000000212', .25, .20, 'Baú', 'Investigação', 13, 'Bilhete', 'Segredo',
	 '[{"id":"clue-link","entityKind":"character","entityId":"00000000-0000-0000-0000-000000000241"}]');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000202';
do $$
begin
	if exists (select 1 from public.vtt_scene_discoveries) then
		raise exception 'Ler a tabela das pistas expôs a carta.';
	end if;
	if public.vtt_discoveries_for_player('00000000-0000-0000-0000-000000000212', '00000000-0000-0000-0000-000000000221') <> '[]'::jsonb then
		raise exception 'A porta fechada não ocultou a pista.';
	end if;
	begin
		perform public.vtt_attempt_discovery('00000000-0000-0000-0000-000000000212', '00000000-0000-0000-0000-000000000230', '00000000-0000-0000-0000-000000000221', 20);
		raise exception 'O teste através da porta foi aceito.';
	exception when insufficient_privilege then null;
	end;
end $$;

reset role;
update public.vtt_walls set is_open = true where scene_id = '00000000-0000-0000-0000-000000000212';
set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	d constant uuid := '00000000-0000-0000-0000-000000000230';
	a constant uuid := '00000000-0000-0000-0000-000000000221';
	b constant uuid := '00000000-0000-0000-0000-000000000222';
	nearby jsonb;
	failed jsonb;
	again jsonb;
	success jsonb;
begin
	nearby := public.vtt_discoveries_for_player(s, a);
	if jsonb_array_length(nearby) <> 1 or nearby->0->>'body' is not null
		or nearby->0->>'entity_links' is not null or nearby->0 ? 'difficulty' then
		raise exception 'A pista próxima precisa ocultar o texto e a CD.';
	end if;
	if public.vtt_discoveries_for_player(s, b) <> '[]'::jsonb then
		raise exception 'O personagem de outro jogador revelou a pista.';
	end if;
	failed := public.vtt_attempt_discovery(s, d, a, 10);
	again := public.vtt_attempt_discovery(s, d, a, 25);
	if (failed->>'found') is distinct from 'false' or failed->>'entity_links' is not null
		or (again->>'total') is distinct from '10'
		or public.vtt_discoveries_for_player(s, a) <> '[]'::jsonb then
		raise exception 'A tentativa falha pôde ser alterada ou continuou visível.';
	end if;
	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000203', true);
	success := public.vtt_attempt_discovery(s, d, b, 14);
	if success->>'body' is distinct from 'Segredo'
		or success->'entity_links'->0->>'id' is distinct from 'clue-link' then
		raise exception 'A tentativa de outro jogador não revelou a carta.';
	end if;
	if (public.vtt_discoveries_for_player(s, null)->0->>'body') is distinct from 'Segredo'
		or public.vtt_discoveries_for_player(s, null)->0->'entity_links'
			is distinct from success->'entity_links' then
		raise exception 'A carta encontrada precisa permanecer disponível longe do baú.';
	end if;
end $$;
reset role;
update public.vtt_scenes
set fog_enabled = true, fog_exploration = false
where id = '00000000-0000-0000-0000-000000000212';

insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body) values
	('00000000-0000-0000-0000-000000000231', '00000000-0000-0000-0000-000000000212', .25, .20, 'Caixa', 'Percepção', 13, 'Mapa', 'Segredo da caixa');

insert into public.vtt_fog_states (scene_id, revealed_paths) values (
	'00000000-0000-0000-0000-000000000212',
	'[
		{"type":"rect","mode":"reveal","x":180,"y":160,"width":125,"height":90},
		{"type":"brush","mode":"hide","brushRadius":15,"points":[{"x":240,"y":180},{"x":260,"y":220}]}
	]'::jsonb
);

set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	d constant uuid := '00000000-0000-0000-0000-000000000231';
	t constant uuid := '00000000-0000-0000-0000-000000000222';
	cards jsonb;
begin
	cards := public.vtt_discoveries_for_player(s, t);
	if jsonb_array_length(cards) <> 1 or cards->0->>'body' is distinct from 'Segredo'
		or cards->0->>'x_ratio' is not null then
		raise exception 'A névoa precisa ocultar pistas novas e posições, sem apagar a carta encontrada.';
	end if;
	begin
		perform public.vtt_attempt_discovery(s, d, t, 20);
		raise exception 'O teste através da névoa foi aceito.';
	exception when insufficient_privilege then null;
	end;
end $$;

reset role;
update public.vtt_fog_states
set revealed_paths = revealed_paths || '[{"type":"circle","mode":"reveal","x":250,"y":200,"radius":15}]'::jsonb
where scene_id = '00000000-0000-0000-0000-000000000212';

set local role authenticated;
do $$
begin
	if public.vtt_attempt_discovery(
		'00000000-0000-0000-0000-000000000212',
		'00000000-0000-0000-0000-000000000231',
		'00000000-0000-0000-0000-000000000222',
		20
	)->>'body' is distinct from 'Segredo da caixa' then
		raise exception 'A área reaberta pelo mestre não liberou a descoberta.';
	end if;
end $$;

reset role;
delete from public.vtt_fog_states where scene_id = '00000000-0000-0000-0000-000000000212';
update public.vtt_scenes set fog_exploration = true, light_level = 'dark'
where id = '00000000-0000-0000-0000-000000000212';
update public.vtt_tokens set x = 125, rotation = 90
where id = '00000000-0000-0000-0000-000000000222';
insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, radius_cells, difficulty, title, body) values
	('00000000-0000-0000-0000-000000000232', '00000000-0000-0000-0000-000000000212', .25, .20, 'Altar', 'Percepção', 3, 13, 'Inscrição', 'Segredo do altar');

set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	t constant uuid := '00000000-0000-0000-0000-000000000222';
	d constant uuid := '00000000-0000-0000-0000-000000000232';
begin
	if public.vtt_discoveries_for_player(s, t) @> jsonb_build_array(jsonb_build_object('id', d)) then
		raise exception 'Um token sem visão no escuro revelou uma pista distante.';
	end if;
end $$;

reset role;
insert into public.vtt_light_zones (scene_id, shape, level, geometry) values
	('00000000-0000-0000-0000-000000000212', 'circle', 'bright', '{"source":"torch","x":170,"y":200,"radius":100}');
set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	t constant uuid := '00000000-0000-0000-0000-000000000222';
	d constant uuid := '00000000-0000-0000-0000-000000000232';
begin
	if not public.vtt_discoveries_for_player(s, t) @> jsonb_build_array(jsonb_build_object('id', d, 'nearby', true)) then
		raise exception 'A luz disponível ao token não liberou a pista no cone de visão.';
	end if;
end $$;

reset role;
update public.vtt_tokens set rotation = 270 where id = '00000000-0000-0000-0000-000000000222';
set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	t constant uuid := '00000000-0000-0000-0000-000000000222';
	d constant uuid := '00000000-0000-0000-0000-000000000232';
begin
	begin
		perform public.vtt_attempt_discovery(s,d,t,20);
		raise exception 'Uma pista atrás do token virou interativa sem revelação manual.';
	exception when insufficient_privilege then null;
	end;
end $$;

reset role;
delete from public.vtt_light_zones where scene_id = '00000000-0000-0000-0000-000000000212';
insert into public.characters (id, user_id, created_by, campaign_id, name, system, data) values
	('00000000-0000-0000-0000-000000000241', '00000000-0000-0000-0000-000000000203',
	 '00000000-0000-0000-0000-000000000203', '00000000-0000-0000-0000-000000000211',
	 'Batedora', 'dnd5e', '{"darkvisionDistance":60}');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000201';
update public.vtt_tokens set character_id='00000000-0000-0000-0000-000000000241', rotation=90
where id = '00000000-0000-0000-0000-000000000222';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000203';
set local role authenticated;
do $$
begin
	if public.vtt_attempt_discovery(
		'00000000-0000-0000-0000-000000000212',
		'00000000-0000-0000-0000-000000000232',
		'00000000-0000-0000-0000-000000000222', 15
	)->>'body' is distinct from 'Segredo do altar' then
		raise exception 'A visão no escuro da ficha não permitiu inspecionar a pista.';
	end if;
end $$;

reset role;
update public.vtt_scenes set fog_enabled = false where id = '00000000-0000-0000-0000-000000000212';
update public.vtt_tokens set x = 210 where id = '00000000-0000-0000-0000-000000000222';
insert into public.characters (id, user_id, created_by, campaign_id, name, system, data) values
	('00000000-0000-0000-0000-000000000242', '00000000-0000-0000-0000-000000000202',
	 '00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-000000000211',
	 'Guarda', 'dnd5e', '{"health":13,"inventoryList":[{"id":"old","name":"Corda","quantity":1}]}');
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000201';
update public.vtt_tokens set character_id='00000000-0000-0000-0000-000000000242'
where id = '00000000-0000-0000-0000-000000000221';

insert into public.vtt_scene_discoveries (
	id, scene_id, x_ratio, y_ratio, kind, label, skill, difficulty, title, body, reward_name, reward_quantity, trap_consequence, entity_links
) values
	('00000000-0000-0000-0000-000000000233', '00000000-0000-0000-0000-000000000212', .25, .20,
	 'treasure', 'Baú antigo', 'Investigação', 13, 'Tesouro', 'Gemas lapidadas.', 'Rubi', 2, null, '[]'),
	('00000000-0000-0000-0000-000000000234', '00000000-0000-0000-0000-000000000212', .25, .20,
	 'trap', 'Placa solta', 'Percepção', 13, 'Mecanismo identificado', 'Fio sob a placa.', null, 1, 'O alarme toca.',
	 '[{"id":"trap-link","entityKind":"npc","entityId":"secret"}]');

set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	a constant uuid := '00000000-0000-0000-0000-000000000221';
	b constant uuid := '00000000-0000-0000-0000-000000000222';
	t constant uuid := '00000000-0000-0000-0000-000000000233';
	d constant uuid := '00000000-0000-0000-0000-000000000234';
	entry jsonb;
	triggered jsonb;
begin
	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000202', true);
	select value into entry from jsonb_array_elements(public.vtt_discoveries_for_player(s,a)) where value->>'id' = d::text;
	if entry is null or entry->>'kind' is not null or entry->>'body' is not null then
		raise exception 'A placa denunciou que era uma armadilha antes do teste.';
	end if;
	triggered := public.vtt_attempt_discovery(s,d,a,8);
	if triggered->>'body' is distinct from 'O alarme toca.' or triggered->>'entity_links' is not null then
		raise exception 'A falha não acionou a consequência configurada.';
	end if;
	select value into entry from jsonb_array_elements(public.vtt_discoveries_for_player(s,null)) where value->>'id' = d::text;
	if entry->>'triggered' is distinct from 'true'
		or entry->>'x_ratio' is not null or entry->>'entity_links' is not null then
		raise exception 'A consequência acionada não ficou disponível no diário.';
	end if;
	begin
		perform public.vtt_claim_discovery_reward(s,t,a);
		raise exception 'A recompensa foi entregue antes de passar no teste.';
	exception when insufficient_privilege then null;
	end;
	if public.vtt_attempt_discovery(s,t,a,18)->'reward'->>'name' is distinct from 'Rubi' then
		raise exception 'A busca bem-sucedida não revelou a recompensa.';
	end if;
	if public.vtt_claim_discovery_reward(s,t,a)->>'status' is distinct from 'claimed'
		or public.vtt_claim_discovery_reward(s,t,a)->>'status' is distinct from 'claimed' then
		raise exception 'Recolher duas vezes não retornou o mesmo resultado.';
	end if;

	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000203', true);
	if public.vtt_attempt_discovery(s,t,b,18)->'reward'->>'status' is distinct from 'taken'
		or public.vtt_claim_discovery_reward(s,t,b)->>'status' is distinct from 'taken' then
		raise exception 'Uma segunda ficha conseguiu pegar o mesmo tesouro.';
	end if;
end $$;

reset role;
do $$
declare
	v_data jsonb;
begin
	select data into v_data from public.characters where id = '00000000-0000-0000-0000-000000000242';
	if jsonb_array_length(v_data->'inventoryList') is distinct from 2
		or v_data->'inventoryList'->0->>'id' is distinct from 'old'
		or v_data->'inventoryList'->1->>'name' is distinct from 'Rubi'
		or v_data->'inventoryList'->1->>'quantity' is distinct from '2'
		or v_data->>'health' is distinct from '13' then
		raise exception 'O tesouro duplicou ou alterou os outros campos da ficha.';
	end if;
end $$;

reset role;
update public.vtt_scenes
set studio_furniture = '[
	{"kind":"altar","point":{"x":0.25,"y":0.20},"size":0.08,"angle":0},
	{"kind":"chest","point":{"x":0.28,"y":0.20},"size":0.08,"angle":0}
]'::jsonb
where id = '00000000-0000-0000-0000-000000000212';
insert into public.vtt_scene_discoveries (
	id, scene_id, x_ratio, y_ratio, kind, label, skill, difficulty, title, body, reward_name
) values (
	'00000000-0000-0000-0000-000000000235', '00000000-0000-0000-0000-000000000212',
	.28, .20, 'treasure', 'Baú do corredor', 'Investigação', 13, 'Tesouro privado', 'Conteúdo privado.', 'Pérola'
);

set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	t constant uuid := '00000000-0000-0000-0000-000000000222';
	d constant uuid := '00000000-0000-0000-0000-000000000235';
	before_open bigint;
begin
	if public.vtt_scene_open_chests(s) is distinct from '[]'::jsonb then
		raise exception 'Um baú foi aberto antes do sucesso ou um tesouro sem baú vazou.';
	end if;
	select revision into before_open from public.vtt_scene_discovery_revisions where scene_id = s;
	perform public.vtt_attempt_discovery(s, d, t, 18);
	if (select revision from public.vtt_scene_discovery_revisions where scene_id = s) <= before_open then
		raise exception 'A abertura não notificou os demais participantes.';
	end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000202';
do $$
begin
	if public.vtt_scene_open_chests('00000000-0000-0000-0000-000000000212')
		is distinct from '[{"x":0.28,"y":0.2}]'::jsonb then
		raise exception 'Outro jogador deveria receber só a posição pública do baú aberto.';
	end if;
end $$;

reset role;
update public.vtt_scenes set is_active = false where id = '00000000-0000-0000-0000-000000000212';
set local role authenticated;
do $$
declare s constant uuid := '00000000-0000-0000-0000-000000000212';
begin
	if public.vtt_scene_open_chests(s) is distinct from '[]'::jsonb then
		raise exception 'O jogador recebeu o estado do baú de uma cena inativa.';
	end if;
	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000201', true);
	if public.vtt_scene_open_chests(s) is distinct from '[{"x":0.28,"y":0.2}]'::jsonb then
		raise exception 'O mestre perdeu o estado do baú ao preparar uma cena inativa.';
	end if;
end $$;

rollback;
