-- Uma conjuração na mesa: o gasto e o aviso visual saem na mesma transação.
--
-- O aviso só carrega o que a mesa inteira já pode ver. Conjurador oculto não
-- gera aviso. Alvo oculto sai da lista e, se não sobrar nenhum, o aviso não
-- existe: assim nem a trilha nem a quantidade denunciam alguém escondido.
-- Quem lançou não recebe de volta o que foi filtrado.
--
-- Aditiva. Rollback: drop function public.cast_vtt_spell e drop table
-- public.vtt_spell_events.

begin;

create table public.vtt_spell_events (
	-- O mesmo id da conjuração em spell_slot_events.
	id uuid primary key,
	scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
	caster_token_id uuid not null references public.vtt_tokens(id) on delete cascade,
	target_token_ids uuid[] not null default '{}',
	spell_key text check (spell_key ~ '^[a-z0-9.-]{1,80}$'),
	slot_level integer check (slot_level between 1 and 9),
	created_at timestamptz not null default now()
);
create index vtt_spell_events_scene on public.vtt_spell_events(scene_id, created_at);
alter table public.vtt_spell_events enable row level security;
revoke all on public.vtt_spell_events from public, anon, authenticated;
grant select on public.vtt_spell_events to authenticated;

create policy "Table members see shared spells" on public.vtt_spell_events
	for select to authenticated using (exists (
		select 1 from public.vtt_scenes s
		where s.id = vtt_spell_events.scene_id
			and public.user_campaign_role(s.campaign_id) is not null
			and (s.is_active or (
				public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
				and not public.vtt_limited_editor(s.campaign_id)
			))
	));

create function public.cast_vtt_spell(
	p_event_id uuid,
	p_spell_level integer,
	p_slot text default null,
	p_character_id uuid default null,
	p_token_id uuid default null,
	p_initial_slots jsonb default null,
	p_scene_id uuid default null,
	p_caster_token_id uuid default null,
	p_target_token_ids uuid[] default '{}',
	p_spell_key text default null,
	p_share boolean default true
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_result jsonb;
	v_targets uuid[];
	v_visible boolean;
begin
	if cardinality(coalesce(p_target_token_ids, '{}')) > 20
		or (p_spell_key is not null and p_spell_key !~ '^[a-z0-9.-]{1,80}$') then
		raise exception 'Pedido de conjuração inválido.' using errcode = '22023';
	end if;

	-- Permissão, saldo, trava e id repetido são decididos aqui dentro.
	v_result := public.change_spell_slots(
		p_event_id, 'cast', p_character_id, p_token_id, p_slot, p_spell_level, p_initial_slots
	);
	if (v_result->>'replayed')::boolean or not coalesce(p_share, true)
		or p_scene_id is null or p_caster_token_id is null then
		return v_result;
	end if;

	select not t.is_hidden and t.layer <> 'gm' into v_visible
	from public.vtt_tokens t
	where t.id = p_caster_token_id and t.scene_id = p_scene_id
		and (t.character_id = p_character_id or t.id = p_token_id);
	if not found then
		raise exception 'O token não pertence a esta ficha.' using errcode = '22023';
	end if;

	select coalesce(array_agg(t.id order by t.id), '{}') into v_targets
	from public.vtt_tokens t
	where t.id = any (p_target_token_ids) and t.scene_id = p_scene_id
		and not t.is_hidden and t.layer not in ('gm', 'map');

	if v_visible and (cardinality(coalesce(p_target_token_ids, '{}')) = 0 or cardinality(v_targets) > 0) then
		-- O aviso dura o tempo do efeito. Não vira histórico.
		delete from public.vtt_spell_events e
		where e.scene_id = p_scene_id and e.created_at < now() - interval '2 minutes';
		insert into public.vtt_spell_events (id, scene_id, caster_token_id, target_token_ids, spell_key, slot_level)
		values (p_event_id, p_scene_id, p_caster_token_id, v_targets, p_spell_key,
			(select s.level from public._spell_slot_pools(v_result->'spellSlotsState') s where s.pool = p_slot));
	end if;
	return v_result;
end;
$$;
revoke all on function public.cast_vtt_spell(uuid, integer, text, uuid, uuid, jsonb, uuid, uuid, uuid[], text, boolean)
	from public, anon;
grant execute on function public.cast_vtt_spell(uuid, integer, text, uuid, uuid, jsonb, uuid, uuid, uuid[], text, boolean)
	to authenticated;

do $$
begin
	if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
		alter publication supabase_realtime add table public.vtt_spell_events;
	end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
