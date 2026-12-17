-- Dano com 0 PV: ajuste, ataque, área, cópia entregue e desfazer. Só no Supabase local.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(27);

insert into auth.users (id, email) values
	('79000000-0000-0000-0000-000000000001', 'mestra@exemplo.test'),
	('79000000-0000-0000-0000-000000000002', 'odila@exemplo.test'),
	('79000000-0000-0000-0000-000000000003', 'bento@exemplo.test');
insert into public.worlds (id, owner_user_id, name) values
	('79100000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001',
	 '79100000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000001', 'owner'),
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000002', 'viewer'),
	('79200000-0000-0000-0000-000000000001', '79000000-0000-0000-0000-000000000003', 'viewer')
on conflict do nothing;
insert into public.characters (id, campaign_id, user_id, created_by, system, data) values
	('79300000-0000-0000-0000-000000000001', '79200000-0000-0000-0000-000000000001',
	 '79000000-0000-0000-0000-000000000002', '79000000-0000-0000-0000-000000000002', 'dnd5e',
	 '{"characterName":"Odila","health":24,"healthMax":24,"deathSaves":{"successes":1,"failures":0}}');
insert into public.vtt_scenes (id, campaign_id, name, is_active) values
	('79400000-0000-0000-0000-000000000001', '79200000-0000-0000-0000-000000000001', 'Cais', true);
insert into public.vtt_tokens (id, scene_id, character_id, name, hp_current, hp_max, temp_hp, controlled_by, has_independent_sheet) values
	('79500000-0000-0000-0000-000000000001', '79400000-0000-0000-0000-000000000001',
	 '79300000-0000-0000-0000-000000000001', 'Odila', null, null, 0, '[]', false),
	('79500000-0000-0000-0000-000000000002', '79400000-0000-0000-0000-000000000001',
	 null, 'Lobo', 20, 20, 3, '["79000000-0000-0000-0000-000000000003"]', false),
	('79500000-0000-0000-0000-000000000003', '79400000-0000-0000-0000-000000000001',
	 null, 'Cópia', 0, 20, 0, '["79000000-0000-0000-0000-000000000003"]', true);
insert into public.vtt_token_sheets (token_id, scene_id, data) values
	('79500000-0000-0000-0000-000000000003', '79400000-0000-0000-0000-000000000001',
	 '{"system":"dnd2024","deathSaves":{"successes":0,"failures":0}}');

create function pg_temp.entra(n int) returns void language sql as $$
	select set_config('request.jwt.claims',
		format('{"sub":"79000000-0000-0000-0000-00000000000%s","role":"authenticated"}', n), true)
$$;
create function pg_temp.ficha(p_delta int, p_id uuid default gen_random_uuid()) returns text language sql as $$
	select (r->>'current') || '/' || (r->>'max') || ' +' || (r->>'temp') from public.change_hp(
		p_id, p_delta, '79300000-0000-0000-0000-000000000001', '79500000-0000-0000-0000-000000000001') r
$$;
create function pg_temp.lobo(p_delta int) returns text language sql as $$
	select (r->>'current') || '/' || (r->>'max') || ' +' || (r->>'temp') from public.change_hp(
		gen_random_uuid(), p_delta, null, '79500000-0000-0000-0000-000000000002') r
$$;
create function pg_temp.morte() returns jsonb language sql as $$
	select data->'deathSaves' from public.characters where id = '79300000-0000-0000-0000-000000000001'
$$;
create function pg_temp.marca(p jsonb) returns void language sql as $$
	update public.characters set data = data || p where id = '79300000-0000-0000-0000-000000000001'
