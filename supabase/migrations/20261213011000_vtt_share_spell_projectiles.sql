-- Model selection is cosmetic. Authorization and result visibility come from the original roll.
create function public.roll_vtt_targeted_attack(
	p_campaign_id uuid,
	p_scene_id uuid,
	p_attacker_id uuid,
	p_target_id uuid,
	p_formula text,
	p_label text,
	p_secret boolean,
	p_character_id uuid,
	p_projectile_kind text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_roll jsonb;
begin
	if p_projectile_kind is distinct from 'spell' then
		raise exception 'Tipo de projétil inválido' using errcode = '22023';
	end if;

	v_roll := public.roll_vtt_targeted_attack(
		p_campaign_id, p_scene_id, p_attacker_id, p_target_id,
		p_formula, p_label, p_secret, p_character_id
	);

	update public.vtt_roll_results r
	set details = jsonb_set(r.details, '{attack_check,projectile}', '"spell"'::jsonb)
	where r.roll_id = (v_roll->>'id')::uuid
		and not (v_roll->>'is_secret')::boolean
		and jsonb_typeof(r.details->'attack_check') = 'object';

	return v_roll;
end;
$$;

revoke all on function public.roll_vtt_targeted_attack(uuid, uuid, uuid, uuid, text, text, boolean, uuid, text)
	from public, anon;
grant execute on function public.roll_vtt_targeted_attack(uuid, uuid, uuid, uuid, text, text, boolean, uuid, text)
	to authenticated;
