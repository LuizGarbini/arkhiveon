begin;

-- Same rounded outline as brushOutline in src/lib/vtt/fog-brush.ts.
create function public.vtt_fog_arc(
	p_center point, p_radius double precision, p_from double precision, p_sweep double precision
)
returns point[]
language sql immutable strict set search_path = ''
as $$
	select array_agg(
		point(p_center[0] + cos(angle) * p_radius, p_center[1] + sin(angle) * p_radius)
		order by step
	)
	from lateral (select greatest(1, ceil(abs(p_sweep) / (pi() / 8))::integer) as steps) n
	cross join lateral generate_series(0, n.steps) as g(step)
	cross join lateral (select p_from + p_sweep * (g.step::double precision / n.steps) as angle) a;
$$;

create function public.vtt_fog_brush_outline(p_points jsonb, p_radius double precision)
returns point[]
language plpgsql immutable strict set search_path = ''
as $$
declare
	v_points point[] := '{}';
	v_left point[] := '{}';
	v_right point[] := '{}';
	v_outline point[];
	v_entry jsonb;
	v_point point;
	v_before point;
	v_after point;
	v_count integer := 0;
	v_incoming double precision;
	v_outgoing double precision;
	v_first double precision;
	v_delta double precision;
begin
	if p_radius <= 0 or jsonb_typeof(p_points) <> 'array' then return '{}'; end if;
	for v_entry in select value from jsonb_array_elements(p_points) loop
		if jsonb_typeof(v_entry->'x') is distinct from 'number'
			or jsonb_typeof(v_entry->'y') is distinct from 'number' then continue;
		end if;
		v_point := point((v_entry->>'x')::double precision, (v_entry->>'y')::double precision);
		if v_count = 0 or (v_points[v_count] <-> v_point) >= 0.5 then
			v_points := array_append(v_points, v_point);
			v_count := v_count + 1;
		end if;
	end loop;
	if v_count = 0 then return '{}'; end if;
	if v_count = 1 then
		v_outline := public.vtt_fog_arc(v_points[1], p_radius, 0, 2 * pi());
		return v_outline[1:array_length(v_outline, 1) - 1];
	end if;
	for i in 1..v_count loop
		v_point := v_points[i];
		if i < v_count then
			v_after := v_points[i + 1];
			v_outgoing := atan2(v_after[0] - v_point[0], v_point[1] - v_after[1]);
		end if;
		if i = 1 then
			v_first := v_outgoing;
			v_left := public.vtt_fog_arc(v_point, p_radius, v_outgoing, 0);
			v_right := public.vtt_fog_arc(v_point, p_radius, v_outgoing + pi(), 0);
		elsif i < v_count then
			v_delta := v_outgoing - v_incoming;
			v_delta := v_delta - ceil((v_delta - pi()) / (2 * pi())) * 2 * pi();
			v_left := v_left || public.vtt_fog_arc(v_point, p_radius, v_incoming, v_delta);
			v_right := v_right || public.vtt_fog_arc(v_point, p_radius, v_incoming + pi(), v_delta);
		else
			v_left := v_left || public.vtt_fog_arc(v_point, p_radius, v_incoming, -pi());
		end if;
		v_incoming := v_outgoing;
	end loop;
	for i in reverse array_length(v_right, 1)..1 loop
		v_left := array_append(v_left, v_right[i]);
	end loop;
	v_before := v_points[1];
	return v_left || public.vtt_fog_arc(v_before, p_radius, v_first + pi(), -pi());
end;
$$;

create function public.vtt_fog_point_in_outline(p_goal point, p_outline point[])
returns boolean
language plpgsql immutable strict set search_path = ''
as $$
declare
	v_length integer := coalesce(array_length(p_outline, 1), 0);
	v_a point;
	v_b point;
	v_inside boolean := false;
