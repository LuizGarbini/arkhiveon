begin;

-- Players can edit the sheet they created while retaining the existing
-- permissions for all other character operations and relational columns.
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
	v_reserved constant text[] := array['id', 'createdAt', 'createdBy', 'campaignId', 'userId', 'savingThrowBonuses'];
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
