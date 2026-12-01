begin;

-- Hidden coordinates, rules and rewards are served only through the scene RPCs.
create table private.vtt_scene_interactives (
	scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
	id uuid not null,
	position integer not null,
	definition jsonb not null,
	state text check (state in ('opened', 'claimed', 'triggered', 'failed')),
	primary key (scene_id, id)
);

create index vtt_scene_interactives_pending_trap_idx
	on private.vtt_scene_interactives (scene_id)
	where (definition->>'type') = 'trap' and state is null;

create table private.vtt_scene_interactive_attempts (
	scene_id uuid not null,
	interactive_id uuid not null,
	attempt_no bigint generated always as identity,
	subject text not null,
	actor_id uuid not null,
	request_id uuid,
	result jsonb not null,
	primary key (scene_id, interactive_id, attempt_no),
	unique (scene_id, interactive_id, actor_id, subject, request_id),
	foreign key (scene_id, interactive_id) references private.vtt_scene_interactives(scene_id, id) on delete cascade
);

create index vtt_scene_interactive_attempts_subject_idx
	on private.vtt_scene_interactive_attempts (scene_id, interactive_id, subject, attempt_no desc);

create table private.vtt_scene_interactive_motion (
	token_id uuid primary key references public.vtt_tokens(id) on delete cascade,
	scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
	from_x double precision not null,
	from_y double precision not null,
	to_x double precision not null,
	to_y double precision not null,
	moved_at timestamptz not null
);

create index vtt_scene_interactive_motion_scene_idx on private.vtt_scene_interactive_motion (scene_id);
alter table private.vtt_scene_interactive_motion enable row level security;
revoke all on table private.vtt_scene_interactive_motion from public, anon, authenticated;

create function private.track_vtt_interactive_motion()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
	if auth.uid() is null or new.scene_id <> old.scene_id or new.is_hidden or new.layer <> 'token' then
		delete from private.vtt_scene_interactive_motion where token_id = new.id;
	elsif exists (
		select 1 from private.vtt_scene_interactives
		where scene_id = new.scene_id and definition->>'type' = 'trap' and state is null
	) then
		insert into private.vtt_scene_interactive_motion (token_id, scene_id, from_x, from_y, to_x, to_y, moved_at)
		values (new.id, new.scene_id, old.x, old.y, new.x, new.y, clock_timestamp())
		on conflict (token_id) do update set scene_id = excluded.scene_id, from_x = excluded.from_x,
			from_y = excluded.from_y, to_x = excluded.to_x, to_y = excluded.to_y, moved_at = excluded.moved_at;
	end if;
	return null;
end;
$$;

create trigger vtt_scene_interactive_motion
	after update of x, y on public.vtt_tokens
	for each row when (old.x is distinct from new.x or old.y is distinct from new.y)
	execute function private.track_vtt_interactive_motion();

create function private.scale_vtt_scene_interactives()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
	v_factor double precision := new.map_scale / old.map_scale;
begin
	update private.vtt_scene_interactives
	set definition = definition || jsonb_build_object(
		'x', (definition->>'x')::double precision * v_factor,
		'y', (definition->>'y')::double precision * v_factor
	)
	where scene_id = new.id;
	-- Map resizing repositions existing tokens and is not a player crossing.
	delete from private.vtt_scene_interactive_motion where scene_id = new.id;
	return null;
end;
$$;

create trigger vtt_scene_interactives_map_scale
	after update of map_scale on public.vtt_scenes
	for each row when (old.map_scale is distinct from new.map_scale)
	execute function private.scale_vtt_scene_interactives();

alter table private.vtt_scene_interactives enable row level security;
alter table private.vtt_scene_interactive_attempts enable row level security;
revoke all on table private.vtt_scene_interactives, private.vtt_scene_interactive_attempts from public, anon, authenticated;

create function private.vtt_interactive_scene(p_scene_id uuid, p_owner_only boolean, p_write boolean)
returns public.vtt_scenes
language plpgsql set search_path = ''
as $$
declare
	v_scene public.vtt_scenes;
	v_role text;
