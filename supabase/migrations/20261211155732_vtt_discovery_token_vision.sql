begin;

create function public.vtt_discovery_has_sight(p_scene_id uuid, p_origin point, p_goal point)
returns boolean
language sql stable strict set search_path = ''
as $$
	select p_origin ~= p_goal or not exists (
		select 1 from public.vtt_walls w
		where w.scene_id = p_scene_id
			and not (coalesce(w.kind in ('door', 'window'), false) and w.is_open is true)
			and lseg(p_origin, p_goal) ?# lseg(point(w.x1, w.y1), point(w.x2, w.y2))
	);
$$;

-- Resolves the light at the token's feet, as lightAt does in the renderers.
create function public.vtt_discovery_scene_light(p_scene_id uuid, p_origin point, p_ambient text)
returns text
language plpgsql stable set search_path = ''
as $$
declare
	z record;
	g jsonb;
	v_center point;
	v_vertices point[];
	v_vertex_count integer;
	v_radius double precision;
	v_distance double precision;
	v_width double precision;
	v_height double precision;
	v_contains boolean;
	v_has_area boolean := false;
	v_ambient text := coalesce(p_ambient, 'bright');
	v_cast text := 'dark';
begin
	for z in select shape, level, geometry from public.vtt_light_zones
		where scene_id = p_scene_id order by created_at desc, id desc
	loop
		g := z.geometry;
		v_contains := false;
		if z.shape = 'polygon' then
			if v_has_area or jsonb_typeof(g->'points') is distinct from 'array' then
				continue;
			end if;
			select array_agg(point((p->>'x')::double precision, (p->>'y')::double precision) order by n),
				count(*)::integer
			into v_vertices, v_vertex_count
			from jsonb_array_elements(g->'points') with ordinality as points(p,n)
			where jsonb_typeof(p->'x') = 'number' and jsonb_typeof(p->'y') = 'number';
			v_contains := v_vertex_count = jsonb_array_length(g->'points')
				and public.vtt_fog_point_in_outline(p_origin, v_vertices);
		elsif jsonb_typeof(g->'x') = 'number' and jsonb_typeof(g->'y') = 'number' then
			v_center := point((g->>'x')::double precision, (g->>'y')::double precision);
			if z.shape = 'circle' and jsonb_typeof(g->'radius') = 'number' then
				v_radius := (g->>'radius')::double precision;
				v_distance := p_origin <-> v_center;
				if v_radius <= 0 or v_distance > v_radius then continue; end if;
				if g->>'source' in ('torch', 'sconce', 'steady') then
					if z.level <> 'dark' and public.vtt_discovery_has_sight(p_scene_id, v_center, p_origin) then
						if z.level = 'bright' and v_distance <= v_radius * 0.5 then return 'bright'; end if;
						v_cast := 'dim';
					end if;
					continue;
				end if;
				v_contains := true;
			elsif z.shape = 'rect' and not v_has_area
				and jsonb_typeof(g->'width') = 'number' and jsonb_typeof(g->'height') = 'number' then
				v_width := (g->>'width')::double precision;
				v_height := (g->>'height')::double precision;
				v_contains := v_width > 0 and v_height > 0
					and p_origin[0] between v_center[0] and v_center[0] + v_width
					and p_origin[1] between v_center[1] and v_center[1] + v_height;
			end if;
		end if;
		if v_contains and not v_has_area then
			v_has_area := true;
			v_ambient := z.level;
			if v_ambient = 'bright' then return 'bright'; end if;
		end if;
	end loop;
	return case when v_ambient = 'dark' then v_cast else v_ambient end;
exception when numeric_value_out_of_range then
	return 'dark';
end;
$$;

create function public.vtt_discovery_can_see(
	p_scene public.vtt_scenes, p_token public.vtt_tokens, p_origin point, p_goal point
)
returns boolean
language plpgsql stable set search_path = ''
as $$
declare
	v_cell double precision := case when p_scene.grid_size > 0 then p_scene.grid_size else 70 end;
	v_distance double precision := p_origin <-> p_goal;
	v_bearing double precision;
	v_heading double precision;
	v_sheet jsonb;
	v_system text;
	v_unit text;
	v_divisor numeric;
	v_normal numeric;
	v_dark numeric;
	v_range numeric;
	v_light text;
