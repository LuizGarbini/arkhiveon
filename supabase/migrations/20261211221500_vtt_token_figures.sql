-- The appearance override belongs to the scene token and uses its existing edit rules.
alter table public.vtt_tokens
    add column miniature_style text
    constraint vtt_tokens_miniature_style_check
    check (miniature_style in ('traveler', 'scout', 'guard', 'mystic'));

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
		temp_hp, elevation, conditions, auras, vision_range, is_locked, is_hidden, controlled_by, has_independent_sheet, miniature_style
	) values (
		input.scene_id, input.name, input.avatar_url, input.layer, input.x, input.y, input.size_cells,
		input.rotation, input.hp_current, input.hp_max, input.temp_hp, input.elevation, input.conditions,
		input.auras, input.vision_range, false, input.is_hidden, '[]'::jsonb, true, input.miniature_style
	) returning * into saved;

	insert into public.vtt_token_sheets (token_id, scene_id, data)
	values (saved.id, saved.scene_id, p_sheet - array['id', 'createdBy', 'sharedWith', 'entityLinks']);
	return next saved;
end;
$$;