begin
	select * into v_scene from public.vtt_scenes where id = p_scene_id;
	v_role := public.user_campaign_role(v_scene.campaign_id);
	if auth.uid() is null or v_role is null
		or (p_owner_only and v_role <> 'owner')
		or (not p_owner_only and v_role <> 'owner' and not v_scene.is_active) then
		raise exception 'Cena indisponível.' using errcode = '42501';
	end if;

	if p_write then
		-- Match the scene geometry lock order and serialize saves and resolutions.
		select * into v_scene from public.vtt_scenes where id = p_scene_id for no key update;
		v_role := public.user_campaign_role(v_scene.campaign_id);
		if v_role is null or (p_owner_only and v_role <> 'owner')
			or (not p_owner_only and v_role <> 'owner' and not v_scene.is_active) then
			raise exception 'Cena indisponível.' using errcode = '42501';
		end if;
	end if;
	return v_scene;
end;
$$;

create function private.vtt_interactive_token(p_scene public.vtt_scenes, p_token_id uuid, p_write boolean)
returns public.vtt_tokens
language plpgsql set search_path = ''
as $$
declare
	v_token public.vtt_tokens;
	v_character public.characters;
	v_role text := public.user_campaign_role(p_scene.campaign_id);
	v_health integer;
	v_owns_sheet boolean := false;
	v_player_placed boolean;
begin
	select * into v_token from public.vtt_tokens
	where id = p_token_id and scene_id = p_scene.id;
	if p_write and v_token.id is not null then
		select * into v_token from public.vtt_tokens
		where id = p_token_id and scene_id = p_scene.id for no key update;
	end if;
	if v_token.id is null or v_token.layer <> 'token' or v_token.is_hidden
		or v_token.x not between -1000000000 and 1000000000
		or v_token.y not between -1000000000 and 1000000000 then
		return null;
	end if;

	if v_token.character_id is not null then
		select * into v_character from public.characters
		where id = v_token.character_id and campaign_id = p_scene.campaign_id;
		if p_write and v_character.id is not null then
			select * into v_character from public.characters
			where id = v_token.character_id and campaign_id = p_scene.campaign_id for no key update;
		end if;
		v_owns_sheet := coalesce(v_character.user_id = auth.uid() or v_character.created_by = auth.uid(), false);
	end if;

	if v_role = 'viewer' then
		select exists (
			select 1 from public.memberships
			where campaign_id = p_scene.campaign_id and user_id = v_token.placed_by and role = 'viewer'
		) into v_player_placed;
		-- Player placement grants motion control of library copies. It does not
		-- grant access to another character's rules, health or inventory.
		if v_token.is_locked or not (
			v_owns_sheet or (
				v_token.controlled_by @> jsonb_build_array(auth.uid()::text)
				and not (v_player_placed and v_token.placed_by = auth.uid())
				and (v_character.id is null or private.vtt_can_read_character(v_character.id))
			)
		) then
			return null;
		end if;
	end if;

	v_health := v_token.hp_current;
	if v_character.id is not null and v_character.system <> 'ordem'
		and (v_character.data->>'health') ~ '^-?[0-9]{1,9}$' then
		v_health := (v_character.data->>'health')::integer;
	end if;
	if not p_write and v_health <= 0 then
		return null;
	end if;
	return v_token;
end;
$$;

create function private.vtt_interactive_subject(p_token public.vtt_tokens)
returns text
language sql immutable set search_path = ''
as $$
	select coalesce('character:' || p_token.character_id, 'token:' || p_token.id);
$$;

create function private.vtt_interactive_in_range(p_definition jsonb, p_scene public.vtt_scenes, p_token public.vtt_tokens)
returns boolean
language plpgsql stable set search_path = ''
as $$
declare
	v_x double precision := (p_definition->>'x')::double precision;
	v_y double precision := (p_definition->>'y')::double precision;
	v_cell integer := greatest(1, p_scene.grid_size);
	v_radius double precision := (p_definition->>'radius')::double precision * v_cell;
	v_movement private.vtt_scene_interactive_motion;
	v_dx double precision;
	v_dy double precision;
	v_length_sq double precision;
	v_projection double precision;
