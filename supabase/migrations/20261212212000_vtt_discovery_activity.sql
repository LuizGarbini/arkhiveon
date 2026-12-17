begin;

-- Tentativas antigas não têm horário registrado e ficam fora do histórico.
alter table public.vtt_discovery_attempts
	add column scene_id uuid references public.vtt_scenes(id) on delete cascade,
	add column actor_name text,
	add column attempted_at timestamptz;

create index vtt_discovery_attempts_scene_activity_idx
	on public.vtt_discovery_attempts (scene_id, attempted_at desc)
	where attempted_at is not null;

grant select on public.vtt_discovery_attempts to authenticated;
create policy "Staff read discovery activity"
	on public.vtt_discovery_attempts for select to authenticated
	using (scene_id is not null and public.user_scene_campaign_role(scene_id) in ('owner', 'editor'));

-- Realtime divulga somente uma revisão; o cliente consulta os detalhes com RLS.
create table public.vtt_scene_discovery_activity_revisions (
	id uuid primary key default gen_random_uuid(),
	scene_id uuid not null unique references public.vtt_scenes(id) on delete cascade,
	revision bigint not null default 1
);
alter table public.vtt_scene_discovery_activity_revisions enable row level security;
revoke all on public.vtt_scene_discovery_activity_revisions from public, anon, authenticated;
grant select on public.vtt_scene_discovery_activity_revisions to authenticated;
create policy "Staff read discovery activity revisions"
	on public.vtt_scene_discovery_activity_revisions for select to authenticated
	using (public.user_scene_campaign_role(scene_id) in ('owner', 'editor'));

create function private.notify_vtt_discovery_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
	insert into public.vtt_scene_discovery_activity_revisions (scene_id)
	select id from public.vtt_scenes
	where id = case when tg_op = 'DELETE' then old.scene_id else new.scene_id end
	on conflict (scene_id) do update
	set revision = public.vtt_scene_discovery_activity_revisions.revision + 1;
	return null;
end;
$$;
revoke all on function private.notify_vtt_discovery_activity() from public, anon, authenticated;

create trigger vtt_notify_discovery_activity
	after insert or delete or update of reward_claimed, trap_damage_applied on public.vtt_discovery_attempts
	for each row execute function private.notify_vtt_discovery_activity();

alter publication supabase_realtime add table public.vtt_scene_discovery_activity_revisions;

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
	v_target public.vtt_tokens;
	v_campaign_id uuid;
	v_damage integer;
	v_actor_name text;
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

	if v_discovery.difficulty = 0 then
		v_total := 0;
	elsif p_total is null then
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

	if v_discovery.kind = 'trap' and v_total < v_discovery.difficulty then
		v_damage := v_discovery.trap_damage;
	end if;

	select name into v_actor_name
	from public.vtt_tokens where id = p_token_id and scene_id = p_scene_id;

	insert into public.vtt_discovery_attempts
		(discovery_id, user_id, total, die, found, triggered_body, trap_damage, scene_id, actor_name, attempted_at)
	values (p_discovery_id, auth.uid(), v_total, v_die, v_total >= v_discovery.difficulty,
		case when v_discovery.kind = 'trap' and v_total < v_discovery.difficulty then v_discovery.trap_consequence end,
		v_damage, p_scene_id, left(v_actor_name, 120), clock_timestamp()
	)
	on conflict (discovery_id, user_id) do nothing
	returning * into v_attempt;

	if not found then
		select * into strict v_attempt from public.vtt_discovery_attempts
		where discovery_id = p_discovery_id and user_id = auth.uid();
	elsif v_damage is not null then
		select t.* into v_target
		from public.vtt_tokens t
		where t.id = p_token_id and t.scene_id = p_scene_id
		for update;
		if not found or not public.vtt_discovery_within_reach(v_discovery, p_token_id) then
			raise exception 'Pista indisponível.' using errcode = '42501';
		end if;

		select campaign_id into strict v_campaign_id from public.vtt_scenes where id = p_scene_id;
		begin
			perform private.apply_vtt_token_damage(v_target, v_campaign_id, v_damage);
			update public.vtt_discovery_attempts set trap_damage_applied = true
			where discovery_id = p_discovery_id and user_id = auth.uid()
			returning * into v_attempt;
		exception when invalid_parameter_value then
			-- Uma miniatura sem PV ainda recebe a consequência narrativa.
			null;
		end;
	end if;

	return jsonb_build_object(
		'found', v_attempt.found,
		'total', v_attempt.total,
		'die', v_attempt.die,
		'kind', case when v_attempt.triggered_body is not null then 'trap' when v_attempt.found then v_discovery.kind end,
		'triggered', v_attempt.triggered_body is not null,
		'trap_damage', v_attempt.trap_damage,
		'trap_damage_applied', v_attempt.trap_damage_applied,
		'title', case when v_attempt.triggered_body is not null then 'Armadilha acionada'
			when v_attempt.found then v_discovery.title end,
		'body', coalesce(v_attempt.triggered_body, case when v_attempt.found then v_discovery.body end),
		'entity_links', case when v_attempt.found and v_attempt.triggered_body is null then v_discovery.entity_links end,
		'reward', public.vtt_discovery_reward(v_discovery, v_attempt)
	);
end;
$$;

commit;
