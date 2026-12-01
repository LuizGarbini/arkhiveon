begin;

-- The sheet's creator and campaign staff can set the limit. Both equipment
-- operations lock the character row before reading or updating its JSON data.
create or replace function public.set_character_attunement_limit(
	p_character_id uuid,
	p_limit int
) returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_uid uuid := auth.uid();
	v_campaign_id uuid;
	v_created_by uuid;
	v_role text;
	v_inventory jsonb;
	v_attuned int;
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para alterar a sintonização.' using errcode = '28000';
	end if;
	if p_limit is null or p_limit not between 1 and 16 then
		raise exception 'Escolha um limite entre 1 e 16 vagas.' using errcode = '22023';
	end if;

	select c.campaign_id, c.created_by, c.data->'inventoryList'
	into v_campaign_id, v_created_by, v_inventory
	from public.characters c
	where c.id = p_character_id
	for update;

	v_role := public.user_campaign_role(v_campaign_id);
	if v_role is null or (v_role not in ('owner', 'editor') and v_created_by is distinct from v_uid) then
		raise exception 'Você não pode alterar o limite desta ficha.' using errcode = '42501';
	end if;

	select count(*) into v_attuned
	from jsonb_array_elements(
		case when jsonb_typeof(v_inventory) = 'array' then v_inventory else '[]'::jsonb end
	) as e
	join public.items i on i.id::text = e->>'campaignItemId'
	where e->>'location' = 'equipped'
		and e->'isAttuned' = 'true'::jsonb
		and i.data->'requiresAttunement' = 'true'::jsonb;

	if p_limit < v_attuned then
		raise exception 'Há % itens sintonizados. Libere vagas antes de baixar o limite.', v_attuned
			using errcode = '22023';
	end if;

	update public.characters
	set data = jsonb_set(data, '{attunementLimit}', to_jsonb(p_limit), true)
	where id = p_character_id;

	return p_limit;
end;
$$;

revoke all on function public.set_character_attunement_limit(uuid, int) from public, anon;
grant execute on function public.set_character_attunement_limit(uuid, int) to authenticated;