begin
	if (v_x - p_token.x)^2 + (v_y - p_token.y)^2 <= v_radius^2 then
		return true;
	end if;
	if p_definition->>'type' <> 'trap' then
		return false;
	end if;

	select * into v_movement from private.vtt_scene_interactive_motion
	where token_id = p_token.id and scene_id = p_scene.id
		and to_x = p_token.x and to_y = p_token.y
		and from_x between -1000000000 and 1000000000 and from_y between -1000000000 and 1000000000
		and moved_at >= statement_timestamp() - interval '15 seconds';
	if not found then
		return false;
	end if;

	v_dx := v_movement.to_x - v_movement.from_x;
	v_dy := v_movement.to_y - v_movement.from_y;
	v_length_sq := v_dx^2 + v_dy^2;
	-- A large jump is treated as a relocation. Its endpoint still counts.
	if v_length_sq = 0 or v_length_sq > (12.0 * v_cell)^2 then
		return false;
	end if;
	v_projection := greatest(0, least(1, ((v_x - v_movement.from_x) * v_dx + (v_y - v_movement.from_y) * v_dy) / v_length_sq));
	return (v_x - (v_movement.from_x + v_projection * v_dx))^2
		+ (v_y - (v_movement.from_y + v_projection * v_dy))^2 <= v_radius^2;
end;
$$;