$$;
-- "successes/failures" da ficha ou da cópia.
create function pg_temp.marcas() returns text language sql as $$
	select (data #>> '{deathSaves,successes}') || '/' || (data #>> '{deathSaves,failures}')
	from public.characters where id = '79300000-0000-0000-0000-000000000001'
$$;
create function pg_temp.marcas_copia() returns text language sql as $$
	select (data #>> '{deathSaves,successes}') || '/' || (data #>> '{deathSaves,failures}')
	from public.vtt_token_sheets where token_id = '79500000-0000-0000-0000-000000000003'
$$;
create function pg_temp.caida(s int, f int, temp int default 0) returns void language sql as $$
	select pg_temp.marca(jsonb_build_object('health', 0, 'tempHealth', temp,
		'deathSaves', jsonb_build_object('successes', s, 'failures', f)))
$$;
create function pg_temp.golpe(p_alvo uuid, p_label text, p_secreto boolean default false) returns void
language plpgsql as $$
declare v jsonb;
begin
	v := public.roll_vtt_targeted_damage('79200000-0000-0000-0000-000000000001',
		'79400000-0000-0000-0000-000000000001', '79500000-0000-0000-0000-000000000002',
		p_alvo, '1d4', p_label, p_secreto);
	perform public.apply_vtt_targeted_damage((v->>'id')::uuid);
	perform public.apply_vtt_targeted_damage((v->>'id')::uuid);
end;
$$;
set local role authenticated;

select pg_temp.entra(1);
select pg_temp.ficha(-24);
select is(pg_temp.marcas(), '1/0', 'o golpe que derruba não marca falha');
select pg_temp.ficha(-5, '79600000-0000-0000-0000-000000000001');
select is(pg_temp.marcas(), '1/1', 'o seguinte marca uma');
select pg_temp.ficha(-5, '79600000-0000-0000-0000-000000000001');
select is(pg_temp.marcas(), '1/1', 'o mesmo pedido repetido não marca de novo');
select is(public.undo_hp_change('79600000-0000-0000-0000-000000000001') -> 'deathSaves',
	'{"successes":1,"failures":0}'::jsonb, 'desfazer devolve as marcas');
select is(pg_temp.marcas(), '1/0', 'na ficha também');
select is(public.change_hp('79600000-0000-0000-0000-000000000002', -5, '79300000-0000-0000-0000-000000000001') -> 'deathSaves',
	'{"successes":1,"failures":1}'::jsonb, 'a resposta leva as marcas novas');
select pg_temp.caida(2, 1);
select throws_ok($$ select public.undo_hp_change('79600000-0000-0000-0000-000000000002') $$,
	'23514', null, 'com um teste rolado depois, não desfaz');
select pg_temp.caida(0, 1, 5);
select pg_temp.ficha(-5);
select is(pg_temp.marcas(), '0/1', 'a temporária que absorve tudo protege');
select pg_temp.caida(0, 1, 5);
select pg_temp.ficha(-6);
select is(pg_temp.marcas(), '0/2', 'o que passa dela marca');
select pg_temp.caida(3, 2);
select pg_temp.ficha(-1);
select is(pg_temp.marcas(), '0/1', 'quem estava estável volta a testar');
select pg_temp.caida(1, 0);
select pg_temp.ficha(-24);
select is(pg_temp.marcas(), '1/3', 'dano igual ao PV máximo são três falhas');
select pg_temp.ficha(-1);
select is(pg_temp.marcas(), '1/3', 'e não passa de três');
select pg_temp.ficha(4, '79600000-0000-0000-0000-000000000003');
select is(pg_temp.marcas(), '0/0', 'a cura zera');
select public.undo_hp_change('79600000-0000-0000-0000-000000000003');
select is(pg_temp.marcas(), '1/3', 'desfazer a cura devolve as marcas');

select pg_temp.caida(0, 0);
select pg_temp.golpe('79500000-0000-0000-0000-000000000001', 'Mordida · Dano');
select is(pg_temp.marcas(), '0/1', 'ataque confirmado marca uma vez, mesmo reenviado');
select pg_temp.caida(0, 0);
select pg_temp.golpe('79500000-0000-0000-0000-000000000001', 'Mordida (crítico) · Dano');
select is(pg_temp.marcas(), '0/2', 'crítico marca duas');
select pg_temp.caida(0, 0);
select pg_temp.golpe('79500000-0000-0000-0000-000000000001', 'Mordida (crítico) · Dano', true);
select is(pg_temp.marcas(), '0/2', 'também na rolagem secreta');

select pg_temp.golpe('79500000-0000-0000-0000-000000000003', 'Mordida · Dano');
select is(pg_temp.marcas_copia(), '0/1', 'a cópia entregue a um jogador também marca');
select public.change_hp('79600000-0000-0000-0000-000000000004', -2, null, '79500000-0000-0000-0000-000000000003');
select is(pg_temp.marcas_copia(), '0/2', 'e pelo ajuste de PV');
select public.undo_hp_change('79600000-0000-0000-0000-000000000004');
select is(pg_temp.marcas_copia(), '0/1', 'que desfaz');
update public.vtt_tokens set controlled_by = '[]' where id = '79500000-0000-0000-0000-000000000003';
select public.change_hp(gen_random_uuid(), -2, null, '79500000-0000-0000-0000-000000000003');
select pg_temp.golpe('79500000-0000-0000-0000-000000000003', 'Mordida · Dano');
select is(pg_temp.marcas_copia(), '0/1', 'a criatura do mestre não marca');

reset role;
select pg_temp.caida(0, 0);
insert into public.vtt_save_requests (batch_id, scene_id, token_id, ability, dc, label, total) values
	('79700000-0000-0000-0000-000000000001', '79400000-0000-0000-0000-000000000001',
	 '79500000-0000-0000-0000-000000000001', 'dexterity', 15, 'Bola de Fogo', 8);
set local role authenticated;
select pg_temp.entra(1);
select public.apply_vtt_save_area_damage('79400000-0000-0000-0000-000000000001', '79700000-0000-0000-0000-000000000001', 10, 'half');
select is(pg_temp.marcas(), '0/1', 'magia em área marca');
reset role;
update public.characters set system = 'ordem' where id = '79300000-0000-0000-0000-000000000001';
select pg_temp.caida(0, 0);
set local role authenticated;
select pg_temp.ficha(-3);
select is(pg_temp.marcas(), '0/0', 'fora de D&D nada muda');
reset role;
update public.characters set system = 'dnd2024', data = data - 'deathSaves' where id = '79300000-0000-0000-0000-000000000001';
set local role authenticated;
select pg_temp.ficha(-3);
select is(pg_temp.marcas(), '0/1', 'ficha sem marcas começa do zero');
update public.characters set data = data - 'healthMax' - 'deathSaves' where id = '79300000-0000-0000-0000-000000000001';
select pg_temp.ficha(-3);
select is(pg_temp.marcas(), null, 'ficha sem PV cadastrado não ganha falha');
reset role;
select ok(not has_function_privilege('authenticated', 'private.apply_vtt_token_damage(public.vtt_tokens, uuid, integer, boolean)', 'execute'), 'a mesa não chama o dano direto');
select ok(not has_function_privilege('authenticated', 'private.death_saves_after_damage(text, jsonb, numeric, numeric, numeric, boolean)', 'execute'), 'nem a conta');
select * from finish();
rollback;
