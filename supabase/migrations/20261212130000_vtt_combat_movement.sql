begin;

alter table public.vtt_scenes add column combat_id uuid;
alter table public.vtt_token_moves add column combat_id uuid;

create function public.vtt_scene_combat_id()
returns trigger language plpgsql set search_path = ''
as $$
begin
	if new.combat_round is null then
		new.combat_id := null;
	elsif old.combat_id is null or old.combat_round is null then
		new.combat_id := gen_random_uuid();
	else
		new.combat_id := old.combat_id;
	end if;
	return new;
end;
$$;

create trigger vtt_scenes_combat_id
before update of combat_round, combat_id on public.vtt_scenes
for each row execute function public.vtt_scene_combat_id();

update public.vtt_scenes set combat_round = combat_round where combat_round is not null;

create policy "Players can read movement of their combat tokens" on public.vtt_token_moves
for select to authenticated using (
	combat_id is not null
	and exists (
		select 1
		from public.vtt_scenes s
		join public.memberships m on m.campaign_id = s.campaign_id
		join public.vtt_tokens t on t.scene_id = s.id
		where s.id = vtt_token_moves.scene_id and s.is_active
			and s.combat_id = vtt_token_moves.combat_id
			and m.user_id = auth.uid() and m.role = 'viewer'
			and t.id = vtt_token_moves.token_id
			and t.layer = 'token' and not t.is_hidden
			and (
				t.controlled_by @> jsonb_build_array(auth.uid()::text)
				or (not t.has_independent_sheet and exists (
					select 1 from public.characters c
					where c.id = t.character_id
						and (c.user_id = auth.uid() or c.created_by = auth.uid())
				))
			)
	)
);

commit;