create function public.get_vtt_scene_interactives(p_scene_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_items jsonb;
begin
	perform private.vtt_interactive_scene(p_scene_id, true, false);
	select coalesce(jsonb_agg(definition order by position), '[]'::jsonb) into v_items
	from private.vtt_scene_interactives where scene_id = p_scene_id;
	return v_items;
end;
$$;

create function private.vtt_interactive_item_is_public(p_campaign_id uuid, p_item_id text)
returns boolean
language sql stable set search_path = ''
as $$
	select exists (
		select 1
		from public.campaigns c
		join public.items i on i.world_id = c.world_id
		where c.id = p_campaign_id and i.id::text = p_item_id
			and i.visibility = 'public'
			and (i.publication_scope = 'global'
				or (i.publication_scope = 'restricted' and c.id = any(i.campaign_ids)))
	);
$$;

create function public.save_vtt_scene_interactives(p_scene_id uuid, p_interactives jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_scene public.vtt_scenes := private.vtt_interactive_scene(p_scene_id, true, true);
	v_item jsonb;
	v_entry jsonb;
	v_id uuid;
	v_type text;
	v_ids uuid[] := '{}';
	v_position integer;
	v_radius numeric;
begin
	if jsonb_typeof(p_interactives) is distinct from 'array' then
		raise exception 'Interações inválidas.' using errcode = '22023';
	end if;
	if jsonb_array_length(p_interactives) > 300 or pg_column_size(p_interactives) > 500000 then
		raise exception 'A cena tem interações demais.' using errcode = '22023';
	end if;

	for v_item, v_position in select value, ordinality from jsonb_array_elements(p_interactives) with ordinality loop
		if jsonb_typeof(v_item) <> 'object' then
			raise exception 'Interação inválida.' using errcode = '22023';
		end if;
		v_item := jsonb_strip_nulls(v_item);
		v_id := (v_item->>'id')::uuid;
		v_type := v_item->>'type';
		if v_id is null or v_id = any (v_ids) or v_type is null or v_type not in ('clue', 'trap', 'chest', 'drop')
			or jsonb_typeof(v_item->'x') is distinct from 'number' or jsonb_typeof(v_item->'y') is distinct from 'number'
			or (v_item ? 'radius' and jsonb_typeof(v_item->'radius') <> 'number')
			or (v_item ? 'failureScope' and v_item->>'failureScope' not in ('character', 'party'))
			or (v_item ? 'allowRetry' and jsonb_typeof(v_item->'allowRetry') <> 'boolean')
			or (v_item ? 'reveal' and jsonb_typeof(v_item->'reveal') <> 'string')
			or (v_item ? 'revealUrl' and jsonb_typeof(v_item->'revealUrl') <> 'string')
			or (v_item ? 'skill' and v_item->>'skill' not in ('perception', 'investigation'))
			or (v_item ? 'damage' and (
				v_type <> 'trap' or jsonb_typeof(v_item->'damage') <> 'number' or (v_item->>'damage') !~ '^[0-9]{1,4}$'
			))
			or (v_item ? 'dc' and (
				jsonb_typeof(v_item->'dc') <> 'number' or (v_item->>'dc') !~ '^[0-9]{1,3}$' or not (v_item ? 'skill')
			))
			or (v_item ? 'skill' and not (v_item ? 'dc'))
			or (v_type = 'clue' and not (v_item ? 'dc'))
			or (v_type not in ('chest', 'clue') and v_item ? 'dc') then
			raise exception 'Interação inválida.' using errcode = '22023';
		end if;
		v_radius := coalesce((v_item->>'radius')::numeric, 1);
		if (v_item->>'x')::numeric not between -1000000000 and 1000000000
			or (v_item->>'y')::numeric not between -1000000000 and 1000000000
			or v_radius not between 0.1 and 20
			or ((v_item->>'dc')::int not between 1 and 100)
			or char_length(v_item->>'reveal') > 5000
			or char_length(v_item->>'revealUrl') > 2048
			or (v_item ? 'revealUrl' and (
				(v_item->>'revealUrl') !~ '^(https://[[:alnum:].:-]+([/?#]|$)|/[[:alnum:]])'
				or (v_item->>'revealUrl') ~ '[[:space:][:cntrl:]]'
				or strpos(v_item->>'revealUrl', chr(92)) > 0
			)) then
			raise exception 'Posição, alcance ou conteúdo da interação inválido.' using errcode = '22023';
		end if;
		if v_item ? 'loot' then
			if v_type not in ('chest', 'drop') or jsonb_typeof(v_item->'loot') <> 'array' then
				raise exception 'Recompensa inválida.' using errcode = '22023';
			end if;
			if jsonb_array_length(v_item->'loot') > 30 then
				raise exception 'A recompensa tem itens demais.' using errcode = '22023';
			end if;
			for v_entry in select value from jsonb_array_elements(v_item->'loot') loop
				if jsonb_typeof(v_entry) <> 'object'
					or (v_entry - array['name', 'quantity', 'weightLbs', 'description', 'campaignItemId']) <> '{}'::jsonb
					or jsonb_typeof(v_entry->'name') is distinct from 'string'
					or char_length(btrim(v_entry->>'name')) not between 1 and 120
					or jsonb_typeof(v_entry->'quantity') is distinct from 'number'
					or (v_entry->>'quantity') !~ '^[0-9]{1,4}$'
					or (v_entry ? 'weightLbs' and jsonb_typeof(v_entry->'weightLbs') <> 'number')
					or (v_entry ? 'description' and (
						jsonb_typeof(v_entry->'description') <> 'string' or char_length(v_entry->>'description') > 2000
					))
					or (v_entry ? 'campaignItemId' and not private.vtt_interactive_item_is_public(v_scene.campaign_id, v_entry->>'campaignItemId')) then
					raise exception 'Item da recompensa inválido.' using errcode = '22023';
				end if;
				if (v_entry->>'quantity')::integer < 1 or (v_entry->>'weightLbs')::numeric not between 0 and 100000 then
					raise exception 'Quantidade ou peso da recompensa inválido.' using errcode = '22023';
				end if;
			end loop;
		end if;
		if exists (
			select 1 from private.vtt_scene_interactives
			where scene_id = p_scene_id and id = v_id and definition->>'type' <> v_type
		) then
			raise exception 'Crie uma nova interação para mudar o tipo.' using errcode = '22023';
		end if;

		v_ids := array_append(v_ids, v_id);
		if (v_item - array['id', 'type', 'x', 'y', 'radius', 'failureScope', 'allowRetry', 'skill', 'dc', 'reveal', 'revealUrl', 'loot', 'damage']) <> '{}'::jsonb then
			raise exception 'Campos de interação inválidos.' using errcode = '22023';
		end if;
		v_item := jsonb_build_object('radius', 1, 'failureScope', 'character', 'allowRetry', false)
			|| v_item;
		insert into private.vtt_scene_interactives (scene_id, id, position, definition)
		values (p_scene_id, v_id, v_position, jsonb_set(v_item, '{id}', to_jsonb(v_id)))
		on conflict (scene_id, id) do update set position = excluded.position, definition = excluded.definition;
	end loop;

	delete from private.vtt_scene_interactives where scene_id = p_scene_id and not (id = any(v_ids));
	return public.get_vtt_scene_interactives(p_scene_id);
end;
$$;

create function public.discover_vtt_scene_interactives(p_scene_id uuid, p_token_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_scene public.vtt_scenes := private.vtt_interactive_scene(p_scene_id, false, false);
	v_token public.vtt_tokens := private.vtt_interactive_token(v_scene, p_token_id, false);
	v_subject text := private.vtt_interactive_subject(v_token);
	v_result jsonb;
begin
	if v_token.id is null then
		return '[]'::jsonb;
	end if;

	select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
		'id', i.id, 'type', i.definition->'type', 'x', i.definition->'x', 'y', i.definition->'y',
		'skill', case when i.state is null and previous.status is distinct from 'success' then i.definition->'skill' end,
		'action', case
			when previous.status = 'success' then 'read'
			when i.state = 'opened' or i.definition->>'type' = 'drop' then 'claim'
			when i.definition->>'type' = 'trap' then 'trigger'
			when i.definition ? 'skill' then 'check'
			else 'open'
		end
	)) order by i.position), '[]'::jsonb) into v_result
	from private.vtt_scene_interactives i
	left join lateral (
		select a.result->>'status' as status
		from private.vtt_scene_interactive_attempts a
		where a.scene_id = i.scene_id and a.interactive_id = i.id and a.subject = v_subject
		order by a.attempt_no desc limit 1
	) previous on true
	where i.scene_id = p_scene_id
		and (i.state is null or i.state = 'opened')
		and (previous.status is distinct from 'failure' or (i.definition->>'allowRetry')::boolean)
		and private.vtt_interactive_in_range(i.definition, v_scene, v_token);
	return v_result;
