-- Troca de jogador, encerramento único e PV de quem saiu. Só em Postgres local.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(39);

insert into auth.users (id, email) values
	('79000000-0000-0000-0000-000000000001', 'mestra79@exemplo.test'),
	('79000000-0000-0000-0000-000000000002', 'odila79@exemplo.test'),
	('79000000-0000-0000-0000-000000000003', 'bento79@exemplo.test'),
	('79000000-0000-0000-0000-000000000004', 'fora79@exemplo.test'),
	('79000000-0000-0000-0000-000000000005', 'comestre79@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('79100000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001',
	 '79100000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001', 'owner'),
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000002', 'viewer'),
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000003', 'viewer'),
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000005', 'editor')
on conflict do nothing;
insert into public.characters (id, campaign_id, user_id, created_by, system, data) values
	('79300000-0000-0000-0000-000000000001', '79200000-0000-0000-0000-000000000001',
	 '79000000-0000-0000-0000-000000000003', '79000000-0000-0000-0000-000000000003', 'dnd5e',
	 '{"characterName":"Bento Sal","health":24,"healthMax":24,"xp":100}');
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('79400000-0000-0000-0000-000000000001', '79200000-0000-0000-0000-000000000001', 'Cais', true);
insert into public.vtt_tokens (id, scene_id, character_id, name, controlled_by, placed_by) values
	('79500000-0000-0000-0000-000000000001', '79400000-0000-0000-0000-000000000001',
	 '79300000-0000-0000-0000-000000000001', 'Bento Sal',
	 '["79000000-0000-0000-0000-000000000003","79000000-0000-0000-0000-000000000005"]',
	 '79000000-0000-0000-0000-000000000003'),
	('79500000-0000-0000-0000-000000000002', '79400000-0000-0000-0000-000000000001',
	 null, 'Outra peça', '["79000000-0000-0000-0000-000000000003"]', '79000000-0000-0000-0000-000000000003');

create function pg_temp.entra(n int) returns void language sql as $$
	select set_config('request.jwt.claims',
		format('{"sub":"79000000-0000-0000-0000-00000000000%s","role":"authenticated"}', n), true)
$$;
create function pg_temp.troca(n int) returns uuid language sql as $$
	select public.assign_character_player('79300000-0000-0000-0000-000000000001',
		('79000000-0000-0000-0000-00000000000' || n)::uuid)
$$;
create function pg_temp.move(p_x int) returns int language plpgsql as $$
declare v int;
begin
	update public.vtt_tokens set x = p_x where id = '79500000-0000-0000-0000-000000000001';
	get diagnostics v = row_count;
	return v;
end $$;
create function pg_temp.ficha() returns public.characters language sql as $$
	select * from public.characters where id = '79300000-0000-0000-0000-000000000001'
$$;
create function pg_temp.encerra(p_id uuid, p_session jsonb) returns jsonb language sql as $$
	select public.close_campaign_session(p_id, '79200000-0000-0000-0000-000000000001',
		'{"title":"O farol"}'::jsonb || p_session,
		'[{"characterId":"79300000-0000-0000-0000-000000000001","xp":50}]', '[]')
$$;
create function pg_temp.chat() returns jsonb language sql as $$
	select jsonb_build_object('feedSessionId', current_feed_session_id)
	from public.campaigns where id = '79200000-0000-0000-0000-000000000001'
$$;
set local role authenticated;

-- Troca de jogador
select pg_temp.entra(3);
select is(pg_temp.move(10), 1, 'Bento move a própria peça');
select throws_ok('select pg_temp.troca(3)', '42501', null, 'jogador não troca quem joga');
select pg_temp.entra(5);
select throws_ok('select pg_temp.troca(2)', '42501', null, 'co-mestre não troca quem joga');
select pg_temp.entra(4);
select throws_ok('select pg_temp.troca(4)', '42501', null, 'quem é de fora não troca');
select pg_temp.entra(1);
select throws_ok('select pg_temp.troca(4)', 'PT409', null, 'não entrega a quem não está na campanha');
select is((pg_temp.ficha()).created_by, '79000000-0000-0000-0000-000000000003'::uuid, 'e a ficha fica com Bento');
select is(pg_temp.troca(2), '79000000-0000-0000-0000-000000000002'::uuid, 'a mestra entrega a Odila');
select is((pg_temp.ficha()).created_by, '79000000-0000-0000-0000-000000000002'::uuid, 'a ficha é de Odila');
select is((pg_temp.ficha()).user_id, '79000000-0000-0000-0000-000000000001'::uuid, 'e a conta da ficha é a da mestra');
select is((select controlled_by from public.vtt_tokens where id = '79500000-0000-0000-0000-000000000001'),
	'["79000000-0000-0000-0000-000000000005"]'::jsonb, 'Bento sai da peça e o co-mestre continua');
select is((select placed_by from public.vtt_tokens where id = '79500000-0000-0000-0000-000000000001'),
	'79000000-0000-0000-0000-000000000002'::uuid, 'e não pode mais tirá-la da mesa');
select is((select controlled_by from public.vtt_tokens where id = '79500000-0000-0000-0000-000000000002'),
	'["79000000-0000-0000-0000-000000000003"]'::jsonb, 'as outras peças dele ficam como estavam');
