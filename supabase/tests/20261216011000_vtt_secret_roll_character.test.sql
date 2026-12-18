-- Apenas em Postgres descartável, com todas as migrations aplicadas.
-- Mestre, co-mestre que é o autor e jogador de fora da rolagem.
begin;
create extension if not exists pgtap with schema extensions;

insert into auth.users (id, email) values
	('74300000-0000-0000-0000-000000000001', 'ficha-owner@example.invalid'),
	('74300000-0000-0000-0000-000000000002', 'ficha-author@example.invalid'),
	('74300000-0000-0000-0000-000000000003', 'ficha-third@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('74310000-0000-0000-0000-000000000001', '74300000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('74320000-0000-0000-0000-000000000001', '74300000-0000-0000-0000-000000000001',
	 '74310000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('74320000-0000-0000-0000-000000000001', '74300000-0000-0000-0000-000000000001', 'owner'),
	('74320000-0000-0000-0000-000000000001', '74300000-0000-0000-0000-000000000002', 'editor'),
	('74320000-0000-0000-0000-000000000001', '74300000-0000-0000-0000-000000000003', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('74330000-0000-0000-0000-000000000001', '74320000-0000-0000-0000-000000000001', 'Emboscada', false);
insert into public.characters (id, campaign_id, name, user_id, created_by, system, data) values
	('74340000-0000-0000-0000-000000000001', '74320000-0000-0000-0000-000000000001', 'Lich',
	 '74300000-0000-0000-0000-000000000001', '74300000-0000-0000-0000-000000000001', 'dnd2024', '{}'),
	('74340000-0000-0000-0000-000000000002', '74320000-0000-0000-0000-000000000001', 'Espectro',
	 '74300000-0000-0000-0000-000000000001', '74300000-0000-0000-0000-000000000001', 'dnd2024', '{}');

set local role authenticated;
create temp table sent (name text primary key, value jsonb) on commit drop;

select plan(15);

-- O autor é o co-mestre. As duas entradas, com ficha e rótulo.
set local request.jwt.claim.sub = '74300000-0000-0000-0000-000000000002';
insert into sent select 'once', public.roll_dice_once('74350000-0000-0000-0000-000000000001',
	'74320000-0000-0000-0000-000000000001', '74330000-0000-0000-0000-000000000001', '1d20+9', true,
	'Furtividade', '74340000-0000-0000-0000-000000000001');
insert into sent select 'old', public.roll_dice('74320000-0000-0000-0000-000000000001',
	'74330000-0000-0000-0000-000000000001', '1d20+9', true, null, '74340000-0000-0000-0000-000000000001');
insert into sent select 'open', public.roll_dice('74320000-0000-0000-0000-000000000001',
	null, '1d20', false, 'Percepção', '74340000-0000-0000-0000-000000000001');
select is(public.roll_dice_once('74350000-0000-0000-0000-000000000001',
	'74320000-0000-0000-0000-000000000001', '74330000-0000-0000-0000-000000000001', '1d20+9', true,
	'Furtividade', '74340000-0000-0000-0000-000000000002'),
	(select value from sent where name = 'once'), 'O reenvio devolve a mesma rolagem secreta');
select is((select count(*) from public.vtt_roll_results
	where details->>'character_id' = '74340000-0000-0000-0000-000000000001'), 2::bigint,
	'O autor lê a ficha no resultado, e o reenvio não a troca');
select is((select details->>'label' from public.vtt_roll_results
	where roll_id = (select (value->>'id')::uuid from sent where name = 'once')), 'Furtividade', 'O rótulo continua junto');
select throws_ok($$select public.roll_dice('74320000-0000-0000-0000-000000000001', null, '1d20', true, null, gen_random_uuid())$$,
	'42501', null, 'Ficha de fora da campanha continua recusada');

-- O mestre.
set local request.jwt.claim.sub = '74300000-0000-0000-0000-000000000001';
select is((select count(*) from public.vtt_roll_results
	where details->>'character_id' = '74340000-0000-0000-0000-000000000001'), 2::bigint, 'O mestre lê a ficha');

-- O terceiro lê as linhas, e nelas não há nada do teste nem do alvo.
set local request.jwt.claim.sub = '74300000-0000-0000-0000-000000000003';
select is((select count(*) from public.vtt_rolls where is_secret), 2::bigint, 'O terceiro sabe que houve rolagem secreta');
select is((select count(*) from public.vtt_rolls where is_secret
	and (character_id is not null or label is not null or formula is not null or message is not null)),
	0::bigint, 'Ficha, rótulo, fórmula e texto são nulos na linha pública');
select ok(not exists (select from public.vtt_rolls r where r.is_secret
	and (r::text like '%74340000%' or r::text like '%Furtividade%' or r::text like '%1d20%')),
	'Nenhuma coluna da linha secreta carrega a ficha ou o teste');
-- Se a tabela ganhar outra coluna, alguém precisa decidir se ela pode ser pública.
select is((select array_agg(key order by key) from public.vtt_rolls r, jsonb_each(to_jsonb(r))
	where r.id = (select (value->>'id')::uuid from sent where name = 'once') and value <> 'null'),
	array['author_id', 'campaign_id', 'client_key', 'created_at', 'id', 'is_secret', 'kind', 'scene_id', 'session_id'],
	'Só estas colunas saem preenchidas');
select is((select count(*) from public.vtt_roll_results o join public.vtt_rolls r on r.id = o.roll_id where r.is_secret),
	0::bigint, 'O terceiro não lê o resultado secreto');
select is((select count(*) from public.vtt_scenes where id = '74330000-0000-0000-0000-000000000001'),
	0::bigint, 'O id da cena em preparação não dá acesso a ela');
select is((select character_id from public.vtt_rolls where id = (select (value->>'id')::uuid from sent where name = 'open')),
	'74340000-0000-0000-0000-000000000001'::uuid, 'A rolagem aberta continua com a ficha');
select ok(not exists (select from public.vtt_roll_results where details ? 'character_id'),
	'E o resultado aberto não ganhou campo novo');
select throws_ok($$select public.roll_dice('74320000-0000-0000-0000-000000000001', null, '1d20', true, null, null)$$,
	'42501', null, 'Jogador continua sem rolar em segredo');
select throws_ok($$select private.vtt_roll_dice_core(null, '74320000-0000-0000-0000-000000000001', null, '1d20', false, null, null)$$,
	'42501', null, 'O núcleo não é chamado direto');

select * from finish();
rollback;
