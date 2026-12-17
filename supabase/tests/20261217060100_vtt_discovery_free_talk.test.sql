-- Apenas em Postgres descartável, com todas as migrations aplicadas.
-- Conversa sem dado, frase de chegada e autoria da carta compartilhada.
begin;
create extension if not exists pgtap with schema extensions;

insert into auth.users (id, email) values
	('74600000-0000-0000-0000-000000000001', 'conversa-owner@example.invalid'),
	('74600000-0000-0000-0000-000000000002', 'conversa-player@example.invalid'),
	('74600000-0000-0000-0000-000000000003', 'conversa-third@example.invalid'),
	('74600000-0000-0000-0000-000000000004', 'conversa-outsider@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('74610000-0000-0000-0000-000000000001', '74600000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('74620000-0000-0000-0000-000000000001', '74600000-0000-0000-0000-000000000001',
	 '74610000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('74620000-0000-0000-0000-000000000001', '74600000-0000-0000-0000-000000000001', 'owner'),
	('74620000-0000-0000-0000-000000000001', '74600000-0000-0000-0000-000000000002', 'viewer'),
	('74620000-0000-0000-0000-000000000001', '74600000-0000-0000-0000-000000000003', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;

select plan(16);

set local role authenticated;
set local request.jwt.claim.sub = '74600000-0000-0000-0000-000000000001';
insert into public.vtt_scenes (id, campaign_id, name, is_active, width, height, arrival_text) values
	('74630000-0000-0000-0000-000000000001', '74620000-0000-0000-0000-000000000001', 'Cais', true, 1000, 800, 'Chove.');
insert into public.characters (id, campaign_id, name, data) values
	('74640000-0000-0000-0000-000000000001', '74620000-0000-0000-0000-000000000001', 'Odila', '{"share":"table"}');
-- O mestre entrega a ficha: a peça obedece sem mudar peça por peça.
update public.characters set created_by = '74600000-0000-0000-0000-000000000002'
	where id = '74640000-0000-0000-0000-000000000001';
insert into public.vtt_tokens (id, scene_id, character_id, name, layer, x, y, size_cells) values
	('74650000-0000-0000-0000-000000000001', '74630000-0000-0000-0000-000000000001',
	 '74640000-0000-0000-0000-000000000001', 'Odila', 'token', 500, 400, 1);
insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body) values
	('74660000-0000-0000-0000-000000000001', '74630000-0000-0000-0000-000000000001', 0.5, 0.5, 'Falar com Tessa', 'Conversa', 1, 'O recado', 'Há outra luz.'),
	('74660000-0000-0000-0000-000000000002', '74630000-0000-0000-0000-000000000001', 0.5, 0.5, 'Vela', 'Investigação', 11, 'Bilhete', 'Acenda às onze.');

select is((select arrival_text from public.vtt_scenes where id = '74630000-0000-0000-0000-000000000001'),
	'Chove.', 'A cena guarda a frase de chegada');
select throws_ok($$update public.vtt_scenes set arrival_text = repeat('a', 241)
	where id = '74630000-0000-0000-0000-000000000001'$$, '23514', null, 'Frase longa é recusada');

set local request.jwt.claim.sub = '74600000-0000-0000-0000-000000000002';
with moved as (
	update public.vtt_tokens set x = 505 where id = '74650000-0000-0000-0000-000000000001' returning 1
) select is((select count(*) from moved), 1::bigint, 'Quem recebeu a ficha move a peça do mestre');

create temp table seen on commit drop as
	select clue from jsonb_array_elements(public.vtt_discoveries_for_player(
		'74630000-0000-0000-0000-000000000001', '74650000-0000-0000-0000-000000000001')) clue;
select is((select clue->>'no_test' from seen where clue->>'label' = 'Falar com Tessa'), 'true', 'Conversa trivial dispensa teste');
select is((select clue->>'no_test' from seen where clue->>'label' = 'Vela'), 'false', 'Pista difícil segue com teste');
select ok(not exists (select 1 from seen where clue ? 'difficulty'), 'A dificuldade não chega ao jogador');

select throws_ok($$select public.vtt_talk_discovery('74630000-0000-0000-0000-000000000001',
	'74660000-0000-0000-0000-000000000002', '74650000-0000-0000-0000-000000000001')$$,
	'42501', null, 'Pista com teste não abre como conversa');
select is((select count(*) from public.vtt_discoveries_for_player('74630000-0000-0000-0000-000000000001',
	'74650000-0000-0000-0000-000000000001') d, jsonb_array_elements(d) c where (c->>'found')::boolean), 0::bigint,
	'A recusa não gasta a tentativa');
select is(public.vtt_talk_discovery('74630000-0000-0000-0000-000000000001',
	'74660000-0000-0000-0000-000000000001', '74650000-0000-0000-0000-000000000001')->>'title',
	'O recado', 'Conversar abre a fala');
select is(public.vtt_talk_discovery('74630000-0000-0000-0000-000000000001',
	'74660000-0000-0000-0000-000000000001', '74650000-0000-0000-0000-000000000001')->'die',
	'null'::jsonb, 'Conversar de novo repete a fala, sem dado');

set local request.jwt.claim.sub = '74600000-0000-0000-0000-000000000003';
select throws_ok($$select public.vtt_talk_discovery('74630000-0000-0000-0000-000000000001',
	'74660000-0000-0000-0000-000000000001', '74650000-0000-0000-0000-000000000001')$$,
	'42501', null, 'Outro jogador não conversa com a peça alheia');
select throws_ok($$select public.vtt_share_discovery_letter('74630000-0000-0000-0000-000000000001',
	'74660000-0000-0000-0000-000000000001', 'O recado', 'Há outra luz.')$$,
	'42501', null, 'Quem não ouviu não compartilha');

set local request.jwt.claim.sub = '74600000-0000-0000-0000-000000000002';
select ok(public.vtt_share_discovery_letter('74630000-0000-0000-0000-000000000001',
	'74660000-0000-0000-0000-000000000001', 'O recado', 'Há outra luz.'), 'Quem ouviu compartilha');
set local request.jwt.claim.sub = '74600000-0000-0000-0000-000000000003';
select is((select c->>'shared_by' from jsonb_array_elements(public.vtt_discoveries_for_player(
	'74630000-0000-0000-0000-000000000001')) c), 'Odila', 'A mesa sabe quem mostrou a carta');

set local request.jwt.claim.sub = '74600000-0000-0000-0000-000000000004';
select throws_ok($$select public.vtt_talk_discovery('74630000-0000-0000-0000-000000000001',
	'74660000-0000-0000-0000-000000000001', '74650000-0000-0000-0000-000000000001')$$,
	'42501', null, 'Quem é de fora não entra na conversa');
reset role;
select ok(not has_function_privilege('anon', 'public.vtt_talk_discovery(uuid, uuid, uuid)', 'execute'),
	'Visitante sem conta não executa a função');
select * from finish();
rollback;
