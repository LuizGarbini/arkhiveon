begin;

insert into auth.users (id, email) values
	('50100000-0000-0000-0000-000000000001', 'mestre-mencoes@teste.local'),
	('50100000-0000-0000-0000-000000000002', 'jogador-mencoes@teste.local'),
	('50100000-0000-0000-0000-000000000003', 'forasteiro-mencoes@teste.local'),
	('50100000-0000-0000-0000-000000000004', 'outro-jogador-mencoes@teste.local');

insert into public.worlds (id, owner_user_id, name)
values ('50200000-0000-0000-0000-000000000001', '50100000-0000-0000-0000-000000000001', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name)
values ('50300000-0000-0000-0000-000000000001','50100000-0000-0000-0000-000000000001','50200000-0000-0000-0000-000000000001','Mesa');
insert into public.memberships (campaign_id, user_id, role) values
	('50300000-0000-0000-0000-000000000001','50100000-0000-0000-0000-000000000001','owner'),
	('50300000-0000-0000-0000-000000000001','50100000-0000-0000-0000-000000000002','viewer'),
	('50300000-0000-0000-0000-000000000001','50100000-0000-0000-0000-000000000004','viewer')
on conflict (campaign_id, user_id) do nothing;
insert into public.vtt_scenes (id, campaign_id, name, is_active)
values ('50400000-0000-0000-0000-000000000001','50300000-0000-0000-0000-000000000001','Cena',true);
insert into private.vtt_scene_interactives (scene_id, id, position, definition)
values ('50400000-0000-0000-0000-000000000001','50500000-0000-0000-0000-000000000001',0,
	'{"type":"clue","reveal":"Recado atual de [[character:dandi|Dandi]]"}');

do $$
declare
	owner_id uuid := '50100000-0000-0000-0000-000000000001';
	player_id uuid := '50100000-0000-0000-0000-000000000002';
	outsider_id uuid := '50100000-0000-0000-0000-000000000003';
	other_player_id uuid := '50100000-0000-0000-0000-000000000004';
	campaign_id uuid := '50300000-0000-0000-0000-000000000001';
	scene_id uuid := '50400000-0000-0000-0000-000000000001';
	card_id uuid := '50500000-0000-0000-0000-000000000001';
	found_body text;
begin
	if has_function_privilege('anon','public.get_vtt_mentioned_cards(uuid,text,text,uuid)','execute') then
		raise exception 'Leitura anônima permitida.';
	end if;
	perform set_config('role','authenticated',true);
	perform set_config('request.jwt.claim.sub',owner_id::text,true);
	select body into found_body from public.get_vtt_mentioned_cards(campaign_id,'character','dandi');
	if found_body is distinct from 'Recado atual de [[character:dandi|Dandi]]' then
		raise exception 'O mestre perdeu a referência da carta.';
	end if;
	perform set_config('request.jwt.claim.sub',player_id::text,true);
	if exists (select 1 from public.get_vtt_mentioned_cards(campaign_id,'character','dandi'))
		or exists (select 1 from public.get_vtt_mentioned_cards(campaign_id,p_card_id => card_id)) then
		raise exception 'A carta secreta vazou antes de ser descoberta.';
	end if;
	perform set_config('role','postgres',true);
	insert into private.vtt_scene_interactive_attempts (scene_id,interactive_id,subject,actor_id,result)
	values (scene_id,card_id,'token:original',player_id,'{"status":"success","reveal":"Recado encontrado de [[character:dandi|Dandi]]"}');
	perform set_config('role','authenticated',true);
	select body into found_body from public.get_vtt_mentioned_cards(campaign_id,p_card_id => card_id);
	if found_body is distinct from 'Recado encontrado de [[character:dandi|Dandi]]'
		or not exists (select 1 from public.get_vtt_mentioned_cards(campaign_id,'character','dandi')) then
		raise exception 'O jogador perdeu a referência ou leu uma versão alterada sem autorização.';
	end if;
	perform set_config('request.jwt.claim.sub',other_player_id::text,true);
	if exists (select 1 from public.get_vtt_mentioned_cards(campaign_id,p_card_id => card_id)) then
		raise exception 'O recibo de outro jogador revelou a carta.';
	end if;
	perform set_config('request.jwt.claim.sub',outsider_id::text,true);
	if exists (select 1 from public.get_vtt_mentioned_cards(campaign_id,p_card_id => card_id)) then
		raise exception 'Um visitante leu uma carta de outra campanha.';
	end if;
	perform set_config('role','postgres',true);
	update public.vtt_scenes scene set is_active = false where scene.id = scene_id;
	perform set_config('role','authenticated',true);
	perform set_config('request.jwt.claim.sub',player_id::text,true);
	if exists (select 1 from public.get_vtt_mentioned_cards(campaign_id,p_card_id => card_id)) then
		raise exception 'O jogador leu uma carta de uma cena indisponível.';
	end if;
end;
$$;

rollback;
