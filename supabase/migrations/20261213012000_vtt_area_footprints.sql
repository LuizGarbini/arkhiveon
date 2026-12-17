create table public.vtt_save_area_footprints (
	scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
	batch_id uuid not null,
	footprint jsonb not null,
	primary key (scene_id, batch_id)
);
alter table public.vtt_save_area_footprints enable row level security;
revoke all on public.vtt_save_area_footprints from public, anon, authenticated;
grant select on public.vtt_save_area_footprints to authenticated;
create policy "Owner reads the original area"
	on public.vtt_save_area_footprints for select to authenticated
	using (exists (
		select 1 from public.vtt_scenes scene
		where scene.id = vtt_save_area_footprints.scene_id and public.user_campaign_role(scene.campaign_id) = 'owner'
	));

create function public.request_vtt_saves(
	p_scene_id uuid, p_batch_id uuid, p_ids uuid[], p_ability text, p_dc integer, p_label text,
	p_footprint jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
	if jsonb_typeof(p_footprint) is distinct from 'object'
		or octet_length(p_footprint::text) > 6000
		or jsonb_typeof(p_footprint->'points') is distinct from 'array'
		or jsonb_typeof(p_footprint->'origin') is distinct from 'object'
	then
		raise exception 'O contorno da área está inválido.' using errcode = '22023';
	end if;
	if jsonb_array_length(p_footprint->'points') not between 3 and 64 or exists (
		select 1 from jsonb_array_elements(
			(p_footprint->'points') || jsonb_build_array(p_footprint->'origin')
		) point
		where case
			when jsonb_typeof(point->'x') = 'number' and jsonb_typeof(point->'y') = 'number'
				then abs((point->>'x')::numeric) > 1000000 or abs((point->>'y')::numeric) > 1000000
			else true
		end
	) then
		raise exception 'O contorno da área está inválido.' using errcode = '22023';
	end if;

	perform public.request_vtt_saves(p_scene_id, p_batch_id, p_ids, p_ability, p_dc, p_label);
	insert into public.vtt_save_area_footprints (scene_id, batch_id, footprint)
	values (p_scene_id, p_batch_id, p_footprint)
	on conflict (scene_id, batch_id) do nothing;
end;
$$;

revoke all on function public.request_vtt_saves(uuid, uuid, uuid[], text, integer, text, jsonb)
	from public, anon;
grant execute on function public.request_vtt_saves(uuid, uuid, uuid[], text, integer, text, jsonb)
	to authenticated;