-- Players equip within the limit recorded on their sheet.
create or replace function public.set_character_equipment(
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
	v_inventory jsonb;
	v_change jsonb;
	v_entry jsonb;
	v_idx int;
	v_dup text;
	v_attuned int;
	v_limit int;
	c_slots constant text[] := array[
		'head', 'neck', 'cloak', 'hands', 'ring1', 'ring2',
		'mainHand', 'offHand', 'armor', 'feet',
		'earring', 'bracelet', 'belt', 'bracers', 'ring3', 'ring4'
	];
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para equipar itens.'
			using errcode = '28000';
	end if;

	if p_character_id is null then
		raise exception 'Ficha não encontrada.'
			using errcode = 'P0002';
	end if;

	if p_changes is null
		or jsonb_typeof(p_changes) <> 'array'
		or jsonb_array_length(p_changes) = 0
		or jsonb_array_length(p_changes) > 24 then
		raise exception 'Mudanças de equipamento inválidas.'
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
		raise exception 'Só membros da campanha podem equipar itens.'
			using errcode = '42501';
	end if;
	if v_role is distinct from 'owner' and v_role is distinct from 'editor' then
		if v_created_by is distinct from v_uid then
			raise exception 'Você não pode equipar itens desta ficha.'
				using errcode = '42501';
		end if;
	end if;

	v_inventory := v_data->'inventoryList';
	if jsonb_typeof(v_inventory) is distinct from 'array' then
		raise exception 'Esta ficha não tem inventário.'
			using errcode = 'P0002';
	end if;

	for v_change in select value from jsonb_array_elements(p_changes) loop
		v_idx := null;

		if jsonb_typeof(v_change) <> 'object'
			or coalesce(v_change->>'id', '') = '' then
			raise exception 'Mudança de equipamento inválida.'
				using errcode = '22023';
		end if;

		if exists (
			select 1
			from jsonb_object_keys(v_change) as k
			where k not in ('id', 'location', 'slot', 'isAttuned')
		) then
			raise exception 'Só local, slot e sintonia podem mudar.'
				using errcode = '22023';
		end if;

		if v_change ? 'location' and (
			jsonb_typeof(v_change->'location') <> 'string'
			or v_change->>'location' not in ('equipped', 'backpack', 'mount_stash')
		) then
			raise exception 'Local do item inválido.'
				using errcode = '22023';
		end if;

		if v_change ? 'slot'
			and jsonb_typeof(v_change->'slot') <> 'null'
			and (
				jsonb_typeof(v_change->'slot') <> 'string'
				or not (v_change->>'slot' = any (c_slots))
			) then
			raise exception 'Slot inválido.'
				using errcode = '22023';
		end if;

		if v_change ? 'isAttuned'
			and jsonb_typeof(v_change->'isAttuned') <> 'boolean' then
			raise exception 'Sintonia inválida.'
				using errcode = '22023';
		end if;

		select (t.ord - 1)::int
		into v_idx
		from jsonb_array_elements(v_inventory) with ordinality as t(entry, ord)
		where t.entry->>'id' = v_change->>'id'
		limit 1;

		if v_idx is null then
			raise exception 'Item não encontrado no inventário.'
				using errcode = 'P0002';
		end if;

		v_entry := v_inventory->v_idx;

		if v_change ? 'location' then
			v_entry := jsonb_set(v_entry, '{location}', v_change->'location', true);
		end if;
		if v_change ? 'isAttuned' then
			v_entry := jsonb_set(v_entry, '{isAttuned}', v_change->'isAttuned', true);
		end if;
		if v_change ? 'slot' then
			if jsonb_typeof(v_change->'slot') = 'string' then
				v_entry := jsonb_set(v_entry, '{slot}', v_change->'slot', true);
			else
				v_entry := v_entry - 'slot';
			end if;
		end if;

		v_inventory := jsonb_set(v_inventory, array[v_idx::text], v_entry, false);
	end loop;

	-- Um item por slot entre os equipados.
	select x.slot
	into v_dup
	from (
		select e->>'slot' as slot
		from jsonb_array_elements(v_inventory) as e
		where e->>'location' = 'equipped'
			and coalesce(e->>'slot', '') <> ''
	) as x
	group by x.slot
	having count(*) > 1
	limit 1;

	if v_dup is not null then
		raise exception 'Já há um item equipado no slot %.', v_dup
			using errcode = '22023';
	end if;

	-- Limite de sintonia para quem não é mestre/editor.
	if v_role is distinct from 'owner' and v_role is distinct from 'editor' then
		select count(*)
		into v_attuned
		from jsonb_array_elements(v_inventory) as e
		join public.items i on i.id::text = e->>'campaignItemId'
		where e->>'location' = 'equipped'
			and e->'isAttuned' = 'true'::jsonb
			and i.data->'requiresAttunement' = 'true'::jsonb;

		select coalesce((
			select n from generate_series(1, 16) as limits(n)
			where to_jsonb(n) = v_data->'attunementLimit'
		), 3) into v_limit;

		if v_attuned > v_limit then
			raise exception 'Só % itens podem estar sintonizados.', v_limit
				using errcode = '22023';
		end if;
	end if;

	update public.characters
	set data = jsonb_set(data, '{inventoryList}', v_inventory, true)
	where id = p_character_id;

	return jsonb_build_object('inventoryList', v_inventory);
end;
$$;

revoke all on function public.set_character_equipment(uuid, jsonb) from public, anon;
grant execute on function public.set_character_equipment(uuid, jsonb) to authenticated;

-- Keep limit changes on the dedicated function so they are validated under lock.
create or replace function public.patch_own_character_sheet(
	p_character_id uuid,
	p_campaign_id uuid,
	p_changes jsonb,
	p_removed_keys text[]
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_user_id uuid := auth.uid();
	v_data jsonb;
	v_limit int;
	v_attuned_before int;
	v_attuned_after int;
	v_reserved constant text[] := array['id', 'createdAt', 'createdBy', 'campaignId', 'userId', 'savingThrowBonuses', 'attunementLimit'];
begin
	if v_user_id is null then
		raise exception 'Entre na sua conta para editar a ficha.' using errcode = '28000';
	end if;
	if jsonb_typeof(p_changes) is distinct from 'object' then
		raise exception 'Alterações da ficha inválidas.' using errcode = '22023';
	end if;
	if p_changes ?| v_reserved or coalesce(p_removed_keys, '{}'::text[]) && v_reserved then
		raise exception 'Esses campos não podem ser alterados pela ficha.' using errcode = '22023';
	end if;
	if (p_changes ? 'characterName' and jsonb_typeof(p_changes->'characterName') <> 'string')
		or (p_changes ? 'system' and jsonb_typeof(p_changes->'system') <> 'string') then
		raise exception 'Nome ou sistema da ficha inválido.' using errcode = '22023';
	end if;

	select c.data into v_data
	from public.characters c
	join public.memberships m on m.campaign_id = c.campaign_id and m.user_id = v_user_id
	where c.id = p_character_id and c.campaign_id = p_campaign_id
		and c.created_by = v_user_id and m.role = 'viewer'
	for update of c;
	if not found then
		raise exception 'Você só pode editar a ficha que criou nesta campanha.' using errcode = '42501';
	end if;

	-- The full sheet editor can also submit inventory changes. Allow an
	-- existing over-limit inventory to be corrected or edited without adding
	-- another active attunement.
	if jsonb_typeof(p_changes->'inventoryList') = 'array' then
		select coalesce((
			select n from generate_series(1, 16) as limits(n)
			where to_jsonb(n) = v_data->'attunementLimit'
		), 3) into v_limit;

		select count(*) filter (where source.is_new),
		       count(*) filter (where not source.is_new)
		into v_attuned_after, v_attuned_before
		from (values
			(true, p_changes->'inventoryList'),
			(false, case when jsonb_typeof(v_data->'inventoryList') = 'array'
				then v_data->'inventoryList' else '[]'::jsonb end)
		) as source(is_new, inventory)
		cross join lateral jsonb_array_elements(source.inventory) as e
		join public.items i on i.id::text = e->>'campaignItemId'
		where e->>'location' = 'equipped'
			and e->'isAttuned' = 'true'::jsonb
			and i.data->'requiresAttunement' = 'true'::jsonb;

		if v_attuned_after > greatest(v_limit, v_attuned_before) then
			raise exception 'Só % itens podem estar sintonizados.', v_limit using errcode = '22023';
		end if;
	end if;

	v_data := (v_data - coalesce(p_removed_keys, '{}'::text[])) || p_changes;
	update public.characters c
	set data = v_data,
		name = coalesce(nullif(btrim(v_data->>'characterName'), ''), c.name),
		system = coalesce(nullif(btrim(v_data->>'system'), ''), c.system)
	where c.id = p_character_id;
	return v_data;
end;
$$;

revoke all on function public.patch_own_character_sheet(uuid, uuid, jsonb, text[]) from public, anon;
grant execute on function public.patch_own_character_sheet(uuid, uuid, jsonb, text[]) to authenticated;

commit;
