-- PostgreSQL local descartável com todas as migrações. Termina em ROLLBACK.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
grant usage on schema extensions to authenticated, anon;
select plan(39);

insert into auth.users (id, email) values
	('20000000-0000-0000-0000-000000000001', 'mestre-importa@example.invalid'),
	('20000000-0000-0000-0000-000000000002', 'outro-importa@example.invalid');
insert into worlds (id, owner_user_id, name) values
	('20000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000001', 'Mundo antigo');
insert into campaigns (id, owner_id, name, world_id) values
	('20000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000001', 'Mesa antiga', '20000000-0000-0000-0000-000000000010');
insert into npcs (id, user_id, created_by, campaign_id, world_id, name) values
	('20000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
		'20000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000010', 'Guardiã antiga');

-- Estrutura e grants
select has_table('campaign_imports');
select ok((select relrowsecurity from pg_class where oid = 'campaign_imports'::regclass), 'RLS ligada');
select ok(not has_table_privilege('anon', 'campaign_imports', 'select'), 'anon não lê o controle');
select ok(not has_function_privilege('anon', 'campaign_import_write(uuid,text,jsonb)', 'execute'), 'anon não grava');
select ok(not has_function_privilege('anon', 'campaign_import_undo(uuid)', 'execute'), 'anon não desfaz');
select is_empty(
	$$select proname from pg_proc where proname like 'campaign_import_%' and prosecdef$$,
	'nenhuma função passa por cima da RLS');

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000001';

-- A: mundo novo
select lives_ok($$select campaign_import_start(
	'20000000-0000-0000-0000-0000000000a0', repeat('a', 64), 'Maré', 'Texto', 'dnd5e',
	'20000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a2', 'Mundo da Maré',
	array['20000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a4']::uuid[],
	'{"npcs": 1, "factions": 1, "faction_reputations": 1, "vtt_scenes": 1, "vtt_walls": 1}', '{}')$$, 'começa com mundo novo');
select lives_ok($$select campaign_import_start(
	'20000000-0000-0000-0000-0000000000a0', repeat('a', 64), 'Maré', 'Texto', 'dnd5e',
	'20000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a2', 'Mundo da Maré',
	'{}', '{}', '{}')$$, 'repetir o começo é seguro');
select is((select count(*)::int from campaigns where id = '20000000-0000-0000-0000-0000000000a1'), 1, 'uma campanha só');
select is((select name from campaigns where id = '20000000-0000-0000-0000-0000000000a1'), 'Maré (importando)', 'o nome avisa que não terminou');
select results_eq($$select role from memberships where campaign_id = '20000000-0000-0000-0000-0000000000a1'$$,
	array['owner'], 'só o dono entra: a campanha nasce privada');

-- B: ao mesmo tempo, no mundo que já existe
select lives_ok($$select campaign_import_start(
	'20000000-0000-0000-0000-0000000000b0', repeat('a', 64), 'Maré', '', 'dnd5e',
	'20000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000010', null,
	array['20000000-0000-0000-0000-0000000000b3']::uuid[], '{"npcs": 1}', '{}')$$, 'segunda cópia do mesmo arquivo');

select is(campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'factions',
	'[{"id":"20000000-0000-0000-0000-0000000000a3","world_id":"20000000-0000-0000-0000-0000000000a2","name":"Vigias"}]'), 1, 'grava facção');
select is(campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'faction_reputations',
	'[{"faction_id":"20000000-0000-0000-0000-0000000000a3","campaign_id":"20000000-0000-0000-0000-0000000000a1","status":"hostile"}]'), 1, 'reputação troca a neutra semeada');
select is(campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'npcs',
	'[{"id":"20000000-0000-0000-0000-0000000000a4","world_id":"20000000-0000-0000-0000-0000000000a2","campaign_id":"20000000-0000-0000-0000-0000000000a1","name":"Faroleira","data":{}}]'), 1, 'grava NPC');
select is(campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'npcs',
	'[{"id":"20000000-0000-0000-0000-0000000000a4","world_id":"20000000-0000-0000-0000-0000000000a2","campaign_id":"20000000-0000-0000-0000-0000000000a1","name":"Faroleira","data":{}}]'), 0, 'repetir o bloco não duplica');
select is(campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'vtt_scenes',
	'[{"id":"20000000-0000-0000-0000-0000000000a5","campaign_id":"20000000-0000-0000-0000-0000000000a1","name":"Farol"}]'), 1, 'grava cena');

select throws_ok($$select campaign_import_write('20000000-0000-0000-0000-0000000000b0', 'vtt_walls',
	'[{"id":"20000000-0000-0000-0000-0000000000b6","scene_id":"20000000-0000-0000-0000-0000000000a5","x1":0,"y1":0,"x2":9,"y2":0}]')$$,
	'42501', null, 'uma importação não escreve na cena da outra');
select throws_ok($$select campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'characters',
	'[{"id":"20000000-0000-0000-0000-0000000000a7","campaign_id":"20000000-0000-0000-0000-000000000011","name":"X"}]')$$,
	'42501', null, 'nem na campanha antiga');
select throws_ok($$select campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'memberships', '[{}]')$$,
	'22023', null, 'associação não entra por aqui');
select throws_ok($$select campaign_import_finish('20000000-0000-0000-0000-0000000000a0')$$,
	'P0001', null, 'falta a parede: não dá por pronta');
select is(campaign_import_write('20000000-0000-0000-0000-0000000000a0', 'vtt_walls',
	'[{"id":"20000000-0000-0000-0000-0000000000a6","scene_id":"20000000-0000-0000-0000-0000000000a5","x1":0,"y1":0,"x2":9,"y2":0,"kind":"door"}]'), 1, 'retoma e grava a parede');
