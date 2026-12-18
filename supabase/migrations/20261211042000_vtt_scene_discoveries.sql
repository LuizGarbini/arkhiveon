begin;

create table public.vtt_scene_discoveries (
	id uuid primary key default gen_random_uuid(),
	scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
	x_ratio double precision not null check (x_ratio between 0 and 1),
	y_ratio double precision not null check (y_ratio between 0 and 1),
	radius_cells double precision not null default 1.65 check (radius_cells between 0.5 and 6),
	label text not null check (char_length(btrim(label)) between 1 and 80),
	hint text not null default '' check (char_length(hint) <= 280),
	skill text not null check (char_length(btrim(skill)) between 1 and 60),
	difficulty integer not null check (difficulty between 1 and 99),
	title text not null check (char_length(btrim(title)) between 1 and 120),
	body text not null check (char_length(btrim(body)) between 1 and 6000),
	created_at timestamptz not null default now()
);

create index vtt_scene_discoveries_scene_idx
	on public.vtt_scene_discoveries (scene_id, created_at);

create table public.vtt_discovery_attempts (
	discovery_id uuid not null references public.vtt_scene_discoveries(id) on delete cascade,
	user_id uuid not null references auth.users(id) on delete cascade,
	total integer not null,
	die integer check (die between 1 and 20),
	found boolean not null,
	primary key (discovery_id, user_id)
);

-- A assinatura recebe só uma revisão da cena. Conteúdo e posições ocultas
-- são lidos exclusivamente pelas funções que verificam o personagem.
create table public.vtt_scene_discovery_revisions (
	scene_id uuid primary key references public.vtt_scenes(id) on delete cascade,
	revision bigint not null default 1
);

alter table public.vtt_scene_discoveries enable row level security;
alter table public.vtt_discovery_attempts enable row level security;
alter table public.vtt_scene_discovery_revisions enable row level security;
revoke all on public.vtt_scene_discoveries, public.vtt_discovery_attempts,
	public.vtt_scene_discovery_revisions from public, anon, authenticated;
grant select, insert, update, delete on public.vtt_scene_discoveries to authenticated;
grant select on public.vtt_scene_discovery_revisions to authenticated;

create policy "Staff manage discoveries" on public.vtt_scene_discoveries
	for all to authenticated
	using (public.user_scene_campaign_role(scene_id) in ('owner', 'editor'))
	with check (public.user_scene_campaign_role(scene_id) in ('owner', 'editor'));

create policy "Participants read discovery revisions" on public.vtt_scene_discovery_revisions
	for select to authenticated
	using (exists (
		select 1 from public.vtt_scenes s
		where s.id = scene_id and (
			public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
			or (s.is_active and not s.fog_enabled and
				public.user_campaign_role(s.campaign_id) = 'viewer')
		)
	));

create function public.vtt_bump_discovery_revision()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
	v_scene uuid := case when tg_op = 'DELETE' then old.scene_id else new.scene_id end;
begin
	if tg_op = 'UPDATE' and old.scene_id <> new.scene_id then
		raise exception 'A pista pertence a outra cena.' using errcode = '23514';
	end if;

	insert into public.vtt_scene_discovery_revisions (scene_id)
	select id from public.vtt_scenes where id = v_scene
	on conflict (scene_id) do update
		set revision = public.vtt_scene_discovery_revisions.revision + 1;
	return null;
end;
$$;

create function public.vtt_limit_scene_discoveries()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
	perform 1 from public.vtt_scenes where id = new.scene_id for update;
	if (select count(*) from public.vtt_scene_discoveries where scene_id = new.scene_id and id <> new.id) >= 64 then
		raise exception 'A cena aceita até 64 pistas.' using errcode = '54000';
	end if;
	return new;
end;
$$;

create trigger vtt_limit_scene_discoveries
	before insert on public.vtt_scene_discoveries
	for each row execute function public.vtt_limit_scene_discoveries();

create trigger vtt_discovery_revision
	after insert or update or delete on public.vtt_scene_discoveries
	for each row execute function public.vtt_bump_discovery_revision();

