-- Local descartável. O teste roda como authenticated e desfaz até a instalação do pgTAP.
begin;
create extension if not exists pgtap with schema extensions;

insert into auth.users (id, email) values
	('72900000-0000-0000-0000-000000000001', 'second-gm-owner@example.invalid'),
	('72900000-0000-0000-0000-000000000002', 'second-gm-editor@example.invalid'),
	('72900000-0000-0000-0000-000000000003', 'second-gm-viewer@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('72910000-0000-0000-0000-000000000001', '72900000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('72920000-0000-0000-0000-000000000001', '72900000-0000-0000-0000-000000000001',
	 '72910000-0000-0000-0000-000000000001', 'Piloto', 10),
	('72920000-0000-0000-0000-000000000002', '72900000-0000-0000-0000-000000000001',
	 '72910000-0000-0000-0000-000000000001', 'Outra mesa', 10);
insert into public.memberships (campaign_id, user_id, role)
	select campaign.id, person.id, person.role
	from public.campaigns campaign cross join (values
		('72900000-0000-0000-0000-000000000001'::uuid, 'owner'),
		('72900000-0000-0000-0000-000000000002'::uuid, 'editor'),
		('72900000-0000-0000-0000-000000000003'::uuid, 'viewer')
	) person(id, role)
	where campaign.world_id = '72910000-0000-0000-0000-000000000001'
	on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_second_gms (campaign_id) values ('72920000-0000-0000-0000-000000000001');
insert into public.vtt_scenes (id, campaign_id, name, is_active, width, height) values
	('72930000-0000-0000-0000-000000000001', '72920000-0000-0000-0000-000000000001', 'Sala', true, 200, 200),
	('72930000-0000-0000-0000-000000000002', '72920000-0000-0000-0000-000000000001', 'Porão', false, 200, 200),
	('72930000-0000-0000-0000-000000000003', '72920000-0000-0000-0000-000000000002', 'Fora', true, 200, 200);
insert into public.vtt_scene_passages (id, scene_id, destination_scene_id, label, x_ratio, y_ratio) values
	('72960000-0000-0000-0000-000000000001', '72930000-0000-0000-0000-000000000001',
	 '72930000-0000-0000-0000-000000000002', 'Porta', 0.5, 0.5);
insert into public.vtt_passage_requests (scene_id, passage_id, requester_id) values
	('72930000-0000-0000-0000-000000000001', '72960000-0000-0000-0000-000000000001', '72900000-0000-0000-0000-000000000003');
insert into public.vtt_tokens (id, scene_id, name, layer, is_hidden, hp_current, hp_max, has_independent_sheet) values
	('72940000-0000-0000-0000-000000000001', '72930000-0000-0000-0000-000000000001', 'Vigia', 'gm', true, 20, 20, false),
	('72940000-0000-0000-0000-000000000002', '72930000-0000-0000-0000-000000000001', 'Cópia', 'token', false, 10, 10, true),
	('72940000-0000-0000-0000-000000000003', '72930000-0000-0000-0000-000000000003', 'Outro', 'gm', true, 20, 20, false);
insert into public.vtt_token_sheets (token_id, scene_id, data) values
	('72940000-0000-0000-0000-000000000002', '72930000-0000-0000-0000-000000000001', '{"name":"Cópia","level":3}');

insert into public.vtt_tokens (id, scene_id, name, layer, is_hidden, has_independent_sheet) values
	('72940000-0000-0000-0000-000000000004', '72930000-0000-0000-0000-000000000001', 'Eco', 'gm', true, true);
insert into public.vtt_token_sheets (token_id, scene_id, data) values
	('72940000-0000-0000-0000-000000000004', '72930000-0000-0000-0000-000000000001', '{"name":"Eco","level":3}');
insert into public.vtt_token_moves (scene_id, token_id, token_name, from_x, from_y, to_x, to_y, author_id) values
	('72930000-0000-0000-0000-000000000001', '72940000-0000-0000-0000-000000000004', 'Eco', 0, 0, 20, 20,
	 '72900000-0000-0000-0000-000000000001');

set local role authenticated;
select plan(44);
set local request.jwt.claim.sub = '72900000-0000-0000-0000-000000000002';
select is((select count(*) from public.vtt_scene_passages), 0::bigint, 'Co-mestre comum não vê passagens');
select throws_ok($$select public.request_vtt_saves('72930000-0000-0000-0000-000000000001',
	'72950000-0000-0000-0000-000000000001', array['72940000-0000-0000-0000-000000000001'::uuid],
	'dexterity', 30, 'Onda')$$, '42501', null, 'Co-mestre comum não cria salvaguardas');

set local request.jwt.claim.sub = '72900000-0000-0000-0000-000000000001';
select public.set_vtt_second_gm('72920000-0000-0000-0000-000000000001', '72900000-0000-0000-0000-000000000002');
set local request.jwt.claim.sub = '72900000-0000-0000-0000-000000000002';
select is((select count(*) from public.vtt_passage_requests), 1::bigint, 'Segundo mestre recebe a solicitação');
update public.vtt_scene_passages set label = 'Alçapão' where id = '72960000-0000-0000-0000-000000000001';
select is((select label from public.vtt_scene_passages), 'Alçapão', 'Segundo mestre edita a passagem');
select throws_ok($$update public.vtt_scene_passages set destination_scene_id = '72930000-0000-0000-0000-000000000003'
	where id = '72960000-0000-0000-0000-000000000001'$$, '42501', null, 'Destino continua limitado à campanha');
select throws_ok($$select public.request_vtt_saves('72930000-0000-0000-0000-000000000003',
	'72950000-0000-0000-0000-000000000001', array['72940000-0000-0000-0000-000000000003'::uuid],
	'dexterity', 30, 'Onda')$$, '42501', null, 'Mesma pessoa não conduz a outra campanha');

select public.request_vtt_saves('72930000-0000-0000-0000-000000000001', '72950000-0000-0000-0000-000000000001',
	array['72940000-0000-0000-0000-000000000001'::uuid], 'dexterity', 30, 'Onda',
	'{"origin":{"x":1,"y":2},"points":[{"x":0,"y":0},{"x":10,"y":0},{"x":0,"y":10}]}');
select is((select count(*) from public.vtt_save_area_footprints), 1::bigint, 'Segundo mestre vê a área');
select is((select count(*) from public.vtt_save_requests), 1::bigint, 'Segundo mestre vê a salvaguarda oculta');
select lives_ok($$select public.answer_vtt_save((select id from public.vtt_save_requests), 0)$$,
	'Segundo mestre responde pelo token oculto');
select ok((select r.is_secret from public.vtt_rolls r join public.vtt_save_requests s on s.roll_id = r.id),
	'Resposta do token oculto é secreta');
select is(public.apply_vtt_save_area_damage('72930000-0000-0000-0000-000000000001',
	'72950000-0000-0000-0000-000000000001', 4, 'half'), 1, 'Segundo mestre aplica dano de área');
select is((select hp_current from public.vtt_tokens where id = '72940000-0000-0000-0000-000000000001'),
	16, 'Dano chega ao token da camada secreta');

select public.request_vtt_saves('72930000-0000-0000-0000-000000000001', '72950000-0000-0000-0000-000000000002',
	array['72940000-0000-0000-0000-000000000001'::uuid], 'wisdom', 15, 'Medo');
select public.cancel_vtt_saves('72930000-0000-0000-0000-000000000001', '72950000-0000-0000-0000-000000000002');
select ok((select cancelled from public.vtt_save_requests where batch_id = '72950000-0000-0000-0000-000000000002'),
	'Segundo mestre cancela um pedido pendente');
select ok((public.apply_vtt_targeted_damage((public.roll_vtt_targeted_damage(
	'72920000-0000-0000-0000-000000000001', '72930000-0000-0000-0000-000000000001',
	'72940000-0000-0000-0000-000000000002', '72940000-0000-0000-0000-000000000001',
	'1d4', 'Teste', false)->>'id')::uuid)->>'applied')::boolean, 'Segundo mestre confirma dano individual secreto');
select is(public.vtt_publish_passage_party('72930000-0000-0000-0000-000000000001',
	'72930000-0000-0000-0000-000000000002', 0.5, 0.5,
	'[{"id":"72940000-0000-0000-0000-000000000002","x":75,"y":75}]'),
	'72930000-0000-0000-0000-000000000002'::uuid, 'Segundo mestre atravessa e publica a cena');
select is((select scene_id from public.vtt_token_sheets where token_id = '72940000-0000-0000-0000-000000000002'),
	'72930000-0000-0000-0000-000000000002'::uuid, 'A ficha independente acompanha o token');

select is(public.publish_scene('72930000-0000-0000-0000-000000000001'), '72930000-0000-0000-0000-000000000001'::uuid,
	'Segundo mestre pode publicar sem passagem');
select lives_ok($$select public.scale_scene_geometry('72930000-0000-0000-0000-000000000001', 2)$$,
	'Segundo mestre pode alterar a escala');
select lives_ok($$select public.reset_scene_explored('72930000-0000-0000-0000-000000000001')$$,
	'Segundo mestre pode limpar a exploração');
select is((select count(*) from public.vtt_roll_initiative('72930000-0000-0000-0000-000000000001',
	'[{"token_id":"72940000-0000-0000-0000-000000000004","modifier":2,"dex":14}]')), 1::bigint,
	'Segundo mestre rola iniciativa oculta');
select is((select count(*) from public.vtt_token_moves), 1::bigint, 'Segundo mestre vê o caminho oculto');
select is((select count(*) from public.vtt_token_sheets), 2::bigint, 'Segundo mestre vê as duas cópias');
select is((select count(*) from public.vtt_roll_results), 2::bigint, 'Segundo mestre vê os resultados secretos');

set local request.jwt.claim.sub = '72900000-0000-0000-0000-000000000003';
select is((select count(*) from public.vtt_save_requests), 0::bigint, 'Jogador não vê salvaguardas ocultas');
set local request.jwt.claim.sub = '72900000-0000-0000-0000-000000000001';
select public.set_vtt_second_gm('72920000-0000-0000-0000-000000000001', null);
select is((select count(*) from public.vtt_scene_passages), 1::bigint, 'Titular continua conduzindo');

set local request.jwt.claim.sub = '72900000-0000-0000-0000-000000000002';
select is((select count(*) from public.vtt_passage_requests), 0::bigint, 'Revogação oculta pedidos de passagem');
select is((select count(*) from public.vtt_scene_passages), 0::bigint, 'Revogação oculta passagens');
select is((select count(*) from public.vtt_save_requests), 0::bigint, 'Revogação oculta salvaguardas secretas');
select is((select count(*) from public.vtt_save_area_footprints), 0::bigint, 'Revogação oculta a área original');
select throws_ok($$select public.cancel_vtt_saves('72930000-0000-0000-0000-000000000001',
	'72950000-0000-0000-0000-000000000001')$$, '42501', null, 'Co-mestre perde o poder de cancelamento');

select throws_ok($$select public.publish_scene('72930000-0000-0000-0000-000000000002')$$,
	'42501', null, 'Revogação impede a publicação por RPC');
select throws_ok($$select public.scale_scene_geometry('72930000-0000-0000-0000-000000000001', 2)$$,
	'42501', null, 'Revogação impede alterar a escala por RPC');
select throws_ok($$select public.reset_scene_explored('72930000-0000-0000-0000-000000000001')$$,
	'42501', null, 'Revogação impede limpar a exploração');
select throws_ok($$select public.unexplore_scene_cells('72930000-0000-0000-0000-000000000001', 20, 10, 10, array[1])$$,
	'42501', null, 'Revogação impede escurecer as células');
select throws_ok($$select * from public.get_scene_explored('72930000-0000-0000-0000-000000000002')$$,
	'42501', null, 'Revogação impede consultar a exploração da cena inativa');
select throws_ok($$select * from public.vtt_roll_initiative('72930000-0000-0000-0000-000000000001',
	'[{"token_id":"72940000-0000-0000-0000-000000000004","modifier":2,"dex":14}]')$$,
	'22023', null, 'Revogação impede obter a iniciativa oculta por RPC');
select is((select count(*) from public.vtt_combatants), 0::bigint, 'Revogação oculta a iniciativa na tabela');
select is((select count(*) from public.vtt_token_moves), 0::bigint, 'Revogação oculta o caminho e o nome do token');
select is((select count(*) from public.vtt_token_sheets), 0::bigint, 'Revogação oculta fichas secretas e de cenas inativas');
select is((select count(*) from public.vtt_roll_results), 0::bigint, 'Revogação oculta os resultados secretos');

-- O editor continua com o acesso anterior onde não há piloto.
select is(public.publish_scene('72930000-0000-0000-0000-000000000003'), '72930000-0000-0000-0000-000000000003'::uuid,
	'Publicação anterior preservada na outra campanha');
select lives_ok($$select public.scale_scene_geometry('72930000-0000-0000-0000-000000000003', 2)$$,
	'Escala anterior preservada na outra campanha');
select lives_ok($$select public.reset_scene_explored('72930000-0000-0000-0000-000000000003')$$,
	'Exploração anterior preservada na outra campanha');
select is((select count(*) from public.vtt_roll_initiative('72930000-0000-0000-0000-000000000003',
	'[{"token_id":"72940000-0000-0000-0000-000000000003","modifier":2,"dex":14}]')), 1::bigint,
	'Iniciativa anterior preservada na outra campanha');

select * from finish();
rollback;
