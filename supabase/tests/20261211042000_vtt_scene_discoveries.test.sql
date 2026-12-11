-- Executar em Postgres local descartável após aplicar as migrações de pistas e névoa.
begin;

do $$
begin
	if exists (select 1 from public.campaigns) then
		raise exception 'Rode apenas num banco descartável sem campanhas.';
	end if;
end $$;

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-000000000201', 'gm-discovery@example.invalid'),
	('00000000-0000-0000-0000-000000000202', 'a-discovery@example.invalid'),
	('00000000-0000-0000-0000-000000000203', 'b-discovery@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('00000000-0000-0000-0000-000000000210', '00000000-0000-0000-0000-000000000201', 'Arquipélago');
insert into public.campaigns (id, owner_id, name, world_id, member_limit) values
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000201', 'Maré', '00000000-0000-0000-0000-000000000210', 20);
insert into public.memberships (campaign_id, user_id, role) values
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000201', 'owner'),
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000202', 'viewer'),
	('00000000-0000-0000-0000-000000000211', '00000000-0000-0000-0000-000000000203', 'viewer');
insert into public.vtt_scenes (id, campaign_id, name, width, height, grid_size, is_active, fog_enabled) values
	('00000000-0000-0000-0000-000000000212', '00000000-0000-0000-0000-000000000211', 'Cripta', 1000, 1000, 70, true, false);
insert into public.vtt_tokens (id, scene_id, x, y, controlled_by) values
	('00000000-0000-0000-0000-000000000221', '00000000-0000-0000-0000-000000000212', 210, 200, '["00000000-0000-0000-0000-000000000202"]'),
	('00000000-0000-0000-0000-000000000222', '00000000-0000-0000-0000-000000000212', 210, 200, '["00000000-0000-0000-0000-000000000203"]');
insert into public.vtt_walls (scene_id, x1, y1, x2, y2, kind, is_open) values
	('00000000-0000-0000-0000-000000000212', 230, 100, 230, 300, 'door', false);

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000201';
set local role authenticated;
insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body) values
	('00000000-0000-0000-0000-000000000230', '00000000-0000-0000-0000-000000000212', .25, .20, 'Baú', 'Investigação', 13, 'Bilhete', 'Segredo');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000202';
do $$
begin
	if exists (select 1 from public.vtt_scene_discoveries) then
		raise exception 'Ler a tabela das pistas expôs a carta.';
	end if;
	if public.vtt_discoveries_for_player('00000000-0000-0000-0000-000000000212', '00000000-0000-0000-0000-000000000221') <> '[]'::jsonb then
		raise exception 'A porta fechada não ocultou a pista.';
	end if;
	begin
		perform public.vtt_attempt_discovery('00000000-0000-0000-0000-000000000212', '00000000-0000-0000-0000-000000000230', '00000000-0000-0000-0000-000000000221', 20);
		raise exception 'O teste através da porta foi aceito.';
	exception when insufficient_privilege then null;
	end;
end $$;

reset role;
update public.vtt_walls set is_open = true where scene_id = '00000000-0000-0000-0000-000000000212';
set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	d constant uuid := '00000000-0000-0000-0000-000000000230';
	a constant uuid := '00000000-0000-0000-0000-000000000221';
	b constant uuid := '00000000-0000-0000-0000-000000000222';
	nearby jsonb;
	failed jsonb;
	again jsonb;
begin
	nearby := public.vtt_discoveries_for_player(s, a);
	if jsonb_array_length(nearby) <> 1 or nearby->0->>'body' is not null or nearby->0 ? 'difficulty' then
		raise exception 'A pista próxima precisa ocultar o texto e a CD.';
	end if;
	if public.vtt_discoveries_for_player(s, b) <> '[]'::jsonb then
		raise exception 'O personagem de outro jogador revelou a pista.';
	end if;
	failed := public.vtt_attempt_discovery(s, d, a, 10);
	again := public.vtt_attempt_discovery(s, d, a, 25);
	if (failed->>'found') is distinct from 'false'
		or (again->>'total') is distinct from '10'
		or public.vtt_discoveries_for_player(s, a) <> '[]'::jsonb then
		raise exception 'A tentativa falha pôde ser alterada ou continuou visível.';
	end if;
	perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000203', true);
	if (public.vtt_attempt_discovery(s, d, b, 14)->>'body') is distinct from 'Segredo' then
		raise exception 'A tentativa de outro jogador não revelou a carta.';
	end if;
	if (public.vtt_discoveries_for_player(s, null)->0->>'body') is distinct from 'Segredo' then
		raise exception 'A carta encontrada precisa permanecer disponível longe do baú.';
	end if;
end $$;
reset role;
update public.vtt_scenes
set fog_enabled = true
where id = '00000000-0000-0000-0000-000000000212';

insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body) values
	('00000000-0000-0000-0000-000000000231', '00000000-0000-0000-0000-000000000212', .25, .20, 'Caixa', 'Percepção', 13, 'Mapa', 'Segredo da caixa');

insert into public.vtt_fog_states (scene_id, revealed_paths) values (
	'00000000-0000-0000-0000-000000000212',
	'[
		{"type":"rect","mode":"reveal","x":180,"y":160,"width":125,"height":90},
		{"type":"brush","mode":"hide","brushRadius":15,"points":[{"x":240,"y":180},{"x":260,"y":220}]}
	]'::jsonb
);

set local role authenticated;
do $$
declare
	s constant uuid := '00000000-0000-0000-0000-000000000212';
	d constant uuid := '00000000-0000-0000-0000-000000000231';
	t constant uuid := '00000000-0000-0000-0000-000000000222';
	cards jsonb;
begin
	cards := public.vtt_discoveries_for_player(s, t);
	if jsonb_array_length(cards) <> 1 or cards->0->>'body' is distinct from 'Segredo'
		or cards->0->>'x_ratio' is not null then
		raise exception 'A névoa precisa ocultar pistas novas e posições, sem apagar a carta encontrada.';
	end if;
	begin
		perform public.vtt_attempt_discovery(s, d, t, 20);
		raise exception 'O teste através da névoa foi aceito.';
	exception when insufficient_privilege then null;
	end;
end $$;

reset role;
update public.vtt_fog_states
set revealed_paths = revealed_paths || '[{"type":"circle","mode":"reveal","x":250,"y":200,"radius":15}]'::jsonb
where scene_id = '00000000-0000-0000-0000-000000000212';

set local role authenticated;
do $$
begin
	if public.vtt_attempt_discovery(
		'00000000-0000-0000-0000-000000000212',
		'00000000-0000-0000-0000-000000000231',
		'00000000-0000-0000-0000-000000000222',
		20
	)->>'body' is distinct from 'Segredo da caixa' then
		raise exception 'A área reaberta pelo mestre não liberou a descoberta.';
	end if;
end $$;

rollback;