create function public.vtt_player_discovery_scene(p_scene_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
	select auth.uid() is not null and exists (
		select 1 from public.vtt_scenes s
		where s.id = p_scene_id and s.is_active and not s.fog_enabled
			and public.user_campaign_role(s.campaign_id) = 'viewer'
	);
$$;

create function public.vtt_discovery_within_reach(
	p_discovery public.vtt_scene_discoveries,
	p_token_id uuid
)
returns boolean
language sql stable security definer set search_path = ''
as $$
	select exists (
		select 1 from public.vtt_scenes s
		join public.vtt_tokens t on t.scene_id = s.id and t.id = p_token_id
		cross join lateral (
			select point(t.x, t.y) as origin,
				point(p_discovery.x_ratio * s.width * s.map_scale,
				      p_discovery.y_ratio * s.height * s.map_scale) as goal
		) p
		where s.id = p_discovery.scene_id
			and t.layer = 'token' and not t.is_hidden and not t.is_locked
			and (t.hp_current is null or t.hp_current > 0)
			and (
				t.controlled_by @> jsonb_build_array(auth.uid()::text)
				or exists (
					select 1 from public.characters c where c.id = t.character_id
						and (c.user_id = auth.uid() or c.created_by = auth.uid())
				)
			)
			and (p.origin <-> p.goal) <= s.grid_size * p_discovery.radius_cells
			and (p.origin ~= p.goal or not exists (
				select 1 from public.vtt_walls w
				where w.scene_id = s.id
					and (w.kind in ('wall', 'window')
						or (w.kind = 'door' and w.is_open is not true))
					and lseg(p.origin, p.goal) ?# lseg(point(w.x1, w.y1), point(w.x2, w.y2))
			))
	);
$$;

create function public.vtt_discoveries_for_player(p_scene_id uuid, p_token_id uuid default null)
returns jsonb
language sql stable security definer set search_path = ''
as $$
	select coalesce(jsonb_agg(
		jsonb_build_object(
			'id', d.id,
			'label', d.label,
			'hint', d.hint,
			'skill', d.skill,
			'x_ratio', case when d.nearby then d.x_ratio end,
			'y_ratio', case when d.nearby then d.y_ratio end,
			'nearby', d.nearby,
			'found', coalesce(d.found, false),
			'title', case when d.found then d.title end,
			'body', case when d.found then d.body end,
			'total', d.total
		) order by d.created_at, d.id
	), '[]'::jsonb)
	from (
		select clue.*, a.found, a.total,
			public.vtt_discovery_within_reach(clue, p_token_id) as nearby
		from public.vtt_scene_discoveries clue
		left join public.vtt_discovery_attempts a
			on a.discovery_id = clue.id and a.user_id = auth.uid()
		where clue.scene_id = p_scene_id
			and public.vtt_player_discovery_scene(p_scene_id)
			and a.found is distinct from false
	) d
	where d.nearby or d.found;
$$;

create function public.vtt_attempt_discovery(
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

	insert into public.vtt_discovery_attempts (discovery_id, user_id, total, die, found)
	values (p_discovery_id, auth.uid(), v_total, v_die, v_total >= v_discovery.difficulty)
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
		'title', case when v_attempt.found then v_discovery.title end,
		'body', case when v_attempt.found then v_discovery.body end
	);
end;
$$;

revoke all on function public.vtt_bump_discovery_revision(),
	public.vtt_limit_scene_discoveries(),
	public.vtt_player_discovery_scene(uuid),
	public.vtt_discovery_within_reach(public.vtt_scene_discoveries, uuid),
	public.vtt_discoveries_for_player(uuid, uuid),
	public.vtt_attempt_discovery(uuid, uuid, uuid, integer, integer)
	from public, anon, authenticated;

grant execute on function public.vtt_discoveries_for_player(uuid, uuid),
	public.vtt_attempt_discovery(uuid, uuid, uuid, integer, integer) to authenticated;

do $$
begin
	if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
		alter publication supabase_realtime add table public.vtt_scene_discovery_revisions;
	end if;
end;
$$;

commit;
