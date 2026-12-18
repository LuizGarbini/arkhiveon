begin;

-- Prepared encounters can safely retry the same token and sheet after a lost response.
create function public.create_vtt_token_clone(p_token jsonb, p_sheet jsonb, p_retry_id uuid)
returns setof public.vtt_tokens
language plpgsql security invoker set search_path = ''
as $$
declare
	input public.vtt_tokens := jsonb_populate_record(null::public.vtt_tokens, p_token);
	saved public.vtt_tokens;
begin
	if public.user_scene_campaign_role(input.scene_id) not in ('owner', 'editor')
		or public.user_scene_campaign_role(input.scene_id) is null then
		raise exception 'Só mestres podem criar fichas independentes.' using errcode = '42501';
	end if;

	insert into public.vtt_tokens (
		id, scene_id, name, avatar_url, layer, x, y, size_cells, rotation, hp_current, hp_max,
		temp_hp, elevation, conditions, auras, vision_range, is_locked, is_hidden, controlled_by,
		has_independent_sheet, miniature_style
	) values (
		coalesce(p_retry_id, gen_random_uuid()), input.scene_id, input.name, input.avatar_url,
		input.layer, input.x, input.y, input.size_cells, input.rotation, input.hp_current, input.hp_max,
		input.temp_hp, input.elevation, input.conditions, input.auras, input.vision_range,
		false, input.is_hidden, '[]'::jsonb, true, input.miniature_style
	) on conflict (id) do nothing returning * into saved;

	if not found then
		select t.* into saved
		from public.vtt_tokens t
		join public.vtt_token_sheets sheet on sheet.token_id = t.id and sheet.scene_id = t.scene_id
		where t.id = p_retry_id and t.scene_id = input.scene_id and t.has_independent_sheet;
		if not found then
			raise exception 'O identificador pertence a outro token.' using errcode = '23505';
		end if;
		return next saved;
		return;
	end if;

	insert into public.vtt_token_sheets (token_id, scene_id, data)
	values (saved.id, saved.scene_id, p_sheet - array['id', 'createdBy', 'sharedWith', 'entityLinks']);
	return next saved;
end;
$$;

revoke all on function public.create_vtt_token_clone(jsonb, jsonb, uuid) from public, anon;
grant execute on function public.create_vtt_token_clone(jsonb, jsonb, uuid) to authenticated;

create or replace function public.create_vtt_token_clone(p_token jsonb, p_sheet jsonb)
returns setof public.vtt_tokens
language sql security invoker set search_path = ''
as $$
	select * from public.create_vtt_token_clone(p_token, p_sheet, null::uuid);
$$;

commit;
