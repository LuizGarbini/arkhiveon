-- Apenas em Postgres descartável, com todas as migrations aplicadas.
-- Nova tentativa de uma pista: só a equipe libera, e só busca sem resultado.
begin;
create extension if not exists pgtap with schema extensions;

insert into auth.users (id, email) values
	('74700000-0000-0000-0000-000000000001', 'retry-owner@example.invalid'),
	('74700000-0000-0000-0000-000000000002', 'retry-player@example.invalid'),
	('74700000-0000-0000-0000-000000000004', 'retry-outsider@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('74710000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('74720000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000001',
	 '74710000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('74720000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000001', 'owner'),
	('74720000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, name, is_active, width, height) values
	('74730000-0000-0000-0000-000000000001', '74720000-0000-0000-0000-000000000001', 'Cais', true, 1000, 800),
	('74730000-0000-0000-0000-000000000002', '74720000-0000-0000-0000-000000000001', 'Torre', false, 1000, 800);
insert into public.vtt_tokens (id, scene_id, name, layer, x, y, size_cells, controlled_by) values
	('74750000-0000-0000-0000-000000000001', '74730000-0000-0000-0000-000000000001', 'Odila', 'token',
	 500, 400, 1, '["74700000-0000-0000-0000-000000000002"]');
insert into public.vtt_scene_discoveries
	(id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body) values
	('74760000-0000-0000-0000-000000000001', '74730000-0000-0000-0000-000000000001', 0.5, 0.5, 'Vela', 'Investigação', 30, 'Bilhete', 'Às onze.'),
	('74760000-0000-0000-0000-000000000002', '74730000-0000-0000-0000-000000000001', 0.5, 0.5, 'Fio', 'Percepção', 30, 'Fio', 'Corte.');
insert into public.vtt_discovery_attempts
	(discovery_id, user_id, total, found, triggered_body, scene_id, actor_name, attempted_at) values
	('74760000-0000-0000-0000-000000000002', '74700000-0000-0000-0000-000000000002', 3, false, 'O fio arrebenta.',
	 '74730000-0000-0000-0000-000000000001', 'Odila', now());

select plan(12);

set local role authenticated;
set local request.jwt.claim.sub = '74700000-0000-0000-0000-000000000002';
select is(public.vtt_attempt_discovery('74730000-0000-0000-0000-000000000001',
	'74760000-0000-0000-0000-000000000001', '74750000-0000-0000-0000-000000000001', 3)->>'found',
	'false', 'A busca falha');
select is((select count(*) from jsonb_array_elements(public.vtt_discoveries_for_player(
	'74730000-0000-0000-0000-000000000001', '74750000-0000-0000-0000-000000000001')) clue
	where clue->>'label' = 'Vela'), 0::bigint,
	'Quem falhou deixa de ver a pista');
select throws_ok($$select public.vtt_allow_discovery_retry('74730000-0000-0000-0000-000000000001',
	'74760000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000002')$$,
	'42501', null, 'O jogador não libera a própria tentativa');
set local request.jwt.claim.sub = '74700000-0000-0000-0000-000000000004';
select throws_ok($$select public.vtt_allow_discovery_retry('74730000-0000-0000-0000-000000000001',
	'74760000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000002')$$,
	'42501', null, 'Quem é de fora não mexe na mesa');

set local request.jwt.claim.sub = '74700000-0000-0000-0000-000000000001';
select is(public.vtt_allow_discovery_retry('74730000-0000-0000-0000-000000000002',
	'74760000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000002'), false,
	'A pista precisa ser da cena informada');
select is(public.vtt_allow_discovery_retry('74730000-0000-0000-0000-000000000001',
	'74760000-0000-0000-0000-000000000002', '74700000-0000-0000-0000-000000000002'), false,
	'Armadilha acionada não se desfaz');
create temp table before on commit drop as
	select revision from public.vtt_scene_discovery_revisions where scene_id = '74730000-0000-0000-0000-000000000001';
select is(public.vtt_allow_discovery_retry('74730000-0000-0000-0000-000000000001',
	'74760000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000002'), true,
	'O mestre permite outra tentativa');
select is(public.vtt_allow_discovery_retry('74730000-0000-0000-0000-000000000001',
	'74760000-0000-0000-0000-000000000001', '74700000-0000-0000-0000-000000000002'), false,
	'Repetir não muda nada');
select ok((select r.revision > b.revision from public.vtt_scene_discovery_revisions r, before b
	where r.scene_id = '74730000-0000-0000-0000-000000000001'), 'A tela do jogador relê a cena');

set local request.jwt.claim.sub = '74700000-0000-0000-0000-000000000002';
select is((select count(*) from jsonb_array_elements(public.vtt_discoveries_for_player(
	'74730000-0000-0000-0000-000000000001', '74750000-0000-0000-0000-000000000001')) clue
	where clue->>'label' = 'Vela'), 1::bigint,
	'A pista volta para o jogador');
select is(public.vtt_attempt_discovery('74730000-0000-0000-0000-000000000001',
	'74760000-0000-0000-0000-000000000001', '74750000-0000-0000-0000-000000000001', 40)->>'title',
	'Bilhete', 'A nova tentativa vale');
reset role;
select ok(not has_function_privilege('anon', 'public.vtt_allow_discovery_retry(uuid, uuid, uuid)', 'execute'),
	'Visitante sem conta não executa a função');
select * from finish();
rollback;
