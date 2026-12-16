-- Apenas em Postgres descartável, com todas as migrations aplicadas.
-- Remetente, destinatário, terceiro, mestre fora do sussurro e ex-membro.
begin;
create extension if not exists pgtap with schema extensions;

insert into auth.users (id, email) values
	('74200000-0000-0000-0000-000000000001', 'sus-owner@example.invalid'),
	('74200000-0000-0000-0000-000000000002', 'sus-sender@example.invalid'),
	('74200000-0000-0000-0000-000000000003', 'sus-reader@example.invalid'),
	('74200000-0000-0000-0000-000000000004', 'sus-third@example.invalid'),
	('74200000-0000-0000-0000-000000000005', 'sus-editor@example.invalid'),
	('74200000-0000-0000-0000-000000000006', 'sus-outsider@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('74210000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('74220000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000001',
	 '74210000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('74220000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000001', 'owner'),
	('74220000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000002', 'viewer'),
	('74220000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000003', 'viewer'),
	('74220000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000004', 'viewer'),
	('74220000-0000-0000-0000-000000000001', '74200000-0000-0000-0000-000000000005', 'editor')
on conflict (campaign_id, user_id) do update set role = excluded.role;

set local role authenticated;
create temp table sent (id uuid) on commit drop;

select plan(23);

set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000002';
insert into sent select public.send_table_whisper('74230000-0000-0000-0000-000000000001',
	'74220000-0000-0000-0000-000000000001', null,
	array['74200000-0000-0000-0000-000000000003']::uuid[], 'A chave está comigo');
select is(public.send_table_whisper('74230000-0000-0000-0000-000000000001',
	'74220000-0000-0000-0000-000000000001', null,
	array['74200000-0000-0000-0000-000000000003']::uuid[], 'A chave está comigo'),
	(select id from sent), 'O reenvio devolve o mesmo sussurro');
select is((select count(*) from public.vtt_whispers), 1::bigint, 'O remetente vê um sussurro só');
select is((select count(*) from public.vtt_rolls), 0::bigint, 'Nada vai para o feed público');
select throws_ok($$select public.send_table_whisper('74230000-0000-0000-0000-000000000001',
	'74220000-0000-0000-0000-000000000001', null,
	array['74200000-0000-0000-0000-000000000004']::uuid[], 'A chave está comigo')$$,
	'22023', null, 'A mesma chave não troca os destinatários');
select throws_ok($$select public.send_table_whisper('74230000-0000-0000-0000-000000000002',
	'74220000-0000-0000-0000-000000000001', null,
	array['74200000-0000-0000-0000-000000000003', '74200000-0000-0000-0000-000000000006']::uuid[], 'Oi')$$,
	'42501', null, 'Quem não é da mesa não pode ser destinatário');
select throws_ok($$select public.send_table_whisper('74230000-0000-0000-0000-000000000003',
	'74220000-0000-0000-0000-000000000001', null, array[]::uuid[], 'Oi')$$, '22023', null, 'Sem destinatário não envia');
select throws_ok($$select public.send_table_whisper('74230000-0000-0000-0000-000000000003',
	'74220000-0000-0000-0000-000000000001', null, null, 'Oi')$$, '22023', null, 'Destinatário nulo não envia');
select throws_ok($$select public.send_table_whisper('74230000-0000-0000-0000-000000000003',
	'74220000-0000-0000-0000-000000000001', null,
	array['74200000-0000-0000-0000-000000000002']::uuid[], 'Oi')$$, '22023', null, 'Sussurrar só para si não envia');
select is((select count(*) from public.vtt_rolls), 0::bigint, 'Falha nunca vira mensagem pública');
select throws_ok($$insert into public.vtt_whispers (campaign_id, session_id, author_id, recipient_ids, message, client_key)
	select campaign_id, session_id, author_id, recipient_ids, 'direto', gen_random_uuid() from public.vtt_whispers$$,
	'42501', null, 'O cliente não grava direto');
select throws_ok($$update public.vtt_whispers set recipient_ids = array[auth.uid()]$$, '42501', null, 'Nem altera destinatários');

set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000003';
select is((select message from public.vtt_whispers), 'A chave está comigo', 'O destinatário lê');

set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000004';
select is((select count(*) from public.vtt_whispers), 0::bigint, 'O terceiro não vê nem a contagem');
select is((select count(*) from public.vtt_whispers where id = (select id from sent)), 0::bigint, 'Nem conhecendo o id');
select isnt(public.send_table_whisper('74230000-0000-0000-0000-000000000001',
	'74220000-0000-0000-0000-000000000001', null,
	array['74200000-0000-0000-0000-000000000003']::uuid[], 'Outra'),
	(select id from sent), 'Conhecer a chave alheia não revela o sussurro');

set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000001';
select is((select count(*) from public.vtt_whispers), 0::bigint, 'O mestre não lê sussurro de que não participa');
set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000005';
select is((select count(*) from public.vtt_whispers), 0::bigint, 'O co-mestre também não');
set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000006';
select is((select count(*) from public.vtt_whispers), 0::bigint, 'Quem é de fora não lê');

-- Dois destinatários, com repetição e o próprio autor na lista.
set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000001';
select public.send_table_whisper('74230000-0000-0000-0000-000000000005',
	'74220000-0000-0000-0000-000000000001', null,
	array['74200000-0000-0000-0000-000000000004', '74200000-0000-0000-0000-000000000003',
		'74200000-0000-0000-0000-000000000003', '74200000-0000-0000-0000-000000000001']::uuid[], 'Vocês dois');
select is((select cardinality(recipient_ids) from public.vtt_whispers), 2, 'Destinatários sem repetição e sem o autor');
set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000004';
select ok(exists (select from public.vtt_whispers where message = 'Vocês dois'), 'O segundo destinatário lê');

-- Sair da mesa encerra a leitura.
reset role;
delete from public.memberships where user_id = '74200000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub = '74200000-0000-0000-0000-000000000003';
select is((select count(*) from public.vtt_whispers), 0::bigint, 'Ex-membro deixa de ler');

select ok(not has_table_privilege('anon', 'public.vtt_whispers', 'select'), 'Anônimo não lê');
select ok(not has_function_privilege('anon', 'public.send_table_whisper(uuid, uuid, uuid, uuid[], text, uuid)', 'execute'),
	'Anônimo não envia');

select * from finish();
rollback;
