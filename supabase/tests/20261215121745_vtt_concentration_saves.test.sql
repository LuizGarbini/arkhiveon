-- Apenas no Supabase local. As operações passam pelas RPCs com o papel da mesa.
begin;
create extension if not exists pgtap with schema extensions;

do $$
declare
	gm constant uuid := '73100000-0000-0000-0000-000000000001';
	player constant uuid := '73100000-0000-0000-0000-000000000002';
	deputy constant uuid := '73100000-0000-0000-0000-000000000004';
	observer constant uuid := '73100000-0000-0000-0000-000000000003';
	world constant uuid := gen_random_uuid();
	campaign constant uuid := '73120000-0000-0000-0000-000000000001';
	scene constant uuid := '73130000-0000-0000-0000-000000000001';
	hall constant uuid := '73130000-0000-0000-0000-000000000002';
	sheet constant uuid := gen_random_uuid();
	mage constant uuid := '73140000-0000-0000-0000-000000000001';
	mirror constant uuid := gen_random_uuid();
	clone constant uuid := '73140000-0000-0000-0000-000000000002';
	secret constant uuid := gen_random_uuid();
	guard constant uuid := '73140000-0000-0000-0000-000000000003';
	wave constant uuid := '73150000-0000-0000-0000-000000000001';
begin
	insert into auth.users (id, email) values
		(gm, 'focus-owner@example.invalid'), (player, 'focus-player@example.invalid'),
		(observer, 'focus-other@example.invalid'), (deputy, 'focus-deputy@example.invalid');
	insert into public.worlds (id, owner_user_id, name) values (world, gm, 'Mundo');
	insert into public.campaigns (id, owner_id, world_id, name, member_limit) values (campaign, gm, world, 'Mesa', 10);
	insert into public.memberships (campaign_id, user_id, role) values
		(campaign, gm, 'owner'), (campaign, player, 'viewer'), (campaign, observer, 'viewer'), (campaign, deputy, 'editor')
		on conflict (campaign_id, user_id) do update set role = excluded.role;
	insert into public.vtt_second_gms (campaign_id) values (campaign);
	insert into public.vtt_scenes (id, campaign_id, name, is_active) values
		(scene, campaign, 'Cripta', true), (hall, campaign, 'Salão', false);
	insert into public.vtt_scene_passages (scene_id, destination_scene_id, label, x_ratio, y_ratio)
		values (scene, hall, 'Saída', 0.5, 0.5);
	insert into public.characters (id, campaign_id, name, user_id, created_by, system, data)
		values (sheet, campaign, 'Maga', player, player, 'dnd2024', '{"health":200,"healthMax":200,"tempHealth":5}');
	insert into public.vtt_tokens (id, scene_id, name, character_id, hp_current, hp_max, conditions, has_independent_sheet, is_hidden) values
		(mage, scene, 'Maga', sheet, 200, 200, '["concentracao","cego"]', false, false),
		(mirror, scene, 'Reflexo', sheet, 200, 200, '["concentracao"]', false, false),
		(clone, scene, 'Cópia', null, 200, 200, '["cego","concentracao"]', true, false),
		(secret, scene, 'Oculto', null, 200, 200, '["concentracao","chamas"]', false, true),
		(guard, scene, 'Guarda', null, 200, 200, '[]', false, false);
	update public.vtt_scenes set width = 1024, height = 1024, fog_enabled = false where id = scene;
	update public.vtt_tokens set x = 512, y = 512 where id = mage;
	insert into public.vtt_scene_discoveries (
		id, scene_id, x_ratio, y_ratio, kind, label, skill, difficulty, title, body, trap_consequence, trap_damage
	) values (
		'73160000-0000-0000-0000-000000000001', scene, 0.5, 0.5, 'trap', 'Runas', 'Percepção',
		13, 'Runas no piso', 'Há uma inscrição no piso.', 'A runa se acende.', 29
	);
	insert into public.vtt_token_sheets (token_id, scene_id, data)
		values (clone, scene, '{"name":"Cópia","system":"dnd5e"}');
	insert into public.vtt_save_requests (batch_id, scene_id, token_id, ability, dc, label, total)
		select wave, scene, id, 'dexterity', 15, 'Onda', case when id in (mirror, clone) then 16 else 8 end
		from public.vtt_tokens where scene_id = scene;
end;
$$;

