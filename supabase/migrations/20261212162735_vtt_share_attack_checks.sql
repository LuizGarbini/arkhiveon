-- Preserve the targeted roll's existing authorization and secret policy.
-- Both writes are in the same transaction, so the feed only sees the final result.
create function public.roll_vtt_targeted_attack(
	p_campaign_id uuid,
	p_scene_id uuid,
	p_attacker_id uuid,
	p_target_id uuid,
	p_formula text,
	p_label text,
	p_secret boolean,
	p_character_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_roll jsonb;
begin
	v_roll := public.roll_vtt_targeted_damage(
		p_campaign_id, p_scene_id, p_attacker_id, p_target_id,
		p_formula, p_label, p_secret, p_character_id
	);

	update public.vtt_roll_results r
	set details = (r.details - 'attack_damage') || case
		when not (v_roll->>'is_secret')::boolean
			and (r.details->>'formula') ~ '^(1d20|2d20(kh1|kl1))([+-][0-9]+)?$'
		then jsonb_build_object('attack_check', jsonb_build_object(
			'attacker_id', p_attacker_id, 'target_id', p_target_id
		))
		else '{}'::jsonb
	end
	where r.roll_id = (v_roll->>'id')::uuid;

	return v_roll;
end;
$$;

revoke all on function public.roll_vtt_targeted_attack(uuid, uuid, uuid, uuid, text, text, boolean, uuid)
	from public, anon;
grant execute on function public.roll_vtt_targeted_attack(uuid, uuid, uuid, uuid, text, text, boolean, uuid)
	to authenticated;