select is((campaign_import_finish('20000000-0000-0000-0000-0000000000a0')).status, 'done', 'conferência fecha');
select is((select name from campaigns where id = '20000000-0000-0000-0000-0000000000a1'), 'Maré', 'nome final');
select is((select status from faction_reputations where campaign_id = '20000000-0000-0000-0000-0000000000a1'), 'hostile', 'reputação preservada');

-- Imagens: a primeira vale
select is(campaign_import_asset('20000000-0000-0000-0000-0000000000b0', repeat('1', 64), 'https://img.test/u/1700000000000-11111111-1111-4111-8111-111111111111.webp'),
	'https://img.test/u/1700000000000-11111111-1111-4111-8111-111111111111.webp', 'registra a imagem');
select is(campaign_import_asset('20000000-0000-0000-0000-0000000000b0', repeat('1', 64), 'https://img.test/u/outra.webp'),
	'https://img.test/u/1700000000000-11111111-1111-4111-8111-111111111111.webp', 'a segunda aba recebe a primeira');

-- Outra conta
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000002';
select is_empty('select 1 from campaign_imports', 'outra conta não vê importações');
select throws_ok($$select campaign_import_undo('20000000-0000-0000-0000-0000000000a0')$$, 'PT404', null, 'nem desfaz');
select throws_ok($$select campaign_import_start(
	'20000000-0000-0000-0000-0000000000c0', repeat('c', 64), 'X', '', 'dnd5e',
	'20000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-000000000010', null, '{}', '{}', '{}')$$,
	'42501', null, 'nem importa no mundo alheio');

-- Desfazer B não toca em A nem no que já existia
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000001';
select is(campaign_import_write('20000000-0000-0000-0000-0000000000b0', 'npcs',
	'[{"id":"20000000-0000-0000-0000-0000000000b3","world_id":"20000000-0000-0000-0000-000000000010","campaign_id":"20000000-0000-0000-0000-0000000000b1","name":"Cópia","data":{}}]'), 1, 'NPC no mundo antigo');
-- Imagens desta importação reaproveitadas fora dela, uma em cada lugar
reset role;
create function pg_temp.img(n int) returns text language sql as
	$$select format('https://img.test/u/1700000000000-%s-1111-4111-8111-111111111111.webp', repeat(n::text, 8))$$;
update campaign_imports
set assets = (select jsonb_object_agg(repeat(n::text, 64), pg_temp.img(n)) from generate_series(1, 7) n)
where id = '20000000-0000-0000-0000-0000000000b0';
insert into world_news (world_id, author_id, title, body) values
	('20000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000001', 'Aviso', 'Veja ' || pg_temp.img(2));
insert into custom_templates (id, user_id, created_by, campaign_id, name, data) values
	('20000000-0000-0000-0000-000000000014', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000011',
		'Ficha', jsonb_build_object('imageUrl', pg_temp.img(3)));
insert into vtt_notes (campaign_id, author_id, title, body) values
	('20000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000001', 'Nota', pg_temp.img(4));
insert into vtt_scenes (id, campaign_id, name) values
	('20000000-0000-0000-0000-000000000013', '20000000-0000-0000-0000-000000000011', 'Cais');
insert into vtt_scene_discoveries (scene_id, kind, x_ratio, y_ratio, label, skill, difficulty, title, body) values
	('20000000-0000-0000-0000-000000000013', 'letter', 0.5, 0.5, 'Carta', 'Percepção', 10, 'Carta', pg_temp.img(5));
update campaign_imports set extras = jsonb_build_object('quests', jsonb_build_array(jsonb_build_object('imageUrl', pg_temp.img(6))))
where id = '20000000-0000-0000-0000-0000000000a0';
update factions set description = pg_temp.img(7) where id = '20000000-0000-0000-0000-0000000000a3';
set local role authenticated;
select is((campaign_import_undo('20000000-0000-0000-0000-0000000000b0')).status, 'undone', 'desfaz pela metade');
select is(
	(select array_agg(left(k, 1) order by k) from campaign_imports i, jsonb_object_keys(i.assets) k where i.id = '20000000-0000-0000-0000-0000000000b0'),
	array['1'], 'só libera a imagem que ninguém reaproveitou: mural, modelo, nota, descoberta, missão importada e texto seguram a delas');
select results_eq($$select name from npcs order by name$$, array['Faroleira', 'Guardiã antiga'], 'sobra só o que não era dela');
select results_eq($$select name from campaigns order by name$$, array['Maré', 'Mesa antiga'], 'as outras campanhas ficam');
select throws_ok($$select campaign_import_write('20000000-0000-0000-0000-0000000000b0', 'npcs',
	'[{"id":"20000000-0000-0000-0000-0000000000b3","world_id":"20000000-0000-0000-0000-000000000010","campaign_id":"20000000-0000-0000-0000-0000000000b1","name":"Tarde","data":{}}]')$$,
	'PT409', null, 'bloco atrasado é recusado');

-- Com gente na mesa, desfazer recusa
reset role;
insert into memberships (campaign_id, user_id, role) values
	('20000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-000000000002', 'viewer');
set local role authenticated;
select throws_ok($$select campaign_import_undo('20000000-0000-0000-0000-0000000000a0')$$, 'PT409', null, 'não apaga mesa com jogadores');
reset role;
delete from memberships where campaign_id = '20000000-0000-0000-0000-0000000000a1' and role = 'viewer';
set local role authenticated;
select is((campaign_import_undo('20000000-0000-0000-0000-0000000000a0')).status, 'undone', 'desfaz a pronta');
select results_eq($$select name from worlds order by name$$, array['Mundo antigo'], 'o mundo criado sai junto');

select * from finish();
rollback;
