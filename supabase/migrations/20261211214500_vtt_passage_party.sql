-- Keep independent sheets tied to the same token when its owner takes it to
-- another scene in the campaign.
create or replace function public.guard_vtt_token_independent_sheet()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if new.has_independent_sheet is distinct from old.has_independent_sheet
		or (
			old.has_independent_sheet and new.scene_id is distinct from old.scene_id
			and not exists (
				select 1 from public.vtt_scenes source
				join public.vtt_scenes destination on destination.campaign_id = source.campaign_id
				where source.id = old.scene_id and destination.id = new.scene_id
					and public.user_campaign_role(source.campaign_id) = 'owner'
			)
		)
	then
		raise exception 'A ficha independente pertence a este token e à sua campanha.' using errcode = '23514';
	end if;
	return new;
end;
$$;

create function public.vtt_move_independent_sheet_with_token()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
	update public.vtt_token_sheets
	set scene_id = new.scene_id, updated_at = now()
	where token_id = new.id;
	if not found then
		raise exception 'A ficha independente deste token não está disponível.' using errcode = '23514';
	end if;
	return new;
end;
$$;
revoke all on function public.vtt_move_independent_sheet_with_token() from public, anon, authenticated;
create trigger vtt_move_independent_sheet_with_token
after update of scene_id on public.vtt_tokens
for each row
when (new.has_independent_sheet and new.scene_id is distinct from old.scene_id)
execute function public.vtt_move_independent_sheet_with_token();

-- Hold the token in its scene until the initiative write commits.
create or replace function public.vtt_combatants_same_scene()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
	perform 1
	from public.vtt_tokens token
	where token.id = new.token_id and token.scene_id = new.scene_id
	for share;
	if not found then
		raise exception 'O token não pertence à cena do combatente.' using errcode = '23514';
	end if;
	return new;
end;
$$;

create function public.vtt_publish_passage_party(
	p_source_id uuid,
	p_scene_id uuid,
	p_arrival_x double precision,
	p_arrival_y double precision,
	p_positions jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
	v_campaign uuid;
	v_destination public.vtt_scenes;
	v_count int;
	v_updated int;
begin
	select source.campaign_id into v_campaign
	from public.vtt_scenes source
	where source.id = p_source_id;

	if auth.uid() is null or v_campaign is null
		or public.user_campaign_role(v_campaign) is distinct from 'owner'
	then
		raise exception 'Só o mestre pode levar tokens pela passagem.' using errcode = '42501';
	end if;

	perform 1 from public.campaigns where id = v_campaign for update;
	if not found then
		raise exception 'A campanha não está disponível.' using errcode = '42501';
	end if;

	select destination.* into v_destination
	from public.vtt_scenes destination
	join public.vtt_scene_passages passage on passage.destination_scene_id = destination.id
	where destination.id = p_scene_id and destination.campaign_id = v_campaign
		and passage.scene_id = p_source_id
		and exists (
			select 1 from public.vtt_scenes source
			where source.id = p_source_id and source.campaign_id = v_campaign
		)
	limit 1
	for update of destination;
	if not found then
		raise exception 'A passagem entre essas cenas não está disponível.' using errcode = '42501';
	end if;

	if jsonb_typeof(p_positions) is distinct from 'array' then
		raise exception 'Posições de chegada inválidas.' using errcode = '22023';
	end if;
	v_count := jsonb_array_length(p_positions);
	if v_count not between 1 and 16 or p_arrival_x is null or p_arrival_y is null
		or exists (
			select 1 from jsonb_to_recordset(p_positions) as position(id uuid, x double precision, y double precision)
			where position.id is null or position.x is null or position.y is null
				or not (
					position.x between 0 and v_destination.width * v_destination.map_scale
					and position.y between 0 and v_destination.height * v_destination.map_scale
				)
		)
		or (select count(distinct position.id) from jsonb_to_recordset(p_positions) as position(id uuid)) <> v_count
	then
		raise exception 'Posições de chegada inválidas.' using errcode = '22023';
	end if;

	perform 1
	from public.vtt_tokens token
	join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = token.id
	where token.scene_id = p_source_id
	order by token.id
	for no key update of token;

	if exists (
		select 1 from public.vtt_combatants combatant
		join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = combatant.token_id
		where combatant.scene_id = p_source_id
	) then
		raise exception 'Retire os tokens da iniciativa antes de seguir pela passagem.' using errcode = '23514';
	end if;

	update public.vtt_tokens token
	set scene_id = p_scene_id, x = position.x, y = position.y
	from jsonb_to_recordset(p_positions) as position(id uuid, x double precision, y double precision)
	where token.id = position.id and token.scene_id = p_source_id and token.layer = 'token'
		and not token.is_locked and not token.is_hidden;
	get diagnostics v_updated = row_count;
	if v_updated <> v_count then
		raise exception 'A seleção de tokens mudou. Selecione o grupo novamente.' using errcode = '40001';
	end if;

	return public.publish_scene_at(p_scene_id, p_arrival_x, p_arrival_y);
end;
$$;
revoke all on function public.vtt_publish_passage_party(uuid, uuid, double precision, double precision, jsonb) from public, anon;
grant execute on function public.vtt_publish_passage_party(uuid, uuid, double precision, double precision, jsonb) to authenticated;
