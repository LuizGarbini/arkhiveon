-- Apenas em Postgres descartável, com todas as migrations aplicadas.
begin;
create extension if not exists pgtap with schema extensions;

insert into auth.users (id, email) values
	('74100000-0000-0000-0000-000000000001', 'feed-owner@example.invalid'),
	('74100000-0000-0000-0000-000000000002', 'feed-player@example.invalid'),
	('74100000-0000-0000-0000-000000000003', 'feed-outsider@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('74110000-0000-0000-0000-000000000001', '74100000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('74120000-0000-0000-0000-000000000001', '74100000-0000-0000-0000-000000000001',
	 '74110000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('74120000-0000-0000-0000-000000000001', '74100000-0000-0000-0000-000000000001', 'owner'),
	('74120000-0000-0000-0000-000000000001', '74100000-0000-0000-0000-000000000002', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;

set local role authenticated;
create temp table sent (name text primary key, value jsonb) on commit drop;

select plan(19);

-- Jogador: mensagem e rolagem reenviadas.
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000002';
insert into sent select 'chat', to_jsonb(public.post_table_message_once(
	'74130000-0000-0000-0000-000000000001', '74120000-0000-0000-0000-000000000001', null, 'Oi'));
select is(
	to_jsonb(public.post_table_message_once('74130000-0000-0000-0000-000000000001',
		'74120000-0000-0000-0000-000000000001', null, 'Oi')),
	(select value from sent where name = 'chat'), 'O reenvio devolve a mesma mensagem');
select is((select count(*) from public.vtt_rolls where kind = 'chat'
	and campaign_id = '74120000-0000-0000-0000-000000000001'), 1::bigint, 'O reenvio não duplica a mensagem');
insert into sent select 'roll', public.roll_dice_once('74130000-0000-0000-0000-000000000002',
	'74120000-0000-0000-0000-000000000001', null, '8d100+1', false, 'Teste');
select is(
	public.roll_dice_once('74130000-0000-0000-0000-000000000002',
		'74120000-0000-0000-0000-000000000001', null, '8d100+1', false, 'Teste'),
	(select value from sent where name = 'roll'), 'O reenvio devolve a mesma rolagem, com o mesmo total');
select is((select count(*) from public.vtt_rolls where kind = 'roll'
	and campaign_id = '74120000-0000-0000-0000-000000000001'), 1::bigint, 'O reenvio não rola de novo');
select is((select label from public.vtt_rolls where id = (select (value->>'id')::uuid from sent where name = 'roll')),
	'Teste', 'O rótulo público continua na linha');
select throws_ok($$select public.post_table_message_once('74130000-0000-0000-0000-000000000002',
	'74120000-0000-0000-0000-000000000001', null, 'Oi')$$, '22023', null, 'A chave de uma rolagem não serve para mensagem');
select throws_ok($$select public.post_table_message_once(null,
	'74120000-0000-0000-0000-000000000001', null, 'Oi')$$, '22023', null, 'A chave é obrigatória');
select throws_ok($$select public.roll_dice_once('74130000-0000-0000-0000-000000000009',
	'74120000-0000-0000-0000-000000000001', null, '1d20', true, 'x')$$, '42501', null, 'Jogador não rola em segredo');
select isnt(public.post_table_message('74120000-0000-0000-0000-000000000001', null, 'Oi'),
	public.post_table_message('74120000-0000-0000-0000-000000000001', null, 'Oi'),
	'A RPC antiga continua aceitando mensagens iguais');

-- Outra conta com a mesma chave: é outra mensagem, e a primeira não vaza.
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000001';
select isnt(
	to_jsonb(public.post_table_message_once('74130000-0000-0000-0000-000000000001',
		'74120000-0000-0000-0000-000000000001', null, 'Do mestre')),
	(select value from sent where name = 'chat'), 'A chave vale só para o próprio autor');

-- Rótulo secreto, pelas duas entradas.
insert into sent select 'secret', public.roll_dice_once('74130000-0000-0000-0000-000000000003',
	'74120000-0000-0000-0000-000000000001', null, '1d20+9', true, 'Lich escondido');
insert into sent select 'secret-old', public.roll_dice(
	'74120000-0000-0000-0000-000000000001', null, '1d20+9', true, 'Lich escondido');
select is((select count(*) from public.vtt_roll_results where details->>'label' = 'Lich escondido'),
	2::bigint, 'O mestre lê o rótulo no resultado');
select is((select value->>'formula' from sent where name = 'secret'), '1d20+9', 'O mestre recebe a fórmula');
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000002';
select is((select count(*) from public.vtt_rolls where is_secret), 2::bigint, 'O jogador sabe que houve rolagem secreta');
select ok(not exists (select from public.vtt_rolls r where r::text like '%Lich%' or r::text like '%1d20+9%'),
	'A linha pública não leva rótulo nem fórmula');
select is((select count(*) from public.vtt_roll_results where details ? 'label'), 0::bigint,
	'O jogador não lê o rótulo no resultado');

-- Fora da mesa e sem conta.
set local request.jwt.claim.sub = '74100000-0000-0000-0000-000000000003';
select throws_ok($$select public.post_table_message_once('74130000-0000-0000-0000-000000000001',
	'74120000-0000-0000-0000-000000000001', null, 'Oi')$$, '42501', null, 'Quem não participa não envia nem confirma chaves');
select throws_ok($$select private.vtt_post_message(null, '74120000-0000-0000-0000-000000000001', null, 'Oi', null)$$,
	'42501', null, 'O núcleo não é chamado direto');
-- Pelo privilégio, e não por chamada: a recusa a anon derruba o Postgres 17.6.1.106 local.
select ok(not has_function_privilege('anon', 'public.roll_dice_once(uuid, uuid, uuid, text, boolean, text, uuid)', 'execute'),
	'Anônimo não rola');
select ok(not has_function_privilege('anon', 'public.post_table_message_once(uuid, uuid, uuid, text, uuid)', 'execute'),
	'Anônimo não envia');

select * from finish();
rollback;