end;
$$;

create function private.vtt_interactive_number(p_data jsonb, p_key text, p_fallback integer)
returns integer
language sql immutable set search_path = ''
as $$
	select case when (p_data->>p_key) ~ '^-?[0-9]{1,9}$' then (p_data->>p_key)::integer else p_fallback end;
$$;

create function private.vtt_interactive_skill_modifier(p_sheet jsonb, p_system text, p_skill text)
returns integer
language plpgsql immutable set search_path = ''
as $$
declare
	v_score integer;
	v_level integer;
	v_proficiency integer;
	v_rank integer;
begin
	-- The sheet's D&D skill proficiencies use the same level/score formula as
	-- the VTT skills panel. Other systems can enter the total from their rules.
	if p_system is null or p_system not in ('dnd5e', 'dnd2024') then
		return 0;
	end if;
	v_score := private.vtt_interactive_number(p_sheet, case p_skill when 'investigation' then 'intelligence' else 'wisdom' end, 10);
	v_level := greatest(1, least(20, private.vtt_interactive_number(p_sheet, 'level', 1)));
	v_proficiency := coalesce(nullif(private.vtt_interactive_number(p_sheet, 'proficiencyBonus', 0), 0), 2 + (v_level - 1) / 4);
	v_rank := case p_sheet->'skillProficiencies'->>p_skill when 'expertise' then 2 when 'proficient' then 1 else 0 end;
	return floor((least(100, greatest(0, v_score)) - 10) / 2.0)::integer
		+ least(100, greatest(-100, v_proficiency)) * v_rank;
end;
$$;

create function private.vtt_interactive_loot(p_definition jsonb, p_campaign_id uuid, p_allow_links boolean)
returns jsonb
language sql stable set search_path = ''
as $$
	select coalesce(jsonb_agg(
		case when p_allow_links and private.vtt_interactive_item_is_public(p_campaign_id, entry->>'campaignItemId')
			then entry else entry - 'campaignItemId' end order by ordinality
	), '[]'::jsonb)
	from jsonb_array_elements(coalesce(p_definition->'loot', '[]'::jsonb)) with ordinality as items(entry, ordinality);
$$;

create function private.vtt_interactive_add_loot(p_sheet jsonb, p_loot jsonb)
returns jsonb
language sql volatile set search_path = ''
as $$
	select jsonb_set(
		p_sheet, '{inventoryList}',
		case when jsonb_typeof(p_sheet->'inventoryList') = 'array' then p_sheet->'inventoryList' else '[]'::jsonb end
		|| jsonb_agg(jsonb_build_object('weightLbs', 0) || entry || jsonb_build_object(
			'id', gen_random_uuid(), 'location', 'backpack', 'category', 'treasure'
		) order by ordinality)
	)
	from jsonb_array_elements(p_loot) with ordinality as items(entry, ordinality);
$$;