set local role authenticated;
-- Reproduz um reenvio da confirmação após perder a resposta do servidor.
create function pg_temp.hit(target uuid, formula text default '1d2') returns integer
language plpgsql security invoker as $$
declare
	attack jsonb;
begin
	attack := public.roll_vtt_targeted_damage(
		'73120000-0000-0000-0000-000000000001', '73130000-0000-0000-0000-000000000001',
		'73140000-0000-0000-0000-000000000003', target, formula, 'Impacto', false);
	perform public.apply_vtt_targeted_damage((attack->>'id')::uuid);
	perform public.apply_vtt_targeted_damage((attack->>'id')::uuid);
	return (attack->>'total')::integer;
end;
$$;

select plan(46);
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000001';

select is(public.apply_vtt_save_area_damage('73130000-0000-0000-0000-000000000001',
	'73150000-0000-0000-0000-000000000001', 143, 'half'), 5, 'Onda resolvida nos cinco alvos');
select is(public.apply_vtt_save_area_damage('73130000-0000-0000-0000-000000000001',
	'73150000-0000-0000-0000-000000000001', 999, 'none'), 5, 'Reenvio preserva a resolução');

-- Guardamos os identificadores vistos pelo mestre para testar também a autorização de cada RPC.
create temp table first_wave on commit drop as
	select r.id, r.batch_id, r.ability, r.dc, r.concentration_damage, t.name
	from public.vtt_save_requests r join public.vtt_tokens t on t.id = r.token_id
	where r.concentration_damage is not null and not r.cancelled and r.total is null;
select is((select count(*) from first_wave), 3::bigint, 'Um teste por dano efetivo, sem duplicar ficha nem incluir quem não se concentra');
select ok(exists (select from first_wave where name = 'Maga' and concentration_damage = 143
	and ability = 'constitution' and dc = 30), 'D&D 2024 limita a CD a 30');
select ok(exists (select from first_wave where name = 'Cópia' and concentration_damage = 71
	and ability = 'constitution' and dc = 35), 'D&D 5e da cópia usa metade do dano reduzido, arredondada para baixo');
select ok(exists (select from first_wave where name = 'Oculto' and dc = 30), 'O mestre recebe o pedido do token oculto');
select is((select data->>'health' from public.characters where campaign_id = '73120000-0000-0000-0000-000000000001'), '62', 'A ficha perde os PV após absorção dos temporários');
select is((select hp_current from public.vtt_tokens where id = '73140000-0000-0000-0000-000000000002'), 129, 'Cópia recebe dano separado');

set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000003';
select is((select count(*) from public.vtt_save_requests where concentration_damage is not null), 0::bigint, 'Outro jogador não recebe os pedidos');
select throws_ok($$select public.answer_vtt_physical_save((select id from first_wave where name = 'Maga'), 30)$$,
	'42501', null, 'Outro jogador não responde com o ID alheio');

set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000002';
select is((select count(*) from public.vtt_save_requests where concentration_damage is not null), 1::bigint, 'Jogador vê apenas o teste de sua ficha');
select throws_ok($$select public.answer_vtt_physical_save((select id from first_wave where name = 'Oculto'), 1)$$,
	'42501', null, 'Conhecer o ID oculto não permite responder');
select throws_ok($$select public.answer_vtt_physical_save((select id from first_wave where name = 'Maga'), null)$$,
	'22023', null, 'Total físico obrigatório');
select throws_ok($$select public.answer_vtt_physical_save((select id from first_wave where name = 'Maga'), 1000001)$$,
	'22023', null, 'Total físico acima do limite');
select throws_ok($$select public.answer_vtt_physical_save((select id from first_wave where name = 'Maga'), -1000001)$$,
	'22023', null, 'Total físico abaixo do limite');
select is(public.answer_vtt_physical_save((select id from first_wave where name = 'Maga'), 30)->>'total', '30', 'Empate com a CD mantém a concentração');
select is(public.answer_vtt_physical_save((select id from first_wave where name = 'Maga'), 1)->>'total', '30', 'Reenvio não substitui o primeiro resultado');
select is(public.answer_vtt_save((select id from first_wave where name = 'Maga'), -100)->>'total', '30', 'Dado virtual também respeita resposta física anterior');
select ok(exists (select from public.vtt_save_requests where physical and total = 30 and roll_id is null)
	and (select conditions ? 'concentracao' from public.vtt_tokens where id = '73140000-0000-0000-0000-000000000001'), 'Dado físico não inventa rolagem');

