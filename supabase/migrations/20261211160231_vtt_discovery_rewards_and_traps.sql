begin;

alter table public.vtt_scene_discoveries
	add column kind text not null default 'letter' check (kind in ('letter', 'treasure', 'trap')),
	add column reward_name text check (char_length(btrim(reward_name)) between 1 and 120),
	add column reward_quantity integer not null default 1 check (reward_quantity between 1 and 99),
	add column trap_consequence text check (char_length(btrim(trap_consequence)) between 1 and 6000),
	add constraint vtt_discoveries_kind_fields check (
		(kind <> 'treasure' or reward_name is not null)
		and (kind <> 'trap' or trap_consequence is not null)
	);

alter table public.vtt_discovery_attempts
	add column triggered_body text,
	add column reward_claimed boolean not null default false;

create unique index vtt_discovery_single_reward
	on public.vtt_discovery_attempts (discovery_id) where reward_claimed;

-- Reveal rewards only after a success and never expose the other claimant's identity.
create function public.vtt_discovery_reward(
	p_discovery public.vtt_scene_discoveries,
	p_attempt public.vtt_discovery_attempts
)
returns jsonb
language sql stable set search_path = ''
as $$
	select case when p_attempt.found and p_discovery.kind = 'treasure' then
		jsonb_build_object(
			'name', p_discovery.reward_name,
			'quantity', p_discovery.reward_quantity,
			'status', case
				when p_attempt.reward_claimed then 'claimed'
				when exists (
					select 1 from public.vtt_discovery_attempts a
					where a.discovery_id = p_discovery.id and a.reward_claimed
				) then 'taken'
				else 'available'
			end
		)
	end;
$$;

create or replace function public.vtt_discoveries_for_player(p_scene_id uuid, p_token_id uuid default null)
returns jsonb
language sql stable security definer set search_path = ''
as $$
	select coalesce(jsonb_agg(
		jsonb_build_object(
			'id', clue.id,
			'label', clue.label,
			'hint', clue.hint,
			'skill', clue.skill,
			'x_ratio', case when access.nearby then clue.x_ratio end,
			'y_ratio', case when access.nearby then clue.y_ratio end,
			'nearby', access.nearby,
			'found', coalesce(a.found, false),
			'kind', case when a.triggered_body is not null then 'trap' when a.found then clue.kind end,
			'triggered', a.triggered_body is not null,
			'title', case when a.triggered_body is not null then 'Armadilha acionada'
				when a.found then clue.title end,
			'body', coalesce(a.triggered_body, case when a.found then clue.body end),
			'total', a.total,
			'reward', public.vtt_discovery_reward(clue, a)
		) order by clue.created_at, clue.id
	), '[]'::jsonb)
	from public.vtt_scene_discoveries clue
	left join public.vtt_discovery_attempts a
		on a.discovery_id = clue.id and a.user_id = auth.uid()
	cross join lateral (
		select a.triggered_body is null and public.vtt_discovery_within_reach(clue, p_token_id) as nearby
	) access
	where clue.scene_id = p_scene_id
		and public.vtt_player_discovery_scene(p_scene_id)
		and ((a.found is distinct from false and access.nearby) or a.found or a.triggered_body is not null);
$$;

create or replace function public.vtt_attempt_discovery(
	p_scene_id uuid,
	p_discovery_id uuid,
	p_token_id uuid,
	p_total integer default null,
	p_modifier integer default 0
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_discovery public.vtt_scene_discoveries;
	v_attempt public.vtt_discovery_attempts;
	v_die integer;
	v_total integer;
begin
	if not public.vtt_player_discovery_scene(p_scene_id) then
		raise exception 'Pista indisponível.' using errcode = '42501';
	end if;

	select * into v_discovery
	from public.vtt_scene_discoveries
	where id = p_discovery_id and scene_id = p_scene_id
	for share;

	if not found or not public.vtt_discovery_within_reach(v_discovery, p_token_id) then
		raise exception 'Pista indisponível.' using errcode = '42501';
	end if;

	if p_total is null then
		if p_modifier is null or p_modifier not between -99 and 99 then
			raise exception 'Modificador inválido.' using errcode = '22023';
		end if;
		v_die := floor(random() * 20)::integer + 1;
		v_total := v_die + p_modifier;
	elsif p_total between -999 and 999 then
		v_total := p_total;
	else
		raise exception 'Total inválido.' using errcode = '22023';
	end if;

	insert into public.vtt_discovery_attempts (discovery_id, user_id, total, die, found, triggered_body)
	values (p_discovery_id, auth.uid(), v_total, v_die, v_total >= v_discovery.difficulty,
		case when v_discovery.kind = 'trap' and v_total < v_discovery.difficulty then v_discovery.trap_consequence end
	)
	on conflict (discovery_id, user_id) do nothing
	returning * into v_attempt;

	if not found then
		select * into strict v_attempt from public.vtt_discovery_attempts
		where discovery_id = p_discovery_id and user_id = auth.uid();
	end if;

	return jsonb_build_object(
		'found', v_attempt.found,
		'total', v_attempt.total,
		'die', v_attempt.die,
		'kind', case when v_attempt.triggered_body is not null then 'trap' when v_attempt.found then v_discovery.kind end,
		'triggered', v_attempt.triggered_body is not null,
		'title', case when v_attempt.triggered_body is not null then 'Armadilha acionada'
			when v_attempt.found then v_discovery.title end,
		'body', coalesce(v_attempt.triggered_body, case when v_attempt.found then v_discovery.body end),
		'reward', public.vtt_discovery_reward(v_discovery, v_attempt)
	);
end;
$$;

create function public.vtt_claim_discovery_reward(p_scene_id uuid, p_discovery_id uuid, p_token_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_user uuid := auth.uid();
	v_discovery public.vtt_scene_discoveries;
	v_attempt public.vtt_discovery_attempts;
	v_character public.characters;
	v_inventory jsonb;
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
	v_inventory := v_inventory || jsonb_build_array(jsonb_build_object(
		'id', gen_random_uuid(), 'name', v_discovery.reward_name,
		'quantity', v_discovery.reward_quantity, 'weightLbs', 0,
		'location', 'backpack', 'category', 'treasure', 'description', v_discovery.body
	));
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

revoke all on function public.vtt_discovery_reward(public.vtt_scene_discoveries, public.vtt_discovery_attempts),
	public.vtt_claim_discovery_reward(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.vtt_claim_discovery_reward(uuid, uuid, uuid) to authenticated;

commit;
