begin;

alter table public.vtt_scene_passages
	add column player_visible boolean not null default false;

grant update (player_visible) on public.vtt_scene_passages to authenticated;

-- Publish only the nearby entrance. The destination and unpublished entrances
-- stay under the owner-only policy on the underlying table.
create function public.vtt_player_passages(p_scene_id uuid, p_token_id uuid)
returns table (id uuid, label text, x_ratio double precision, y_ratio double precision)
language sql stable security definer set search_path = ''
as $$
	select passage.id, passage.label, passage.x_ratio, passage.y_ratio
	from public.vtt_scenes scene
	join public.vtt_scene_passages passage on passage.scene_id = scene.id
	join public.vtt_tokens token on token.scene_id = scene.id and token.id = p_token_id
	cross join lateral (
		select point(token.x, token.y) as origin,
			point(
				passage.x_ratio * scene.width * scene.map_scale,
				passage.y_ratio * scene.height * scene.map_scale
			) as entrance
	) coordinates
	where scene.id = p_scene_id
		and public.vtt_player_discovery_scene(scene.id)
		and passage.player_visible
		and token.layer = 'token' and not token.is_hidden and not token.is_locked
		and (token.hp_current is null or token.hp_current > 0)
		and (
			token.controlled_by @> jsonb_build_array(auth.uid()::text)
			or exists (
				select 1 from public.characters character
				where character.id = token.character_id
					and (character.user_id = auth.uid() or character.created_by = auth.uid())
			)
		)
		and (coordinates.origin <-> coordinates.entrance) <= scene.grid_size * 1.5
		and public.vtt_discovery_has_sight(scene.id, coordinates.origin, coordinates.entrance)
		and (
			not scene.fog_enabled
			or public.vtt_fog_discovery_revealed(
				(select revealed_paths from public.vtt_fog_states where scene_id = scene.id),
				coordinates.entrance
			)
			or (scene.fog_exploration and public.vtt_discovery_can_see(
				scene, token, coordinates.origin, coordinates.entrance
			))
		)
	order by passage.label, passage.id;
$$;

revoke all on function public.vtt_player_passages(uuid, uuid) from public, anon, authenticated;
grant execute on function public.vtt_player_passages(uuid, uuid) to authenticated;

-- The public scene revision carries no passage content. A private entrance
-- that stays private does not invalidate the player's view.
create trigger vtt_player_passage_insert
after insert on public.vtt_scene_passages
for each row when (new.player_visible)
execute function public.vtt_bump_discovery_revision();

create trigger vtt_player_passage_update
after update on public.vtt_scene_passages
for each row when (
	old.player_visible is distinct from new.player_visible
	or (new.player_visible and (
		old.label is distinct from new.label
		or old.x_ratio is distinct from new.x_ratio
		or old.y_ratio is distinct from new.y_ratio
	))
)
execute function public.vtt_bump_discovery_revision();

create trigger vtt_player_passage_delete
after delete on public.vtt_scene_passages
for each row when (old.player_visible)
execute function public.vtt_bump_discovery_revision();

commit;