set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000001';
select throws_ok($$select public.apply_vtt_save_area_damage('73130000-0000-0000-0000-000000000001',
	(select batch_id from first_wave where name = 'Maga'), 10, 'half')$$,
	'22023', null, 'Concentração nunca vira novo dano de área');
-- A função de editor por si só não libera os testes da camada do mestre.
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000004';
select throws_ok($$select public.set_vtt_second_gm('73120000-0000-0000-0000-000000000001', auth.uid())$$,
	'42501', null, 'O co-mestre não pode se promover');
select throws_ok($$select public.answer_vtt_physical_save((select id from first_wave where name = 'Oculto'), 30)$$,
	'42501', null, 'Antes da concessão, o co-mestre não responde pela criatura secreta');
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000001';
select public.set_vtt_second_gm('73120000-0000-0000-0000-000000000001', '73100000-0000-0000-0000-000000000004');
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000004';
select ok(exists (select from public.vtt_save_requests where id = (select id from first_wave where name = 'Oculto')),
	'O segundo mestre vê a concentração da criatura secreta');
select ok((public.answer_vtt_save((select id from first_wave where name = 'Oculto'), -100)->>'total')::int < 30,
	'Falha virtual da criatura oculta');
select ok(exists (select from public.vtt_save_requests r join public.vtt_rolls d on d.id = r.roll_id
	where r.id = (select id from first_wave where name = 'Oculto') and d.is_secret and not r.physical)
	and (select conditions = '["chamas"]'::jsonb from public.vtt_tokens where scene_id = '73130000-0000-0000-0000-000000000001' and name = 'Oculto'),
	'Rolagem secreta remove só Concentração');

set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000001';
select public.set_vtt_second_gm('73120000-0000-0000-0000-000000000001', null);
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000004';
select ok(not exists (select from public.vtt_save_requests where id = (select id from first_wave where name = 'Oculto')),
	'A revogação oculta o pedido anterior');
select throws_ok($$select public.answer_vtt_physical_save((select id from first_wave where name = 'Oculto'), 30)$$,
	'42501', null, 'Repetir a resposta não revela o resultado depois da revogação');
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000001';

-- Uma nova fonte de dano cria outro teste, mesmo se só gastar PV temporários.
update public.vtt_tokens set temp_hp = 3 where id = '73140000-0000-0000-0000-000000000002';
create temp table hits on commit drop as select
	pg_temp.hit('73140000-0000-0000-0000-000000000002') as clone_damage,
	pg_temp.hit('73140000-0000-0000-0000-000000000001') as mage_damage;
select is((select count(*) from public.vtt_save_requests where concentration_damage is not null
	and total is null and not cancelled), 3::bigint, 'Cada ataque soma um pedido mesmo com reenvio e outro teste pendente');
select ok(exists (select from public.vtt_save_requests r join public.vtt_tokens t on r.token_id = t.id
	cross join hits where t.name = 'Cópia' and t.hp_current = 129 and t.temp_hp = 3 - clone_damage
	and r.dc = 10 and r.concentration_damage = clone_damage), 'PV temporários absorvem o impacto e a CD mínima é 10');
select is((select (data->>'health')::integer from public.characters where campaign_id = '73120000-0000-0000-0000-000000000001'),
	(select 62 - mage_damage from hits), 'A ficha oficial recebeu só o golpe da Maga');
select public.request_vtt_saves('73130000-0000-0000-0000-000000000001', '73150000-0000-0000-0000-000000000002',
	array['73140000-0000-0000-0000-000000000002'::uuid], 'constitution', 10, 'Frio');
select is(public.answer_vtt_physical_save((select id from first_wave where name = 'Cópia'), -1)->>'total',
	'-1', 'Falha física aceita um total negativo');
select is((select conditions from public.vtt_tokens where id = '73140000-0000-0000-0000-000000000002'), '["cego"]'::jsonb,
	'Falha física retira apenas Concentração da cópia');
select ok(exists (select from public.vtt_save_requests where token_id = '73140000-0000-0000-0000-000000000002'
	and concentration_damage is not null and total is null and cancelled)
	and exists (select from public.vtt_save_requests where batch_id = '73150000-0000-0000-0000-000000000002'
	and not cancelled and total is null), 'Falha cancela só os testes de concentração pendentes do mesmo token');

