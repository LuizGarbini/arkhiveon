-- Gasto de espaços de magia decidido no servidor.
--
-- A 0078 grava o estado inteiro que o cliente manda: dois aparelhos no mesmo
-- espaço perdem um gasto, e uma tela atrasada desfaz um descanso. Aqui o
-- cliente manda a intenção (lançar, gastar, devolver, descansar) com um id que
-- ele mesmo gera. A linha da ficha fica travada, o saldo é conferido e o id só
-- vale uma vez: repetir o pedido devolve o estado atual sem gastar de novo.
--
-- Aditiva. set_character_resources mantém a assinatura e só passa a recusar
-- espaços de magia vindos de uma cópia atrasada da ficha.
-- Rollback: drop das funções e da tabela novas e reaplicar a função da 0078.

begin;

create table public.spell_slot_events (
	id uuid primary key,
	character_id uuid references public.characters(id) on delete cascade,
	token_id uuid references public.vtt_token_sheets(token_id) on delete cascade,
	actor uuid references auth.users(id) on delete set null,
	action text not null check (action in ('cast', 'spend', 'restore', 'short_rest', 'long_rest')),
	slot text check (slot ~ '^([1-9]|pact)$'),
	spell_level integer check (spell_level between 0 and 9),
	created_at timestamptz not null default now(),
	constraint spell_slot_events_one_sheet check (num_nonnulls(character_id, token_id) = 1)
);
create index spell_slot_events_character on public.spell_slot_events(character_id, created_at desc);
create index spell_slot_events_token on public.spell_slot_events(token_id);
-- Só as funções abaixo leem e escrevem: o registro diz quem lançou o quê.
alter table public.spell_slot_events enable row level security;
revoke all on public.spell_slot_events from public, anon, authenticated;

-- Uma linha por reserva de espaços, com os mesmos limites que a ficha aplica.
create function public._spell_slot_pools(p_state jsonb)
returns table (pool text, level integer, total integer, used integer)
language sql immutable set search_path = ''
as $$
	with entries as (
		select e.key as pool, e.key as level, e.value as entry
		from jsonb_each(case when jsonb_typeof(p_state->'slots') = 'object'
			then p_state->'slots' else '{}'::jsonb end) e
		where e.key ~ '^[1-9]$'
		union all
		select 'pact', p_state->'pact'->>'level', p_state->'pact'
		where jsonb_typeof(p_state->'pact') = 'object'
	), numbers as (
		select e.pool, e.level::integer as level,
			least(20, (e.entry->>'total')::integer) as total, (e.entry->>'used')::integer as used
		from entries e
		where e.level ~ '^[1-9]$'
			and (e.entry->>'total') ~ '^[0-9]{1,4}$' and (e.entry->>'used') ~ '^[0-9]{1,4}$'
	)
	select n.pool, n.level, n.total, least(n.used, n.total) from numbers n where n.total > 0;
$$;
revoke all on function public._spell_slot_pools(jsonb) from public, anon, authenticated;

