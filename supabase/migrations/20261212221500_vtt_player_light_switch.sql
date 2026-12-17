begin;

create or replace function public.vtt_remember_interactive_light_level()
returns trigger
language plpgsql set search_path = ''
as $$
begin
	if new.shape = 'circle'
		and new.geometry->>'source' in ('sconce', 'torch')
		and new.geometry->'playerToggle' = 'true'::jsonb
		and old.level in ('dim', 'bright') and new.level = 'dark' then
		new.geometry := jsonb_set(new.geometry, '{interactiveLitLevel}', to_jsonb(old.level));
	end if;
	return new;
end;
$$;

revoke all on function public.vtt_remember_interactive_light_level() from public, anon, authenticated;

create or replace trigger vtt_remember_interactive_light_level
before update of level on public.vtt_light_zones
for each row execute function public.vtt_remember_interactive_light_level();

create or replace function public.vtt_set_player_light(
	p_scene_id uuid,
	p_light_id uuid,
	p_token_id uuid,
	p_lit boolean
)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
	v_scene public.vtt_scenes;
	v_light public.vtt_light_zones;
	v_probe public.vtt_scene_discoveries;
	v_level text;
begin
	-- A publicação e a posição/controle do token não podem mudar durante a interação.
	select * into v_scene from public.vtt_scenes
	where id = p_scene_id and public.vtt_player_discovery_scene(id)
	for share;
	if not found or p_lit is null or v_scene.width <= 0 or v_scene.height <= 0 or v_scene.map_scale <= 0 then
		raise exception 'Luz indisponível.' using errcode = '42501';
	end if;

	select * into v_light from public.vtt_light_zones
	where id = p_light_id and scene_id = p_scene_id
		and shape = 'circle' and geometry->>'source' in ('sconce', 'torch')
		and geometry->'playerToggle' = 'true'::jsonb
		and jsonb_typeof(geometry->'x') = 'number' and jsonb_typeof(geometry->'y') = 'number'
	for update;
	if not found then
		raise exception 'Luz indisponível.' using errcode = '42501';
	end if;

	perform 1 from public.vtt_tokens where id = p_token_id and scene_id = p_scene_id for share;
	v_probe.scene_id := p_scene_id;
	v_probe.x_ratio := (v_light.geometry->>'x')::double precision / (v_scene.width * v_scene.map_scale);
	v_probe.y_ratio := (v_light.geometry->>'y')::double precision / (v_scene.height * v_scene.map_scale);
	v_probe.radius_cells := 1.5;
	if not found or not public.vtt_discovery_within_reach(v_probe, p_token_id) then
		raise exception 'Luz indisponível.' using errcode = '42501';
	end if;

	if p_lit = (v_light.level <> 'dark') then return true; end if;
	v_level := case
		when not p_lit then 'dark'
		when v_light.geometry->>'interactiveLitLevel' = 'dim' then 'dim'
		else 'bright'
	end;
	update public.vtt_light_zones
	set level = v_level
	where id = p_light_id and scene_id = p_scene_id;
	return true;
end;
$$;

revoke all on function public.vtt_set_player_light(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.vtt_set_player_light(uuid, uuid, uuid, boolean) to authenticated;

commit;