set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000002';
create temp table previous_cast on commit drop as
	select id from public.vtt_save_requests where concentration_damage is not null and total is null and not cancelled;
select is((select count(*) from previous_cast), 1::bigint, 'O teste da Maga permanece pendente');
update public.vtt_tokens set conditions = '["cego"]' where id = '73140000-0000-0000-0000-000000000001';
select ok((select cancelled from public.vtt_save_requests where id = (select id from previous_cast)),
	'Jogador pode encerrar manualmente a concentração na própria ficha');
update public.vtt_tokens set conditions = '["cego","concentracao"]' where id = '73140000-0000-0000-0000-000000000001';
select throws_ok($$select public.answer_vtt_physical_save((select id from previous_cast), 1)$$,
	'22023', null, 'Resposta antiga não afeta nova concentração');

set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000001';
-- A salvaguarda comum aceita o dado físico e sua resolução continua independente.
update public.vtt_tokens set conditions = '["cego","concentracao"]' where id = '73140000-0000-0000-0000-000000000002';
select is(public.answer_vtt_physical_save((select id from public.vtt_save_requests
	where batch_id = '73150000-0000-0000-0000-000000000002'), 10)->>'total', '10', 'Resposta física em teste comum');
select is(public.apply_vtt_save_area_damage('73130000-0000-0000-0000-000000000001',
	'73150000-0000-0000-0000-000000000002', 100, 'none'), 1, 'Sucesso na área anula o dano');
select is((select count(*) from public.vtt_save_requests where concentration_damage is not null
	and not cancelled and total is null), 0::bigint, 'Zero de dano não gera um pedido');

do $$ begin perform pg_temp.hit('73140000-0000-0000-0000-000000000002'); end; $$;
do $$ begin perform pg_temp.hit('73140000-0000-0000-0000-000000000002', '1d2+150'); end; $$;
select ok((select hp_current = 0 and conditions = '["cego"]'::jsonb from public.vtt_tokens where id = '73140000-0000-0000-0000-000000000002')
	and not exists (select from public.vtt_save_requests where token_id = '73140000-0000-0000-0000-000000000002'
	and concentration_damage is not null and total is null and not cancelled), 'Ao chegar a zero PV, encerra concentração e cancela pendências');

-- A armadilha só causa dano no primeiro disparo, mesmo ao reenviar a tentativa.
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000002';
select ok((public.vtt_attempt_discovery('73130000-0000-0000-0000-000000000001',
	'73160000-0000-0000-0000-000000000001', '73140000-0000-0000-0000-000000000001', 8)
	->>'trap_damage_applied')::boolean, 'A armadilha causou dano à Maga');
select public.vtt_attempt_discovery('73130000-0000-0000-0000-000000000001',
	'73160000-0000-0000-0000-000000000001', '73140000-0000-0000-0000-000000000001', 8);
select is((select count(*) from public.vtt_save_requests where concentration_damage = 29 and dc = 14
	and total is null and not cancelled), 1::bigint, 'A armadilha gera um único teste com CD 14');
set local request.jwt.claim.sub = '73100000-0000-0000-0000-000000000001';
create temp table before_move on commit drop as
	select id from public.vtt_save_requests where token_id = '73140000-0000-0000-0000-000000000001'
	and concentration_damage is not null and total is null and not cancelled;
select is((select count(*) from before_move), 1::bigint, 'A Maga leva um pedido pendente até a passagem');
select is(public.vtt_publish_passage_party('73130000-0000-0000-0000-000000000001',
	'73130000-0000-0000-0000-000000000002', 0.5, 0.5,
	'[{"id":"73140000-0000-0000-0000-000000000001","x":75,"y":75}]'),
	'73130000-0000-0000-0000-000000000002'::uuid, 'A passagem move a Maga e publica o salão');
select is((select count(*) from public.vtt_save_requests where id = (select id from before_move)),
	0::bigint, 'A antiga cena não expõe mais o pedido depois da travessia');
-- A RLS exige o token na cena do pedido. Leia a linha original apenas para confirmar o cancelamento.
reset role;
select ok((select cancelled from public.vtt_save_requests where id = (select id from before_move)),
	'Após atravessar, a salvaguarda da cena anterior fica cancelada');

select * from finish();
rollback;