-- Uma tela em dia muda um espaço por vez ou descansa. Qualquer outro salto
-- veio de uma cópia atrasada da ficha.
create function public._spell_slots_follow(p_from jsonb, p_to jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
	with pairs as (
		select coalesce(a.pool, b.pool) as pool,
			a.total is not distinct from b.total and a.level is not distinct from b.level as same_pool,
			coalesce(b.used, 0) as after, coalesce(b.used, 0) - coalesce(a.used, 0) as delta
		from public._spell_slot_pools(p_from) a
		full join public._spell_slot_pools(p_to) b on a.pool = b.pool
	)
	select coalesce(bool_and(same_pool), true) and (
		coalesce(sum(after), 0) = 0
		or (count(*) filter (where delta <> 0) = 1
			and coalesce(bool_and(abs(delta) <= 1 or (pool = 'pact' and after = 0)), true))
	)
	from pairs;
$$;
revoke all on function public._spell_slots_follow(jsonb, jsonb) from public, anon, authenticated;

create function public.change_spell_slots(
	p_event_id uuid,
	p_action text,
	p_character_id uuid default null,
	p_token_id uuid default null,
	p_slot text default null,
	p_spell_level integer default null,
	-- Ficha antiga guarda os espaços só em texto. A tela manda a leitura dela,
	-- que vale apenas enquanto o banco ainda não tem o contador.
	p_initial_slots jsonb default null,
	p_hit_dice_recovered integer default 0
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_uid uuid := auth.uid();
	v_created_by uuid;
	v_campaign uuid;
	v_role text;
	v_hidden boolean;
	v_data jsonb;
	v_state jsonb;
	v_event public.spell_slot_events%rowtype;
	v_pool record;
	v_replayed boolean := false;
	v_path text[];
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para usar os recursos da ficha.' using errcode = '28000';
	end if;
	if p_event_id is null or p_action is null
		or p_action not in ('cast', 'spend', 'restore', 'short_rest', 'long_rest')
		or num_nonnulls(p_character_id, p_token_id) <> 1
		or (p_slot is not null and p_slot !~ '^([1-9]|pact)$')
		or (p_action in ('spend', 'restore') and p_slot is null)
		or (p_action in ('short_rest', 'long_rest') and p_slot is not null)
		or (p_action = 'cast' and (p_spell_level is null or p_spell_level not between 0 and 9))
		or (p_action = 'cast' and p_spell_level = 0 and p_slot is not null)
		or coalesce(p_hit_dice_recovered, 0) not between 0 and 60 then
		raise exception 'Pedido de recurso inválido.' using errcode = '22023';
	end if;

	-- A trava vem antes de conferir o id e o saldo: pedidos simultâneos da
	-- mesma ficha passam um de cada vez.
	if p_character_id is not null then
		select c.created_by, c.campaign_id, c.data into v_created_by, v_campaign, v_data
		from public.characters c where c.id = p_character_id for update;
		if not found then
			raise exception 'Ficha não encontrada.' using errcode = 'P0002';
		end if;
		v_role := public.user_campaign_role(v_campaign);
		if v_role is null or (v_role not in ('owner', 'editor') and v_created_by is distinct from v_uid) then
			raise exception 'Você não pode mudar os recursos desta ficha.' using errcode = '42501';
		end if;
	else
		select s.data into v_data from public.vtt_token_sheets s where s.token_id = p_token_id for update;
		if not found then
			raise exception 'Ficha não encontrada.' using errcode = 'P0002';
		end if;
		select sc.campaign_id, t.is_hidden or t.layer = 'gm' into v_campaign, v_hidden
		from public.vtt_tokens t join public.vtt_scenes sc on sc.id = t.scene_id where t.id = p_token_id;
		v_role := public.user_campaign_role(v_campaign);
		if v_role is null or v_role not in ('owner', 'editor')
			or (v_hidden and public.vtt_limited_editor(v_campaign)) then
			raise exception 'Você não pode mudar os recursos desta ficha.' using errcode = '42501';
		end if;
	end if;

	v_data := coalesce(v_data, '{}'::jsonb);
	v_state := v_data->'spellSlotsState';
	if jsonb_typeof(v_state->'slots') is distinct from 'object' then
		v_state := '{"slots":{}}'::jsonb;
		for v_pool in select * from public._spell_slot_pools(p_initial_slots) loop
			if v_pool.pool = 'pact' then
				v_state := jsonb_set(v_state, '{pact}', jsonb_build_object(
					'level', v_pool.level, 'total', v_pool.total, 'used', v_pool.used));
			else
				v_state := jsonb_set(v_state, array['slots', v_pool.pool],
					jsonb_build_object('total', v_pool.total, 'used', v_pool.used));
			end if;
		end loop;
	end if;

	select * into v_event from public.spell_slot_events e where e.id = p_event_id;
	if found then
		if v_event.actor is distinct from v_uid
			or v_event.action <> p_action
			or v_event.character_id is distinct from p_character_id
			or v_event.token_id is distinct from p_token_id
			or v_event.slot is distinct from p_slot
			or v_event.spell_level is distinct from p_spell_level then
			raise exception 'Este pedido já foi usado em outra ação.' using errcode = '22023';
		end if;
		v_replayed := true;
	else
		if p_slot is not null then
			select * into v_pool from public._spell_slot_pools(v_state) s where s.pool = p_slot;
			if not found then
				raise exception 'A ficha não tem esse espaço de magia.' using errcode = '23514';
			end if;
			if p_action = 'cast' and v_pool.level < p_spell_level then
				raise exception 'Esse espaço é de um círculo menor que o da magia.' using errcode = '22023';
			end if;
			if p_action = 'restore' and v_pool.used = 0 then
				raise exception 'Todos esses espaços já estão disponíveis.' using errcode = '23514';
			end if;
			if p_action <> 'restore' and v_pool.used >= v_pool.total then
				raise exception 'Esse espaço de magia já foi gasto.' using errcode = '23514';
			end if;
			v_path := case when p_slot = 'pact' then array['pact', 'used'] else array['slots', p_slot, 'used'] end;
			v_state := jsonb_set(v_state, v_path,
				to_jsonb(v_pool.used + case when p_action = 'restore' then -1 else 1 end));
		elsif p_action in ('short_rest', 'long_rest') then
			for v_pool in select * from public._spell_slot_pools(v_state) loop
				if v_pool.pool = 'pact' then
					v_state := jsonb_set(v_state, '{pact,used}', '0');
				elsif p_action = 'long_rest' then
					v_state := jsonb_set(v_state, array['slots', v_pool.pool, 'used'], '0');
				end if;
			end loop;
		end if;

		v_data := jsonb_set(v_data, '{spellSlotsState}', v_state);
		if p_action = 'long_rest' then
			v_data := v_data || jsonb_build_object(
				'deathSaves', jsonb_build_object('successes', 0, 'failures', 0),
				'hitDiceUsed', greatest(0, case when (v_data->>'hitDiceUsed') ~ '^[0-9]{1,3}$'
					then (v_data->>'hitDiceUsed')::integer else 0 end - coalesce(p_hit_dice_recovered, 0)));
		end if;

		insert into public.spell_slot_events (id, character_id, token_id, actor, action, slot, spell_level)
		values (p_event_id, p_character_id, p_token_id, v_uid, p_action, p_slot, p_spell_level);
		-- Truque e conjuração sem espaço só deixam o registro.
		if p_slot is not null or p_action <> 'cast' then
			if p_character_id is not null then
				update public.characters set data = v_data where id = p_character_id;
			else
				update public.vtt_token_sheets set data = v_data, updated_at = now() where token_id = p_token_id;
			end if;
		end if;
	end if;

	return jsonb_strip_nulls(jsonb_build_object(
		'replayed', v_replayed,
		'spellSlotsState', v_state,
		'hitDiceUsed', case when p_action = 'long_rest' then v_data->'hitDiceUsed' end,
		'deathSaves', case when p_action = 'long_rest' then v_data->'deathSaves' end
	));
end;
$$;
revoke all on function public.change_spell_slots(uuid, text, uuid, uuid, text, integer, jsonb, integer)
	from public, anon;
grant execute on function public.change_spell_slots(uuid, text, uuid, uuid, text, integer, jsonb, integer)
	to authenticated;

-- Corpo da 0078, mais a recusa de espaços vindos de uma cópia atrasada.
create or replace function public.set_character_resources(
	p_character_id uuid,
	p_changes jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
	v_uid uuid := auth.uid();
	v_created_by uuid;
	v_campaign_id uuid;
	v_data jsonb;
	v_role text;
	v_slots jsonb;
	v_pact jsonb;
	v_level text;
	v_entry jsonb;
	v_saves jsonb;
	v_resources jsonb;
	v_fate_total int;
	v_die jsonb;
	v_die_id text;
	v_seen_ids text[] := '{}';
	v_out jsonb := '{}'::jsonb;
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para usar os recursos da ficha.'
			using errcode = '28000';
	end if;

	if p_character_id is null then
		raise exception 'Ficha não encontrada.'
			using errcode = 'P0002';
	end if;

	if p_changes is null
		or jsonb_typeof(p_changes) is distinct from 'object'
		or p_changes = '{}'::jsonb then
		raise exception 'Mudanças de recursos inválidas.'
			using errcode = '22023';
	end if;

	if exists (
		select 1
		from jsonb_object_keys(p_changes) as k
		where k not in (
			'spellSlotsState', 'inspiration', 'fate', 'bonusDice',
			'deathSaves', 'hitDiceUsed'
		)
	) then
		raise exception 'Só espaços de magia, inspiração, destino, dados bônus, salvaguardas contra a morte e dados de vida podem mudar.'
			using errcode = '22023';
	end if;

	select c.created_by, c.campaign_id, c.data
	into v_created_by, v_campaign_id, v_data
	from public.characters c
	where c.id = p_character_id
	for update;

	if not found then
		raise exception 'Ficha não encontrada.'
			using errcode = 'P0002';
	end if;

	v_role := public.user_campaign_role(v_campaign_id);
	if v_role is null then
		raise exception 'Só membros da campanha podem usar os recursos da ficha.'
			using errcode = '42501';
	end if;
	if v_role is distinct from 'owner' and v_role is distinct from 'editor' then
		if v_created_by is distinct from v_uid then
			raise exception 'Você não pode mudar os recursos desta ficha.'
				using errcode = '42501';
		end if;
	end if;

	v_data := coalesce(v_data, '{}'::jsonb);

	-- Espaços de magia ---------------------------------------------------------
	if p_changes ? 'spellSlotsState' then
		if jsonb_typeof(p_changes->'spellSlotsState') is distinct from 'object'
			or jsonb_typeof(p_changes->'spellSlotsState'->'slots') is distinct from 'object' then
			raise exception 'Espaços de magia inválidos.'
				using errcode = '22023';
		end if;

		if exists (
			select 1
			from jsonb_object_keys(p_changes->'spellSlotsState') as k
			where k not in ('slots', 'pact')
		) then
			raise exception 'Espaços de magia inválidos.'
				using errcode = '22023';
		end if;

		v_slots := p_changes->'spellSlotsState'->'slots';
		for v_level, v_entry in select key, value from jsonb_each(v_slots) loop
			if v_level !~ '^[1-9]$'
				or jsonb_typeof(v_entry) is distinct from 'object'
				or jsonb_typeof(v_entry->'total') is distinct from 'number'
				or jsonb_typeof(v_entry->'used') is distinct from 'number'
				or (v_entry->>'total') !~ '^[0-9]+$'
				or (v_entry->>'used') !~ '^[0-9]+$'
				or (v_entry->>'total')::int > 20
				or (v_entry->>'used')::int > (v_entry->>'total')::int then
				raise exception 'Espaços de magia do nível % inválidos.', v_level
					using errcode = '22023';
			end if;
		end loop;

		v_pact := p_changes->'spellSlotsState'->'pact';
		if v_pact is not null and jsonb_typeof(v_pact) <> 'null' then
			if jsonb_typeof(v_pact) is distinct from 'object'
				or jsonb_typeof(v_pact->'level') is distinct from 'number'
				or jsonb_typeof(v_pact->'total') is distinct from 'number'
				or jsonb_typeof(v_pact->'used') is distinct from 'number'
				or (v_pact->>'level') !~ '^[1-9]$'
				or (v_pact->>'total') !~ '^[0-9]+$'
				or (v_pact->>'used') !~ '^[0-9]+$'
				or (v_pact->>'total')::int > 20
				or (v_pact->>'used')::int > (v_pact->>'total')::int then
				raise exception 'Espaços de Pacto inválidos.'
					using errcode = '22023';
			end if;
		end if;

		if jsonb_typeof(v_data->'spellSlotsState'->'slots') = 'object'
			and not public._spell_slots_follow(v_data->'spellSlotsState', p_changes->'spellSlotsState') then
			raise exception 'Os espaços de magia mudaram em outro aparelho. Recarregue a ficha e tente de novo.'
				using errcode = '22023';
		end if;

		v_data := jsonb_set(v_data, '{spellSlotsState}', p_changes->'spellSlotsState', true);
		v_out := v_out || jsonb_build_object('spellSlotsState', p_changes->'spellSlotsState');
	end if;

	-- Inspiração ---------------------------------------------------------------
	if p_changes ? 'inspiration' then
		if jsonb_typeof(p_changes->'inspiration') is distinct from 'number'
			or (p_changes->>'inspiration') !~ '^[0-9]{1,2}$' then
			raise exception 'Inspiração inválida (0 a 99).'
				using errcode = '22023';
		end if;

		v_resources := v_data->'tableResources';
		if jsonb_typeof(v_resources) is distinct from 'object' then
			v_resources := '{}'::jsonb;
		end if;
		v_resources := jsonb_set(v_resources, '{inspiration}', p_changes->'inspiration', true);
		v_data := jsonb_set(v_data, '{tableResources}', v_resources, true);
		v_out := v_out || jsonb_build_object('inspiration', p_changes->'inspiration');
	end if;

	-- Pontos de destino (só o que sobra; o total da ficha não muda) -----------
	if p_changes ? 'fate' then
		if jsonb_typeof(p_changes->'fate') is distinct from 'number'
			or (p_changes->>'fate') !~ '^[0-9]{1,2}$' then
			raise exception 'Pontos de destino inválidos.'
				using errcode = '22023';
		end if;

		v_resources := v_data->'tableResources';
		if jsonb_typeof(v_resources) is distinct from 'object' then
			v_resources := '{}'::jsonb;
		end if;

		v_fate_total := 10;
		if v_resources ? 'fateTotal'
			and jsonb_typeof(v_resources->'fateTotal') = 'number'
			and (v_resources->>'fateTotal') ~ '^[0-9]{1,2}$'
			and (v_resources->>'fateTotal')::int <= 99 then
			v_fate_total := (v_resources->>'fateTotal')::int;
		end if;

		if (p_changes->>'fate')::int > v_fate_total then
			raise exception 'Pontos de destino acima do total da ficha.'
				using errcode = '22023';
		end if;

		v_resources := jsonb_set(v_resources, '{fate}', p_changes->'fate', true);
		v_data := jsonb_set(v_data, '{tableResources}', v_resources, true);
		v_out := v_out || jsonb_build_object('fate', p_changes->'fate');
	end if;

	-- Dados bônus --------------------------------------------------------------
	if p_changes ? 'bonusDice' then
		if jsonb_typeof(p_changes->'bonusDice') is distinct from 'array'
			or jsonb_array_length(p_changes->'bonusDice') > 40 then
			raise exception 'Dados bônus inválidos.'
				using errcode = '22023';
		end if;

		v_seen_ids := ARRAY[]::text[];
		for v_die in select value from jsonb_array_elements(p_changes->'bonusDice') loop
			if jsonb_typeof(v_die) is distinct from 'object'
				or exists (
					select 1 from jsonb_object_keys(v_die) as k
					where k not in ('id', 'sides', 'quantity', 'origin')
				) then
				raise exception 'Dados bônus inválidos.'
					using errcode = '22023';
			end if;

			v_die_id := v_die->>'id';
			if v_die_id is null
				or char_length(v_die_id) < 1
				or char_length(v_die_id) > 80
				or v_die_id !~ '^[A-Za-z0-9_-]+$'
				or v_die_id = any (v_seen_ids) then
				raise exception 'Dados bônus inválidos.'
					using errcode = '22023';
			end if;
			v_seen_ids := v_seen_ids || v_die_id;

			if jsonb_typeof(v_die->'sides') is distinct from 'number'
				or (v_die->>'sides') !~ '^(4|6|8|10|12)$'
				or jsonb_typeof(v_die->'quantity') is distinct from 'number'
				or (v_die->>'quantity') !~ '^[1-9]$'
				or jsonb_typeof(v_die->'origin') is distinct from 'string'
				or char_length(v_die->>'origin') > 24
				or (v_die->>'origin') ~ '[[:cntrl:]]' then
				raise exception 'Dados bônus inválidos.'
					using errcode = '22023';
			end if;
		end loop;

		v_resources := v_data->'tableResources';
		if jsonb_typeof(v_resources) is distinct from 'object' then
			v_resources := '{}'::jsonb;
		end if;
		v_resources := jsonb_set(v_resources, '{bonusDice}', p_changes->'bonusDice', true);
		v_data := jsonb_set(v_data, '{tableResources}', v_resources, true);
		v_out := v_out || jsonb_build_object('bonusDice', p_changes->'bonusDice');
	end if;

	-- Salvaguardas contra a morte ----------------------------------------------
	if p_changes ? 'deathSaves' then
		v_saves := p_changes->'deathSaves';
		if jsonb_typeof(v_saves) is distinct from 'object'
			or jsonb_typeof(v_saves->'successes') is distinct from 'number'
			or jsonb_typeof(v_saves->'failures') is distinct from 'number'
			or (v_saves->>'successes') !~ '^[0-3]$'
			or (v_saves->>'failures') !~ '^[0-3]$' then
			raise exception 'Salvaguardas contra a morte inválidas (0 a 3).'
				using errcode = '22023';
		end if;
		if exists (
			select 1 from jsonb_object_keys(v_saves) as k
			where k not in ('successes', 'failures')
		) then
			raise exception 'Salvaguardas contra a morte inválidas.'
				using errcode = '22023';
		end if;

		v_data := jsonb_set(v_data, '{deathSaves}', v_saves, true);
		v_out := v_out || jsonb_build_object('deathSaves', v_saves);
	end if;

	-- Dados de vida gastos -----------------------------------------------------
	if p_changes ? 'hitDiceUsed' then
		if jsonb_typeof(p_changes->'hitDiceUsed') is distinct from 'number'
			or (p_changes->>'hitDiceUsed') !~ '^[0-9]{1,2}$'
			or (p_changes->>'hitDiceUsed')::int > 60 then
			raise exception 'Dados de vida gastos inválidos (0 a 60).'
				using errcode = '22023';
		end if;

		v_data := jsonb_set(v_data, '{hitDiceUsed}', p_changes->'hitDiceUsed', true);
		v_out := v_out || jsonb_build_object('hitDiceUsed', p_changes->'hitDiceUsed');
	end if;

	update public.characters
	set data = v_data
	where id = p_character_id;

	return v_out;
end;
$$;

revoke all on function public.set_character_resources(uuid, jsonb) from public, anon;
grant execute on function public.set_character_resources(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
