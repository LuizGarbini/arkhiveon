-- A rolagem no histórico e a entrada na iniciativa confirmam juntas.
create function public.vtt_roll_initiative(p_scene_id uuid, p_tokens jsonb)
returns setof public.vtt_combatants
language plpgsql security definer set search_path = ''
as $$
declare
	v_campaign uuid;
	v_active boolean;
	v_request record;
	v_token public.vtt_tokens;
	v_combatant public.vtt_combatants;
	v_sort integer;
	v_total integer;
begin
	select campaign_id into v_campaign from public.vtt_scenes where id = p_scene_id;
	if public.vtt_require_member(v_campaign) not in ('owner', 'editor') then
		raise exception 'Só o mestre ou co-mestre pode rolar para a iniciativa.'
			using errcode = '42501';
	end if;
	if jsonb_typeof(p_tokens) is distinct from 'array'
		or jsonb_array_length(p_tokens) not between 1 and 500 then
		raise exception 'Seleção de iniciativa inválida.' using errcode = '22023';
	end if;

	-- Mesma ordem de locks de publish_scene. A publicação não pode mudar
	-- entre checar a visibilidade e gravar o histórico.
	perform 1 from public.campaigns where id = v_campaign for update;
	select is_active into v_active from public.vtt_scenes
	where id = p_scene_id and campaign_id = v_campaign for share;
	if not found then
		raise exception 'Cena indisponível.' using errcode = '42501';
	end if;
	select coalesce(max(sort_key), -1) into v_sort from public.vtt_combatants
	where scene_id = p_scene_id;

	for v_request in
		select token_id, modifier, dex
		from rows from (jsonb_to_recordset(p_tokens) as (token_id uuid, modifier integer, dex integer))
			with ordinality as requested(token_id, modifier, dex, ordinal)
		order by ordinal
	loop
		select * into v_token from public.vtt_tokens
		where id = v_request.token_id and scene_id = p_scene_id and layer <> 'map'
		for share;
		if not found then
			raise exception 'Token indisponível nesta cena.' using errcode = '22023';
		end if;
		if v_request.modifier is null or v_request.modifier not between -51 and 99 then
			raise exception 'Modificador de iniciativa inválido.' using errcode = '22023';
		end if;

		select * into v_combatant from public.vtt_combatants
		where scene_id = p_scene_id and token_id = v_token.id;
		if found then
			return next v_combatant;
			continue;
		end if;

		-- Rolagem privada não publica nem a existência da entrada no feed.
		if v_active and not v_token.is_hidden and v_token.layer <> 'gm' then
			v_total := (public.roll_dice(
				v_campaign, p_scene_id, '1d20' ||
					case when v_request.modifier >= 0 then '+' else '' end ||
					v_request.modifier::text,
				false, 'Iniciativa · ' || left(v_token.name, 67), null
			)->>'total')::integer;
		else
			v_total := floor(random() * 20)::integer + 1 + v_request.modifier;
		end if;

		v_sort := v_sort + 1;
		insert into public.vtt_combatants (scene_id, token_id, initiative, dex, sort_key)
		values (p_scene_id, v_token.id, v_total, v_request.dex, v_sort)
		returning * into v_combatant;
		return next v_combatant;
	end loop;
end;
$$;

revoke all on function public.vtt_roll_initiative(uuid, jsonb) from public, anon;
grant execute on function public.vtt_roll_initiative(uuid, jsonb) to authenticated;