select pg_temp.entra(3);
select is(pg_temp.move(20), 0, 'Bento não move mais');
select throws_ok($$ select public.change_hp(gen_random_uuid(), -1, '79300000-0000-0000-0000-000000000001') $$,
	'42501', null, 'nem muda os PV');
delete from public.vtt_tokens where id = '79500000-0000-0000-0000-000000000001';
select pg_temp.entra(2);
select is(pg_temp.move(30), 1, 'Odila move, e a peça continua na mesa');
select pg_temp.entra(1);
select is(public.assign_character_player('79300000-0000-0000-0000-000000000001'),
	'79000000-0000-0000-0000-000000000001'::uuid, 'a ficha volta para a mestra');
select pg_temp.entra(2);
select is(pg_temp.move(40), 0, 'Odila não move mais');
select pg_temp.entra(1);
select pg_temp.troca(3);
select ok(not has_function_privilege('anon', 'public.assign_character_player(uuid,uuid)', 'execute'), 'anon não chama a troca');

-- Encerrar uma vez só
select set_config('t.vazio', pg_temp.chat()::text, true);
select is(current_setting('t.vazio')::jsonb, '{"feedSessionId":null}'::jsonb, 'a mesa começa sem chat');
select public.start_feed_session('79200000-0000-0000-0000-000000000001');
select set_config('t.um', pg_temp.chat()::text, true);
select is(pg_temp.encerra('79600000-0000-0000-0000-000000000001', current_setting('t.vazio')::jsonb) ->> 'number', '1',
	'chat que começou depois de abrir a tela não impede');
select throws_ok($$ select pg_temp.encerra(gen_random_uuid(), current_setting('t.vazio')::jsonb) $$,
	'PT409', 'Esta sessão já foi encerrada.', 'outra aba que também não via chat é recusada');
select throws_ok($$ select pg_temp.encerra(gen_random_uuid(), current_setting('t.um')::jsonb) $$,
	'PT409', 'Esta sessão já foi encerrada.', 'a segunda aba é recusada');
select is(pg_temp.encerra('79600000-0000-0000-0000-000000000001', current_setting('t.um')::jsonb) ->> 'repeated', 'true',
	'repetir o mesmo envio devolve o que foi gravado');
select is((pg_temp.ficha()).data ->> 'xp', '150', 'o XP entrou uma vez');
select is((select count(*)::int from public.sessions where campaign_id = '79200000-0000-0000-0000-000000000001'), 1, 'uma crônica');
select set_config('t.dois', pg_temp.chat()::text, true);
select public.start_feed_session('79200000-0000-0000-0000-000000000001');
select throws_like($$ select pg_temp.encerra(gen_random_uuid(), current_setting('t.dois')::jsonb) $$,
	'O chat da mesa recomeçou%', 'chat limpo sem crônica pede conferência');
select is(pg_temp.encerra('79600000-0000-0000-0000-000000000002', pg_temp.chat()) ->> 'number', '2', 'a próxima sessão encerra');
select is(pg_temp.encerra('79600000-0000-0000-0000-000000000003', '{}') ->> 'number', '3', 'o site antigo continua encerrando');
select is((pg_temp.ficha()).data ->> 'xp', '250', 'cada sessão soma o seu XP');

-- PV de quem saiu
select pg_temp.entra(3);
select is(public.change_hp(gen_random_uuid(), -4, '79300000-0000-0000-0000-000000000001') ->> 'current', '20', 'Bento, na mesa, perde 4');
select is(public.set_character_hp('79300000-0000-0000-0000-000000000001', 18) ->> 'health', '18', 'e define 18');
reset role;
create function pg_temp.municao() returns text language sql as $$
	select public._ammo_assert_sheet_access(auth.uid(), auth.uid(), auth.uid(), '79200000-0000-0000-0000-000000000001', false)
$$;
select is(pg_temp.municao(), 'sheet_owner', 'e gasta a própria munição');
delete from public.memberships where user_id = '79000000-0000-0000-0000-000000000003';
select throws_ok('select pg_temp.municao()', '42501', null, 'removido, não gasta munição');
set local role authenticated;
select throws_ok($$ select public.change_hp(gen_random_uuid(), -4, '79300000-0000-0000-0000-000000000001') $$,
	'42501', null, 'não fere mais a ficha');
select throws_ok($$ select public.set_character_hp('79300000-0000-0000-0000-000000000001', 1) $$,
	'42501', null, 'nem define os PV');
select pg_temp.entra(1);
select is((pg_temp.ficha()).data ->> 'health', '18', 'os PV ficaram onde estavam');
select is(public.set_character_hp('79300000-0000-0000-0000-000000000001', 30, 30) ->> 'healthMax', '30', 'a mestra ainda define o máximo');
select is(public.change_hp(gen_random_uuid(), -4, '79300000-0000-0000-0000-000000000001') ->> 'current', '26', 'e ainda fere');
select ok(not has_function_privilege('anon', 'public.change_hp(uuid,integer,uuid,uuid)', 'execute')
	and not has_function_privilege('anon', 'public.set_character_hp(uuid,integer,integer)', 'execute')
	and not has_function_privilege('anon', 'public.close_campaign_session(uuid,uuid,jsonb,jsonb,jsonb)', 'execute'), 'anon continua de fora');

select * from finish();
rollback;
