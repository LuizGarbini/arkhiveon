begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

insert into auth.users (id, email) values
	('76000000-0000-0000-0000-000000000001', 'mestra@exemplo.test'),
	('76000000-0000-0000-0000-000000000002', 'jogador@exemplo.test'),
	('76000000-0000-0000-0000-000000000003', 'comestre@exemplo.test'),
	('76000000-0000-0000-0000-000000000004', 'outra-mestra@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('76100000-0000-0000-0000-000000000001', '76000000-0000-0000-0000-000000000001', 'Costa'),
	('76100000-0000-0000-0000-000000000002', '76000000-0000-0000-0000-000000000004', 'Serra');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('76200000-0000-0000-0000-000000000001', '76000000-0000-0000-0000-000000000001',
	 '76100000-0000-0000-0000-000000000001', 'Mesa', 10),
	('76200000-0000-0000-0000-000000000002', '76000000-0000-0000-0000-000000000004',
	 '76100000-0000-0000-0000-000000000002', 'Outra', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('76200000-0000-0000-0000-000000000001', '76000000-0000-0000-0000-000000000001', 'owner'),
	('76200000-0000-0000-0000-000000000001', '76000000-0000-0000-0000-000000000002', 'viewer'),
	('76200000-0000-0000-0000-000000000001', '76000000-0000-0000-0000-000000000003', 'editor'),
	('76200000-0000-0000-0000-000000000002', '76000000-0000-0000-0000-000000000004', 'owner')
on conflict do nothing;

create function pg_temp.entra(n int) returns void language sql as $$
	select set_config('request.jwt.claims',
		format('{"sub":"76000000-0000-0000-0000-00000000000%s","role":"authenticated"}', n), true)
$$;
create function pg_temp.nota() returns text language sql as $$
	select notes from public.session_dm_notes where session_id = '76300000-0000-0000-0000-000000000001'
$$;
create function pg_temp.salva(p jsonb) returns void language sql as $$
	update public.sessions set data = '{"title":"Cais"}'::jsonb || p
	where id = '76300000-0000-0000-0000-000000000001'
$$;
set local role authenticated;

select pg_temp.entra(1);
select lives_ok($$
	insert into public.sessions (id, campaign_id, title, data) values
	('76300000-0000-0000-0000-000000000001', '76200000-0000-0000-0000-000000000001',
	 'Cais', '{"title":"Cais","dmNotes":"Irene é a traidora"}')
$$, 'o site antigo cria a sessão com a nota dentro');
select is(pg_temp.nota(), 'Irene é a traidora', 'a mestra lê a nota');
select is((select data from public.sessions where id = '76300000-0000-0000-0000-000000000001'),
	'{"title":"Cais"}'::jsonb, 'a linha que todos leem fica sem a nota');
select throws_ok($$ update public.session_dm_notes set notes = 'x' $$, '42501', null,
	'ninguém escreve direto na tabela');

select pg_temp.entra(3);
select is(pg_temp.nota(), 'Irene é a traidora', 'o co-mestre lê');
select pg_temp.entra(2);
select is_empty($$ select * from public.session_dm_notes $$, 'o jogador não recebe nenhuma nota');
select is((select count(*)::int from public.sessions), 1, 'mas continua lendo a sessão');
select pg_temp.salva('{"dmNotes":"apagada","dmNotesChanged":true}');

select pg_temp.entra(1);
select is(pg_temp.nota(), 'Irene é a traidora', 'a gravação do jogador não muda a nota');
select pg_temp.salva('{"dmNotes":""}');
select is(pg_temp.nota(), 'Irene é a traidora', 'vazio vindo do site antigo não apaga');
select pg_temp.salva('{"dmNotes":"O farol cai"}');
select is(pg_temp.nota(), E'Irene é a traidora\n\nO farol cai', 'texto novo do site antigo entra depois');
select pg_temp.salva('{"dmNotes":"O farol cai"}');
select is(pg_temp.nota(), E'Irene é a traidora\n\nO farol cai', 'salvar de novo não repete');
select pg_temp.salva('{"dmNotes":"velha","dmNotesChanged":false}');
select is(pg_temp.nota(), E'Irene é a traidora\n\nO farol cai', 'edição de outro campo não mexe na nota');
select pg_temp.salva('{"dmNotes":"Só o farol","dmNotesChanged":true}');
select is(pg_temp.nota(), 'Só o farol', 'o site novo troca o texto');

-- A outra mestra conhece o id da sessão, mas não alcança a nota.
select pg_temp.entra(4);
insert into public.sessions (id, campaign_id, title, data) values
	('76300000-0000-0000-0000-000000000001', '76200000-0000-0000-0000-000000000002',
	 'Falsa', '{"dmNotes":"invadida","dmNotesChanged":true}') on conflict do nothing;
select is_empty($$ select * from public.session_dm_notes $$, 'outra campanha não lê');
select pg_temp.entra(1);
select is(pg_temp.nota(), 'Só o farol', 'nem troca a nota por um id repetido');

select pg_temp.salva('{"dmNotes":"","dmNotesChanged":true}');
select is(pg_temp.nota(), null, 'o site novo apaga de propósito');
select pg_temp.salva('{"dmNotes":"fim"}');
delete from public.sessions where id = '76300000-0000-0000-0000-000000000001';
set constraints all immediate;
reset role;
select is_empty($$ select 1 from public.session_dm_notes where session_id = '76300000-0000-0000-0000-000000000001' $$,
	'a nota sai com a sessão');
select is_empty($$ select 1 from pg_publication_tables where tablename = 'session_dm_notes' $$,
	'a tabela não vai para o Realtime');
select ok(not has_function_privilege('authenticated', 'public.move_session_dm_notes()', 'execute'),
	'a função não é exposta');
select * from finish();
rollback;
