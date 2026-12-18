begin;

-- The public appearance can only refer to a chest already in the scene artwork.
-- Neither loot, discovery IDs, nor the finder are included in this response.
create function public.vtt_scene_open_chests(p_scene_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
	select coalesce(
		jsonb_agg(distinct jsonb_build_object('x', d.x_ratio, 'y', d.y_ratio)),
		'[]'::jsonb
	)
	from public.vtt_scenes s
	join public.vtt_scene_discoveries d on d.scene_id = s.id and d.kind = 'treasure'
	where s.id = p_scene_id
		and auth.uid() is not null
		and (public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
			or (s.is_active and public.user_campaign_role(s.campaign_id) = 'viewer'))
		and exists (
			select 1 from jsonb_array_elements(s.studio_furniture) as placement(item)
			where placement.item->>'kind' = 'chest'
				and placement.item->'point' @> jsonb_build_object('x', d.x_ratio, 'y', d.y_ratio)
		)
		and exists (
			select 1 from public.vtt_discovery_attempts a where a.discovery_id = d.id and a.found
		);
$$;

create function public.vtt_notify_open_chest()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
	insert into public.vtt_scene_discovery_revisions (scene_id)
	select d.scene_id from public.vtt_scene_discoveries d
	where d.id = new.discovery_id and d.kind = 'treasure'
	on conflict (scene_id) do update
		set revision = public.vtt_scene_discovery_revisions.revision + 1;
	return null;
end;
$$;

create trigger vtt_notify_open_chest
	after insert on public.vtt_discovery_attempts
	for each row when (new.found)
	execute function public.vtt_notify_open_chest();

revoke all on function public.vtt_scene_open_chests(uuid), public.vtt_notify_open_chest()
	from public, anon, authenticated;
grant execute on function public.vtt_scene_open_chests(uuid) to authenticated;

commit;
