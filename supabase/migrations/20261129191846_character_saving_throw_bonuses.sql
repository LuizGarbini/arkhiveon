begin;

-- Atualização pontual da ficha pelo dono/editor da campanha ou pelo jogador
-- que criou a ficha. Mantém os demais campos e os bônus de outros atributos.
create or replace function public.patch_character_saving_throw_bonuses(
	p_character_id uuid,
	p_changes jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_user_id uuid := auth.uid();
	v_data jsonb;
	v_bonuses jsonb;
begin
	if v_user_id is null then
		raise exception 'Entre na sua conta para editar os bônus.' using errcode = '28000';
	end if;

	if jsonb_typeof(p_changes) is distinct from 'object' or p_changes = '{}'::jsonb then
		raise exception 'Informe pelo menos um bônus.' using errcode = '22023';
	end if;

	if exists (
		select 1 from jsonb_each(p_changes) as bonus(ability, modifier)
		where ability not in ('strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma')
			or jsonb_typeof(modifier) is distinct from 'number'
			or modifier::text !~ '^-?[0-9]{1,3}$'
	) then
		raise exception 'Os bônus devem ser números inteiros entre -999 e 999.' using errcode = '22023';
	end if;

	select c.data into v_data
	from public.characters c
	join public.memberships m on m.campaign_id = c.campaign_id and m.user_id = v_user_id
	where c.id = p_character_id and c.system in ('dnd5e', 'dnd2024', 'dnd35')
		and (m.role in ('owner', 'editor') or (m.role = 'viewer' and c.created_by = v_user_id))
	for update of c;

	if not found then
		raise exception 'Você não pode editar os bônus desta ficha.' using errcode = '42501';
	end if;

	v_bonuses := case when jsonb_typeof(v_data->'savingThrowBonuses') = 'object'
		then v_data->'savingThrowBonuses' else '{}'::jsonb end || p_changes;
	update public.characters
	set data = jsonb_set(v_data, '{savingThrowBonuses}', v_bonuses, true)
	where id = p_character_id;
	return v_bonuses;
end;
$$;

revoke all on function public.patch_character_saving_throw_bonuses(uuid, jsonb) from public, anon;
grant execute on function public.patch_character_saving_throw_bonuses(uuid, jsonb) to authenticated;

commit;
