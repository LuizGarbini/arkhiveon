-- Herói pronto: quem pega, quem não pega e o que muda. Só no Supabase local.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

insert into auth.users (id, email) values
	('81000000-0000-0000-0000-000000000001', 'mestra@exemplo.test'),
	('81000000-0000-0000-0000-000000000002', 'odila@exemplo.test'),
	('81000000-0000-0000-0000-000000000003', 'bento@exemplo.test'),
	('81000000-0000-0000-0000-000000000004', 'fora@exemplo.test'),
	('81000000-0000-0000-0000-000000000005', 'comestre@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('81100000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('81200000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001',
	 '81100000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('81200000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'owner'),
	('81200000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000002', 'viewer'),
	('81200000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000003', 'viewer'),
	('81200000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000005', 'editor')
on conflict do nothing;
-- 1 e 2 com vaga aberta; 3 é do mestre, sem vaga.
insert into public.characters (id, campaign_id, user_id, created_by, system, data) values
	('81300000-0000-0000-0000-000000000001', '81200000-0000-0000-0000-000000000001',
	 '81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'dnd5e',
	 '{"characterName":"Marta","seat":"open","share":"table"}'),
	('81300000-0000-0000-0000-000000000002', '81200000-0000-0000-0000-000000000001',
	 '81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'dnd5e',
	 '{"characterName":"Lia","seat":"open","share":"table"}'),
	('81300000-0000-0000-0000-000000000003', '81200000-0000-0000-0000-000000000001',
	 '81000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'dnd5e',
	 '{"characterName":"Vilão"}');
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('81400000-0000-0000-0000-000000000001', '81200000-0000-0000-0000-000000000001', 'Cais', true);
insert into public.vtt_tokens (id, scene_id, character_id, name, controlled_by, placed_by) values
	('81500000-0000-0000-0000-000000000001', '81400000-0000-0000-0000-000000000001',
	 '81300000-0000-0000-0000-000000000001', 'Marta',
	 '["81000000-0000-0000-0000-000000000001","81000000-0000-0000-0000-000000000003"]',
	 '81000000-0000-0000-0000-000000000001');

create function pg_temp.entra(n int) returns void language sql as $$
	select set_config('request.jwt.claims',
		format('{"sub":"81000000-0000-0000-0000-00000000000%s","role":"authenticated"}', n), true)
$$;
create function pg_temp.dono(p uuid) returns text language sql as $$
	select right(created_by::text, 1) from public.characters where id = p
$$;

set local role authenticated;

select pg_temp.entra(4);
select throws_ok($$ select public.claim_open_seat('81300000-0000-0000-0000-000000000001') $$,
	'42501', null, 'quem não está na campanha não pega');
select pg_temp.entra(1);
select throws_ok($$ select public.claim_open_seat('81300000-0000-0000-0000-000000000001') $$,
	'42501', null, 'a mestra não pega o próprio herói');

select pg_temp.entra(2);
select is(public.claim_open_seat('81300000-0000-0000-0000-000000000001'),
	'81000000-0000-0000-0000-000000000002'::uuid, 'Odila pega a Marta');
reset role;
select is(pg_temp.dono('81300000-0000-0000-0000-000000000001'), '2', 'a ficha passa a ser dela');
select ok(not (select data ? 'seat' from public.characters where id = '81300000-0000-0000-0000-000000000001'),
	'a vaga fecha');
select is((select user_id from public.characters where id = '81300000-0000-0000-0000-000000000001'),
	'81000000-0000-0000-0000-000000000001'::uuid, 'a campanha continua da mestra');
select is((select controlled_by from public.vtt_tokens where id = '81500000-0000-0000-0000-000000000001'),
	'["81000000-0000-0000-0000-000000000001"]'::jsonb, 'quem movia a peça sem ser da equipe sai');
select is((select data ->> 'characterName' from public.characters where id = '81300000-0000-0000-0000-000000000001'),
	'Marta', 'o resto da ficha fica igual');
set local role authenticated;

select pg_temp.entra(3);
select throws_ok($$ select public.claim_open_seat('81300000-0000-0000-0000-000000000001') $$,
	'PT409', 'Outra pessoa já escolheu este herói.', 'o segundo a chegar não leva');
select pg_temp.entra(2);
select throws_ok($$ select public.claim_open_seat('81300000-0000-0000-0000-000000000002') $$,
	'PT409', 'Você já tem um herói nesta mesa.', 'um herói por jogador');
select pg_temp.entra(3);
select throws_ok($$ select public.claim_open_seat('81300000-0000-0000-0000-000000000003') $$,
	'PT409', null, 'ficha sem vaga não se pega');
select is(public.claim_open_seat('81300000-0000-0000-0000-000000000002'),
	'81000000-0000-0000-0000-000000000003'::uuid, 'Bento pega a Lia');
select pg_temp.entra(5);
reset role;
update public.characters set data = data || '{"seat":"open"}', created_by = '81000000-0000-0000-0000-000000000001'
where id = '81300000-0000-0000-0000-000000000003';
set local role authenticated;
select is(public.claim_open_seat('81300000-0000-0000-0000-000000000003'),
	'81000000-0000-0000-0000-000000000005'::uuid, 'co-mestre também pode jogar com um herói');

reset role;
select ok(not has_function_privilege('anon', 'public.claim_open_seat(uuid)', 'execute'), 'sem conta, nada');
select ok(has_function_privilege('authenticated', 'public.claim_open_seat(uuid)', 'execute'), 'com conta, pode pedir');
select * from finish();
rollback;