begin
	-- The single square of close awareness keeps the same range limit as the cone.
	if v_distance > v_cell then
		v_bearing := degrees(atan2(p_goal[0] - p_origin[0], p_origin[1] - p_goal[1]));
		v_heading := radians(v_bearing - coalesce(p_token.rotation, 0));
		if cos(v_heading) < cos(radians(60.000000001)) then return false; end if;
	end if;

	select c.data, c.system into v_sheet, v_system
	from public.characters c
	where c.id = p_token.character_id and c.campaign_id = p_scene.campaign_id;

	v_unit := v_sheet->>'speedUnit';
	if v_unit is null or v_unit not in ('m', 'ft') then
		-- Match SYSTEM_CONFIG in src/lib/systems.ts. Unknown sheets use feet.
		v_unit := case when v_system in (
			'dnd35', 'vampire', 'coc', 'tormenta20', 'ordem', 'contosloop', 'mausritter',
			'daggerheart', 'cyberpunkred', 'fallout2d20', 'wilderfeast', 'gothrpg', 'cosmere',
			'hogwarts', 'avatarlegends', 'assassinscreed', 'corespring', 'corespringnpc',
			'melodiaperdida', 'olddragon2e', 'skyfall', 'symbaroum', 'ronin', 'duna', 'stalker',
			'fissura', 'meltedlands', 'savageworlds', 'sacramento', 'somdasseis', 'fabulaultima',
			'ashesoftomorrow', 'l5r5e', 'weirdwizard', 'demonlord', 'generic'
		) then 'm' else 'ft' end;
	end if;
	v_divisor := case when v_unit = 'm' then 1.5 else 5 end;
	if jsonb_typeof(v_sheet->'visionDistance') = 'number' then
		v_normal := (v_sheet->>'visionDistance')::numeric / v_divisor;
		if v_normal <= 0 then v_normal := null; end if;
	end if;
	if jsonb_typeof(v_sheet->'darkvisionDistance') = 'number' then
		v_dark := (v_sheet->>'darkvisionDistance')::numeric / v_divisor;
		if v_dark <= 0 then v_dark := null; end if;
	end if;
	v_light := public.vtt_discovery_scene_light(p_scene.id, p_origin, p_scene.light_level);
	v_range := case v_light
		when 'dark' then round(coalesce(v_dark, 1), 2)
		when 'dim' then round(greatest(coalesce(v_normal / 2, 3), v_dark, 1), 2)
		else coalesce(nullif(round(greatest(v_normal, v_dark), 2), 0), nullif(p_token.vision_range, 0), 6)
	end;
	return v_distance <= v_range * v_cell;
exception when numeric_value_out_of_range then
	return false;
end;
$$;

create or replace function public.vtt_discovery_within_reach(
	p_discovery public.vtt_scene_discoveries,
	p_token_id uuid
)
returns boolean
language sql stable security definer set search_path = ''
as $$
	select exists (
		select 1 from public.vtt_scenes s
		join public.vtt_tokens t on t.scene_id = s.id and t.id = p_token_id
		cross join lateral (
			select point(t.x, t.y) as origin,
				point(p_discovery.x_ratio * s.width * s.map_scale,
				      p_discovery.y_ratio * s.height * s.map_scale) as goal
		) p
		where s.id = p_discovery.scene_id
			and t.layer = 'token' and not t.is_hidden and not t.is_locked
			and (t.hp_current is null or t.hp_current > 0)
			and (
				t.controlled_by @> jsonb_build_array(auth.uid()::text)
				or exists (
					select 1 from public.characters c where c.id = t.character_id
						and (c.user_id = auth.uid() or c.created_by = auth.uid())
				)
			)
			and (p.origin <-> p.goal) <= s.grid_size * p_discovery.radius_cells
			and public.vtt_discovery_has_sight(s.id, p.origin, p.goal)
			and (
				not s.fog_enabled
				or public.vtt_fog_discovery_revealed(
					(select f.revealed_paths from public.vtt_fog_states f where f.scene_id = s.id),
					p.goal
				)
				or (s.fog_exploration and public.vtt_discovery_can_see(s, t, p.origin, p.goal))
			)
	);
$$;

revoke all on function public.vtt_discovery_has_sight(uuid, point, point),
	public.vtt_discovery_scene_light(uuid, point, text),
	public.vtt_discovery_can_see(public.vtt_scenes, public.vtt_tokens, point, point)
	from public, anon, authenticated;

commit;