create function public.resolve_vtt_scene_interactive(
	p_scene_id uuid, p_token_id uuid, p_interactive_id uuid, p_action text,
	p_manual_total integer default null, p_request_id uuid default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_scene public.vtt_scenes := private.vtt_interactive_scene(p_scene_id, false, true);
	v_token public.vtt_tokens := private.vtt_interactive_token(v_scene, p_token_id, true);
	v_subject text := private.vtt_interactive_subject(v_token);
	v_actor uuid := auth.uid();
	v_interactive private.vtt_scene_interactives;
	v_character public.characters;
	v_independent public.vtt_token_sheets;
	v_previous jsonb;
	v_definition jsonb;
	v_result jsonb;
	v_loot jsonb;
	v_type text;
	v_state text;
	v_roll integer;
	v_total integer;
	v_health integer;
	v_temp integer;
	v_damage integer;
	v_uses_sheet_health boolean;
begin
	select * into v_interactive from private.vtt_scene_interactives
	where scene_id = p_scene_id and id = p_interactive_id;
	if v_token.id is null or v_interactive.id is null
		or not private.vtt_interactive_in_range(v_interactive.definition, v_scene, v_token) then
		raise exception 'Interação indisponível.' using errcode = '42501';
	end if;
	if p_request_id is not null then
		select a.result into v_result
		from private.vtt_scene_interactive_attempts a
		where a.scene_id = p_scene_id and a.interactive_id = p_interactive_id
			and a.actor_id = v_actor and a.request_id = p_request_id and a.subject = v_subject;
		if found then
			return v_result;
		end if;
	end if;

	select * into v_character from public.characters
	where id = v_token.character_id and campaign_id = v_scene.campaign_id;
	v_uses_sheet_health := v_character.id is not null and v_character.system <> 'ordem';
	v_health := v_token.hp_current;
	if v_uses_sheet_health then
		v_health := private.vtt_interactive_number(v_character.data, 'health', v_health);
	end if;
	if v_health <= 0 then
		raise exception 'Interação indisponível.' using errcode = '42501';
	end if;

	v_definition := v_interactive.definition;
	v_type := v_definition->>'type';
	v_state := v_interactive.state;
	select a.result into v_previous
	from private.vtt_scene_interactive_attempts a
	where a.scene_id = p_scene_id and a.interactive_id = p_interactive_id and a.subject = v_subject
	order by a.attempt_no desc limit 1;

	if v_state in ('claimed', 'triggered', 'failed')
		or (v_previous->>'status' = 'failure' and not (v_definition->>'allowRetry')::boolean) then
		raise exception 'Interação indisponível.' using errcode = '42501';
	end if;
	if p_action = 'read' and v_type = 'clue' and v_previous->>'status' = 'success' then
		return v_previous;
	end if;

	if v_token.has_independent_sheet then
		select * into v_independent from public.vtt_token_sheets
		where token_id = v_token.id and scene_id = p_scene_id for no key update;
	end if;

	if p_action in ('digital', 'manual') and v_type in ('clue', 'chest')
		and v_definition ? 'skill' and v_state is null
		and (v_previous->>'status' is distinct from 'success') then
		if p_action = 'manual' then
			if p_manual_total is null or p_manual_total not between -1000 and 1000 then
				raise exception 'Informe um total válido para o teste.' using errcode = '22023';
			end if;
			v_total := p_manual_total;
		else
			v_roll := floor(random() * 20)::integer + 1;
			v_total := v_roll + private.vtt_interactive_skill_modifier(
				coalesce(v_character.data, v_independent.data),
				coalesce(v_character.system, v_independent.data->>'system'), v_definition->>'skill'
			);
		end if;

		v_result := jsonb_strip_nulls(jsonb_build_object('roll', v_roll, 'total', v_total));
		if v_total < (v_definition->>'dc')::integer then
			v_result := v_result || jsonb_build_object('status', 'failure');
			if v_definition->>'failureScope' = 'party' and not (v_definition->>'allowRetry')::boolean then
				v_state := 'failed';
			end if;
		elsif v_type = 'clue' then
			v_result := v_result || jsonb_strip_nulls(jsonb_build_object(
				'status', 'success', 'reveal', v_definition->'reveal', 'revealUrl', v_definition->'revealUrl'
			));
		else
			v_state := 'opened';
			v_result := v_result || jsonb_build_object('status', 'opened', 'loot', private.vtt_interactive_loot(v_definition, v_scene.campaign_id, true));
		end if;
	elsif p_action = 'open' and v_type = 'chest' and (v_state = 'opened' or not (v_definition ? 'skill')) then
		v_state := 'opened';
		v_result := jsonb_build_object('status', 'opened', 'loot', private.vtt_interactive_loot(v_definition, v_scene.campaign_id, true));
	elsif p_action = 'claim' and (v_type = 'drop' or (v_type = 'chest' and v_state = 'opened')) then
		v_loot := private.vtt_interactive_loot(v_definition, v_scene.campaign_id, coalesce(
			v_independent.token_id is not null or v_character.created_by = v_actor
				or public.user_campaign_role(v_scene.campaign_id) in ('owner', 'editor'), false
		));
		if jsonb_array_length(v_loot) > 0 then
			if v_independent.token_id is not null then
				update public.vtt_token_sheets
				set data = private.vtt_interactive_add_loot(data, v_loot), updated_at = now()
				where token_id = v_token.id;
			elsif v_character.id is not null then
				update public.characters set data = private.vtt_interactive_add_loot(data, v_loot)
				where id = v_character.id;
			else
				raise exception 'Selecione um token com ficha para recolher os itens.' using errcode = '22023';
			end if;
		end if;
		v_state := 'claimed';
		v_result := jsonb_build_object('status', 'claimed', 'loot', v_loot);
	elsif p_action = 'trigger' and v_type = 'trap' then
		v_damage := coalesce((v_definition->>'damage')::integer, 0);
		v_temp := greatest(0, coalesce(v_token.temp_hp, 0));
		if v_damage > 0 and v_health is not null then
			if v_uses_sheet_health then
				update public.characters set data = jsonb_set(data, '{health}', to_jsonb(greatest(0, v_health - greatest(0, v_damage - v_temp))))
				where id = v_character.id;
			else
				update public.vtt_tokens set hp_current = greatest(0, v_health - greatest(0, v_damage - v_temp))
				where id = v_token.id;
			end if;
			if v_temp > 0 then
				update public.vtt_tokens set temp_hp = greatest(0, v_temp - v_damage) where id = v_token.id;
			end if;
		elsif v_health is null then
			v_damage := 0;
		end if;
		v_state := 'triggered';
		v_result := jsonb_strip_nulls(jsonb_build_object('status', 'triggered', 'damage', v_damage, 'reveal', v_definition->'reveal'));
	else
		raise exception 'Interação indisponível.' using errcode = '42501';
	end if;

	if v_state is distinct from v_interactive.state then
		update private.vtt_scene_interactives set state = v_state where scene_id = p_scene_id and id = p_interactive_id;
	end if;
	insert into private.vtt_scene_interactive_attempts (scene_id, interactive_id, subject, actor_id, request_id, result)
	values (p_scene_id, p_interactive_id, v_subject, v_actor, p_request_id, v_result);
	return v_result;
end;
$$;

revoke all on function private.track_vtt_interactive_motion(),
	private.scale_vtt_scene_interactives(),
	private.vtt_interactive_scene(uuid, boolean, boolean),
	private.vtt_interactive_token(public.vtt_scenes, uuid, boolean),
	private.vtt_interactive_subject(public.vtt_tokens),
	private.vtt_interactive_in_range(jsonb, public.vtt_scenes, public.vtt_tokens),
	private.vtt_interactive_item_is_public(uuid, text),
	private.vtt_interactive_number(jsonb, text, integer),
	private.vtt_interactive_skill_modifier(jsonb, text, text),
	private.vtt_interactive_loot(jsonb, uuid, boolean),
	private.vtt_interactive_add_loot(jsonb, jsonb)
from public, anon, authenticated;

revoke all on function public.get_vtt_scene_interactives(uuid),
	public.save_vtt_scene_interactives(uuid, jsonb),
	public.discover_vtt_scene_interactives(uuid, uuid),
	public.resolve_vtt_scene_interactive(uuid, uuid, uuid, text, integer, uuid)
from public, anon, authenticated;

grant execute on function public.get_vtt_scene_interactives(uuid),
	public.save_vtt_scene_interactives(uuid, jsonb),
	public.discover_vtt_scene_interactives(uuid, uuid),
	public.resolve_vtt_scene_interactive(uuid, uuid, uuid, text, integer, uuid)
to authenticated;

commit;
