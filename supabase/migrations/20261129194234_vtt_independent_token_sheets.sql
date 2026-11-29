begin;

alter table public.vtt_tokens add column has_independent_sheet boolean not null default false;
alter table public.vtt_tokens add constraint vtt_token_independent_sheet_unlinked
	check (not has_independent_sheet or (character_id is null and npc_id is null));

-- The marker and scene stay paired with the sheet created by the clone RPC.
create function public.guard_vtt_token_independent_sheet() returns trigger
language plpgsql set search_path = ''
as $$
begin
	if new.has_independent_sheet is distinct from old.has_independent_sheet
		or (old.has_independent_sheet and new.scene_id is distinct from old.scene_id) then
		raise exception 'A ficha independente pertence a este token e cena.' using errcode = '23514';
	end if;
	return new;
end;
$$;
revoke all on function public.guard_vtt_token_independent_sheet() from public, anon, authenticated;
create trigger guard_vtt_token_independent_sheet
	before update of has_independent_sheet, scene_id on public.vtt_tokens
	for each row execute function public.guard_vtt_token_independent_sheet();

create table public.vtt_token_sheets (
	token_id uuid primary key references public.vtt_tokens(id) on delete cascade,
	scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
	data jsonb not null check (jsonb_typeof(data) = 'object'),
	updated_at timestamptz not null default now()
);
create index vtt_token_sheets_scene_id on public.vtt_token_sheets(scene_id);
alter table public.vtt_token_sheets enable row level security;
revoke all on public.vtt_token_sheets from anon, authenticated;
grant select, insert on public.vtt_token_sheets to authenticated;
grant update (data, updated_at) on public.vtt_token_sheets to authenticated;

create policy "Staff read token sheets" on public.vtt_token_sheets for select using (
	exists (
		select 1 from public.vtt_scenes s join public.memberships m on m.campaign_id = s.campaign_id
		where s.id = vtt_token_sheets.scene_id and m.user_id = auth.uid() and m.role in ('owner', 'editor')
	)
);
create policy "Staff insert token sheets" on public.vtt_token_sheets for insert with check (
	public.user_scene_campaign_role(scene_id) in ('owner', 'editor')
	and exists (
		select 1 from public.vtt_tokens t
		where t.id = token_id and t.scene_id = vtt_token_sheets.scene_id and t.has_independent_sheet
	)
);
create policy "Staff update token sheets" on public.vtt_token_sheets for update
	using (public.user_scene_campaign_role(scene_id) in ('owner', 'editor'))
	with check (public.user_scene_campaign_role(scene_id) in ('owner', 'editor'));

create or replace function public.create_vtt_token_clone(p_token jsonb, p_sheet jsonb)
returns setof public.vtt_tokens
language plpgsql security invoker set search_path = ''
as $$
declare
	input public.vtt_tokens := jsonb_populate_record(null::public.vtt_tokens, p_token);
	saved public.vtt_tokens;
begin
	if public.user_scene_campaign_role(input.scene_id) not in ('owner', 'editor')
		or public.user_scene_campaign_role(input.scene_id) is null then
		raise exception 'Só mestres podem clonar tokens.' using errcode = '42501';
	end if;
	insert into public.vtt_tokens (
		scene_id, name, avatar_url, layer, x, y, size_cells, rotation, hp_current, hp_max,
		temp_hp, elevation, conditions, auras, vision_range, is_locked, is_hidden, controlled_by, has_independent_sheet
	) values (
		input.scene_id, input.name, input.avatar_url, input.layer, input.x, input.y, input.size_cells,
		input.rotation, input.hp_current, input.hp_max, input.temp_hp, input.elevation, input.conditions,
		input.auras, input.vision_range, false, input.is_hidden, '[]'::jsonb, true
	) returning * into saved;

	insert into public.vtt_token_sheets (token_id, scene_id, data)
	values (saved.id, saved.scene_id, p_sheet - array['id', 'createdBy', 'sharedWith', 'entityLinks']);
	return next saved;
end;
$$;

create or replace function public.patch_vtt_token_sheet(p_token_id uuid, p_patch jsonb, p_removed_keys text[])
returns setof public.vtt_token_sheets
language sql security invoker set search_path = ''
as $$
	update public.vtt_token_sheets
	set data = (data - coalesce(p_removed_keys, '{}'::text[])) || p_patch, updated_at = now()
	where token_id = p_token_id and jsonb_typeof(p_patch) = 'object'
	returning *;
$$;

revoke all on function public.create_vtt_token_clone(jsonb, jsonb) from public, anon;
revoke all on function public.patch_vtt_token_sheet(uuid, jsonb, text[]) from public, anon;
grant execute on function public.create_vtt_token_clone(jsonb, jsonb) to authenticated;
grant execute on function public.patch_vtt_token_sheet(uuid, jsonb, text[]) to authenticated;

do $$
begin
	if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
		alter publication supabase_realtime add table public.vtt_token_sheets;
	end if;
end;
$$;

commit;
