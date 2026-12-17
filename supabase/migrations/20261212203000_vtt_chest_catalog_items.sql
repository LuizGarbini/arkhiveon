begin;

-- Preserva o identificador depois de uma remoção para evitar entregar uma
-- recompensa avulsa se o mestre esperava um item com regras.
alter table public.vtt_scene_discoveries
	add column reward_item_id uuid
	check (reward_item_id is null or kind = 'treasure');

create or replace function public.vtt_claim_discovery_reward(p_scene_id uuid, p_discovery_id uuid, p_token_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_user uuid := auth.uid();
	v_discovery public.vtt_scene_discoveries;
	v_attempt public.vtt_discovery_attempts;
	v_character public.characters;
	v_inventory jsonb;
	v_entry jsonb;
	v_item public.items;
	v_weight numeric;
	v_weight_text text;
begin
	if not public.vtt_player_discovery_scene(p_scene_id) then
		raise exception 'Tesouro indisponível.' using errcode = '42501';
	end if;

	-- Lock the discovery before checking or changing the single-winner claim.
	select * into v_discovery from public.vtt_scene_discoveries
	where scene_id = p_scene_id and id = p_discovery_id and kind = 'treasure'
	for update;
	if not found then
		raise exception 'Tesouro indisponível.' using errcode = '42501';
	end if;

	select a.* into v_attempt from public.vtt_discovery_attempts a
	where a.discovery_id = p_discovery_id and a.user_id = v_user and a.found;
	if not found then
		raise exception 'Encontre o tesouro antes de recolhê-lo.' using errcode = '42501';
	end if;
	if v_attempt.reward_claimed then
		return jsonb_build_object('status', 'claimed');
	end if;
	if exists (select 1 from public.vtt_discovery_attempts
		where discovery_id = p_discovery_id and reward_claimed) then
		return jsonb_build_object('status', 'taken');
	end if;
	if not public.vtt_discovery_within_reach(v_discovery, p_token_id) then
		raise exception 'Aproxime seu token do tesouro para recolhê-lo.' using errcode = '42501';
	end if;

	select c.* into v_character
	from public.vtt_tokens t
	join public.vtt_scenes s on s.id = t.scene_id
	join public.characters c on c.id = t.character_id and c.campaign_id = s.campaign_id
	where t.id = p_token_id and t.scene_id = p_scene_id and c.created_by = v_user
	for update of c;
	if not found then
		raise exception 'Selecione um token ligado à ficha que você criou nesta campanha.' using errcode = '42501';
	end if;

	v_inventory := v_character.data->'inventoryList';
	if jsonb_typeof(v_inventory) is distinct from 'array' then
		v_inventory := '[]'::jsonb;
	end if;
	v_entry := jsonb_build_object(
		'id', gen_random_uuid(), 'name', v_discovery.reward_name,
		'quantity', v_discovery.reward_quantity, 'weightLbs', 0,
		'location', 'backpack', 'category', 'treasure', 'description', v_discovery.body
	);
	if v_discovery.reward_item_id is not null then
		-- O executor ignora RLS, então o item precisa estar publicado para os
		-- jogadores desta campanha antes de qualquer dado entrar na ficha.
		select i.* into v_item
		from public.items i
		join public.campaigns c on c.world_id = i.world_id
		where c.id = v_character.campaign_id and i.id = v_discovery.reward_item_id
			and i.visibility = 'public'
			and coalesce(i.data->>'share', 'table') in ('table', 'players')
			and (i.publication_scope = 'global'
				or (i.publication_scope = 'restricted' and c.id = any(i.campaign_ids)))
		for share of i;
		if not found then
			raise exception 'O item do acervo ficou indisponível. Peça ao mestre para revisar a recompensa.' using errcode = '42501';
		end if;
		v_weight_text := coalesce(v_item.data->>'weight', '');
		v_weight := coalesce(replace(substring(left(v_weight_text, 100) from '[0-9]+(?:[.,][0-9]+)?'), ',', '.')::numeric, 0);
		if v_weight_text ~* 'kg' then
			v_weight := round(v_weight * 2.2046, 1);
		end if;
		v_entry := v_entry || jsonb_build_object(
			'campaignItemId', v_item.id, 'name', v_item.name, 'weightLbs', v_weight
		);
	end if;
	v_inventory := v_inventory || jsonb_build_array(v_entry);
	update public.characters set data = jsonb_set(
		case when jsonb_typeof(v_character.data) = 'object' then v_character.data else '{}'::jsonb end,
		'{inventoryList}', v_inventory, true
	) where id = v_character.id;
	update public.vtt_discovery_attempts set reward_claimed = true
	where discovery_id = p_discovery_id and user_id = v_user;

	insert into public.vtt_scene_discovery_revisions (scene_id) values (p_scene_id)
	on conflict (scene_id) do update set revision = public.vtt_scene_discovery_revisions.revision + 1;
	return jsonb_build_object('status', 'claimed');
end;
$$;

commit;
