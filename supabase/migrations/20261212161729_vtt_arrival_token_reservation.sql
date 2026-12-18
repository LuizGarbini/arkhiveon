-- As chamadas existentes podem omitir a lista de casas de chegada.
drop function public.vtt_place_token(uuid, uuid, uuid, double precision, double precision);

create or replace function public.vtt_place_token(
	p_scene_id uuid,
	p_character_id uuid default null,
	p_npc_id uuid default null,
	p_x double precision default 0,
	p_y double precision default 0,
	p_landing jsonb default null
)
returns public.vtt_tokens
language plpgsql
security definer
set search_path = ''
as $function$
declare
	v_uid uuid := auth.uid();
	v_scene public.vtt_scenes%rowtype;
	v_world_id uuid;
	v_role text;
	v_name text;
	v_avatar text;
	v_hp_current integer;
	v_hp_max integer;
	v_data jsonb;
	v_system text;
	v_row public.vtt_tokens%rowtype;
	v_cell double precision;
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para colocar tokens.' using errcode = '42501';
	end if;
	if (p_character_id is null) = (p_npc_id is null) then
		raise exception 'Escolha uma ficha ou um NPC.' using errcode = '22023';
	end if;

	select s.* into v_scene from public.vtt_scenes s where s.id = p_scene_id for share;
	if not found then
		raise exception 'Cena não encontrada.' using errcode = '42501';
	end if;

	select m.role into v_role
	from public.memberships m
	where m.campaign_id = v_scene.campaign_id and m.user_id = v_uid
	limit 1;
	if v_role is null then
		raise exception 'Você não participa desta campanha.' using errcode = '42501';
	end if;
	if not v_scene.is_active then
		raise exception 'Só dá para colocar tokens na cena publicada.' using errcode = '42501';
	end if;

	-- NaN é maior que qualquer número no Postgres, então cai no teto da cena.
	if p_x is null or p_y is null
		or p_x < 0 or p_y < 0 or p_x > v_scene.width * v_scene.map_scale or p_y > v_scene.height * v_scene.map_scale
	then
		raise exception 'Posição fora da cena.' using errcode = '22023';
	end if;

	if p_character_id is not null then
		select ch.data, ch.system into v_data, v_system
		from public.characters ch
		where ch.id = p_character_id and ch.campaign_id = v_scene.campaign_id;
		if not found or not private.vtt_can_read_character(p_character_id) then
			raise exception 'Ficha indisponível.' using errcode = '42501';
		end if;
		select coalesce(nullif(btrim(v_data ->> 'characterName'), ''), nullif(btrim(ch.name), ''), 'Token')
		into v_name
		from public.characters ch where ch.id = p_character_id;
		-- PV: a ficha manda, exceto nos sistemas em que o token guarda o PV
		-- (mesma regra de characterSheetOwnsHp no cliente).
		if v_system = 'ordem' then
			v_hp_current := case when (v_data ->> 'health') ~ '^-?\d{1,9}$' then (v_data ->> 'health')::integer end;
			v_hp_max := case when (v_data ->> 'healthMax') ~ '^-?\d{1,9}$' then (v_data ->> 'healthMax')::integer end;
		end if;
	else
		select n.data into v_data
		from public.npcs n
		join public.campaigns c on c.world_id = n.world_id
		where n.id = p_npc_id and c.id = v_scene.campaign_id;
		if not found or not private.vtt_can_read_npc(p_npc_id) then
			raise exception 'NPC indisponível.' using errcode = '42501';
		end if;
		select coalesce(nullif(btrim(n.name), ''), 'Token') into v_name
		from public.npcs n where n.id = p_npc_id;
	end if;

	-- Imagem: só a URL direta da origem. Imagem de acervo (imageAssetId) tem
	-- visibilidade própria; o cliente resolve na hora de desenhar.
	v_avatar := case
		when nullif(v_data ->> 'imageAssetId', '') is not null then null
		else nullif(btrim(v_data ->> 'imageUrl'), '')
	end;

	-- Somente o fluxo de chegada envia alternativas. Pedidos antigos
	-- continuam aceitando a posição explícita, inclusive sobreposições intencionais.
	if p_landing is not null then
		if jsonb_typeof(p_landing) is distinct from 'array' then
			raise exception 'Casas de chegada inválidas.' using errcode = '22023';
		end if;
		if jsonb_array_length(p_landing) not between 1 and 24 then
			raise exception 'Casas de chegada inválidas.' using errcode = '22023';
		end if;

		-- A checagem roda depois de adquirir a trava e vê a última chegada confirmada.
		perform pg_advisory_xact_lock(hashtextextended('vtt-token-landing:' || v_scene.id::text, 0));
		v_cell := greatest(10, v_scene.grid_size::double precision);
		select candidate.x, candidate.y into p_x, p_y
		from jsonb_array_elements(p_landing) with ordinality as choice(position, priority)
		cross join lateral (
			select
				case when jsonb_typeof(choice.position -> 'x') = 'number'
					then (choice.position ->> 'x')::double precision end as x,
				case when jsonb_typeof(choice.position -> 'y') = 'number'
					then (choice.position ->> 'y')::double precision end as y
		) candidate
		where candidate.x between v_cell / 2 and v_scene.width * v_scene.map_scale - v_cell / 2
			and candidate.y between v_cell / 2 and v_scene.height * v_scene.map_scale - v_cell / 2
			and not exists (
				select 1 from public.vtt_tokens t
				where t.scene_id = v_scene.id and t.layer = 'token' and not t.is_hidden
					and abs(t.x - candidate.x) < v_cell * (1 + greatest(0.25, t.size_cells)) / 2 - 0.01
					and abs(t.y - candidate.y) < v_cell * (1 + greatest(0.25, t.size_cells)) / 2 - 0.01
			)
		order by choice.priority
		limit 1;
		if not found then
			raise exception 'Nenhuma casa próxima está livre.' using errcode = '23P01';
		end if;
	end if;

	insert into public.vtt_tokens (
		scene_id, character_id, npc_id, name, avatar_url, layer, x, y,
		size_cells, hp_current, hp_max, vision_range, is_locked, is_hidden,
		controlled_by, placed_by
	) values (
		v_scene.id, p_character_id, p_npc_id, left(v_name, 120), v_avatar, 'token', p_x, p_y,
		1, v_hp_current, v_hp_max, 6, false, false,
		jsonb_build_array(v_uid::text), v_uid
	)
	returning * into v_row;

	return v_row;
end;
$function$;

revoke all on function public.vtt_place_token(uuid, uuid, uuid, double precision, double precision, jsonb) from public, anon;
grant execute on function public.vtt_place_token(uuid, uuid, uuid, double precision, double precision, jsonb) to authenticated;

comment on function public.vtt_place_token(uuid, uuid, uuid, double precision, double precision, jsonb) is
	'Jogador (ou mestre) coloca token de ficha/NPC que já consegue ler, só na cena publicada, camada token, visível e destravado. Nome e imagem vêm do servidor.';