begin
	if v_length < 3 then return false; end if;
	v_b := p_outline[v_length];
	foreach v_a in array p_outline loop
		if (v_a[1] > p_goal[1]) <> (v_b[1] > p_goal[1]) then
			if p_goal[0] < (v_b[0] - v_a[0]) * (p_goal[1] - v_a[1]) / (v_b[1] - v_a[1]) + v_a[0] then
				v_inside := not v_inside;
			end if;
		end if;
		v_b := v_a;
	end loop;
	return v_inside;
end;
$$;

create function public.vtt_fog_discovery_revealed(p_paths jsonb, p_goal point)
returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
	v_path jsonb;
	v_x double precision;
	v_y double precision;
	v_width double precision;
	v_height double precision;
	v_radius double precision;
	v_match boolean;
begin
	if jsonb_typeof(p_paths) is distinct from 'array' then return false; end if;
	-- Last matching stroke wins, including concealment over a previous reveal.
	for i in reverse (jsonb_array_length(p_paths) - 1)..0 loop
		v_path := p_paths->i;
		v_match := false;
		if v_path->>'type' = 'brush' then
			v_radius := case when jsonb_typeof(v_path->'brushRadius') = 'number'
				then (v_path->>'brushRadius')::double precision end;
			v_match := public.vtt_fog_point_in_outline(p_goal, public.vtt_fog_brush_outline(
				v_path->'points', coalesce(nullif(v_radius, 0), 40)
			));
		elsif jsonb_typeof(v_path->'x') = 'number' and jsonb_typeof(v_path->'y') = 'number' then
			v_x := (v_path->>'x')::double precision;
			v_y := (v_path->>'y')::double precision;
			if v_path->>'type' = 'rect' and jsonb_typeof(v_path->'width') = 'number'
				and jsonb_typeof(v_path->'height') = 'number' then
				v_width := (v_path->>'width')::double precision;
				v_height := (v_path->>'height')::double precision;
				v_match := p_goal[0] >= least(v_x, v_x + v_width) and p_goal[0] < greatest(v_x, v_x + v_width)
					and p_goal[1] >= least(v_y, v_y + v_height) and p_goal[1] < greatest(v_y, v_y + v_height);
			elsif v_path->>'type' = 'circle' and jsonb_typeof(v_path->'radius') = 'number' then
				v_radius := (v_path->>'radius')::double precision;
				v_match := (point(v_x, v_y) <-> p_goal) < v_radius;
			end if;
		end if;
		if v_match then return coalesce(v_path->>'mode' = 'reveal', false); end if;
	end loop;
	return false;
exception when numeric_value_out_of_range then
	return false;
end;
$$;

revoke all on function public.vtt_fog_arc(point, double precision, double precision, double precision),
	public.vtt_fog_brush_outline(jsonb, double precision),
	public.vtt_fog_point_in_outline(point, point[]),
	public.vtt_fog_discovery_revealed(jsonb, point)
	from public, anon, authenticated;

create or replace function public.vtt_player_discovery_scene(p_scene_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
	select auth.uid() is not null and exists (
		select 1 from public.vtt_scenes s
		where s.id = p_scene_id and s.is_active
			and public.user_campaign_role(s.campaign_id) = 'viewer'
	);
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
			and (not s.fog_enabled or public.vtt_fog_discovery_revealed(
				(select f.revealed_paths from public.vtt_fog_states f where f.scene_id = s.id),
				p.goal
			))
			and (p.origin ~= p.goal or not exists (
				select 1 from public.vtt_walls w
				where w.scene_id = s.id
					and (w.kind in ('wall', 'window')
						or (w.kind = 'door' and w.is_open is not true))
					and lseg(p.origin, p.goal) ?# lseg(point(w.x1, w.y1), point(w.x2, w.y2))
			))
	);
$$;

alter policy "Participants read discovery revisions" on public.vtt_scene_discovery_revisions
	to authenticated
	using (exists (
		select 1 from public.vtt_scenes s
		where s.id = scene_id and (
			public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
			or (s.is_active and
				public.user_campaign_role(s.campaign_id) = 'viewer')
		)
	));

commit;
