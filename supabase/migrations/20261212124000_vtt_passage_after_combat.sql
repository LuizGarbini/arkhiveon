-- Encerrar o combate libera os tokens selecionados para a travessia.
create or replace function public.vtt_publish_passage_party(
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
	v_round integer;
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

	-- Serializa a passagem com o início e o encerramento do combate.
	select combat_round into v_round
	from public.vtt_scenes
	where id = p_source_id and campaign_id = v_campaign
	for no key update;
	if not found then
		raise exception 'A cena de origem não está disponível.' using errcode = '42501';
	end if;

	select destination.* into v_destination
	from public.vtt_scenes destination
	join public.vtt_scene_passages passage on passage.destination_scene_id = destination.id
	where destination.id = p_scene_id and destination.campaign_id = v_campaign
		and passage.scene_id = p_source_id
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

	-- Edições de iniciativa bloqueiam o combatente antes do token.
	perform 1
	from public.vtt_combatants combatant
	join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = combatant.token_id
	where combatant.scene_id = p_source_id
	order by combatant.id
	for update of combatant;

	perform 1
	from public.vtt_tokens token
	join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = token.id
	where token.scene_id = p_source_id
	order by token.id
	for no key update of token;

	if v_round is not null then
		if exists (
			select 1 from public.vtt_combatants combatant
			join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = combatant.token_id
			where combatant.scene_id = p_source_id
		) then
			raise exception 'Encerre o combate antes de levar pela passagem os tokens que estão na iniciativa.'
				using errcode = '23514';
		end if;
	else
		-- Só saem da fila os tokens que estão mudando de cena.
		delete from public.vtt_combatants combatant
		using jsonb_to_recordset(p_positions) as position(id uuid)
		where combatant.scene_id = p_source_id and combatant.token_id = position.id;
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
