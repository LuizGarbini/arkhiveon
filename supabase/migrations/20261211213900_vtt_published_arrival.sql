alter table public.vtt_scenes
	add column arrival_x_ratio double precision,
	add column arrival_y_ratio double precision,
	add constraint vtt_scenes_arrival_point_check check (
		(arrival_x_ratio is null and arrival_y_ratio is null)
		or (
			arrival_x_ratio is not null and arrival_y_ratio is not null
			and arrival_x_ratio between 0 and 1
			and arrival_y_ratio between 0 and 1
		)
	);

create or replace function public.publish_scene_at(
	p_scene_id uuid,
	p_arrival_x double precision,
	p_arrival_y double precision
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_campaign_id uuid;
	v_seen uuid;
	v_role text;
	v_updated int;
begin
	if auth.uid() is null then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	select s.campaign_id
	into v_campaign_id
	from public.vtt_scenes s
	where s.id = p_scene_id;

	if v_campaign_id is null then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	-- Trava a campanha: duas publicações não intercalam o par de updates.
	perform 1
	from public.campaigns
	where id = v_campaign_id
	for update;

	if not found then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	-- A cena pode ter sumido, ou mudado de campanha, enquanto esperávamos o lock.
	select s.campaign_id
	into v_seen
	from public.vtt_scenes s
	where s.id = p_scene_id;

	if v_seen is distinct from v_campaign_id then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	v_role := public.user_campaign_role(v_campaign_id);
	-- NULL (não-membro) não cai em NOT IN: em PL/pgSQL isso seria falso.
	if v_role is null or v_role not in ('owner', 'editor') then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	if (p_arrival_x is null) <> (p_arrival_y is null)
		or (p_arrival_x is not null and not (
			p_arrival_x between 0 and 1 and p_arrival_y between 0 and 1
		))
	then
		raise exception 'ponto de chegada inválido' using errcode = '22023';
	end if;

	update public.vtt_scenes
	set is_active = false, arrival_x_ratio = null, arrival_y_ratio = null
	where campaign_id = v_campaign_id
		and id <> p_scene_id
		and is_active;

	update public.vtt_scenes
	set is_active = true, arrival_x_ratio = p_arrival_x, arrival_y_ratio = p_arrival_y
	where id = p_scene_id
		and campaign_id = v_campaign_id;

	get diagnostics v_updated = row_count;
	if v_updated <> 1 then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	return p_scene_id;
end;
$$;


revoke all on function public.publish_scene_at(uuid, double precision, double precision) from public, anon;
grant execute on function public.publish_scene_at(uuid, double precision, double precision) to authenticated;

create or replace function public.publish_scene(p_scene_id uuid)
returns uuid
language sql
security invoker
set search_path = ''
as $$
	select public.publish_scene_at(p_scene_id, null, null);
$$;

create or replace function public.vtt_clear_studio_environment_on_map_change()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
	if new.map_image_url is distinct from old.map_image_url
		or new.width is distinct from old.width
		or new.height is distinct from old.height
	then
		new.studio_environment := null;
		new.studio_furniture := null;
		new.studio_water := null;
		new.studio_surface_effects := null;
		new.arrival_x_ratio := null;
		new.arrival_y_ratio := null;
	end if;
	return new;
end;
$$;
