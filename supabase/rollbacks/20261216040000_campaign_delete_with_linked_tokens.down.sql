-- Volta à guarda anterior: excluir campanha com ficha na mesa torna a falhar.
create or replace function public.vtt_tokens_player_update_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
	v_allowed constant text[] := array[
		'x', 'y', 'rotation', 'elevation',
		'size_cells', 'hp_current', 'hp_max', 'temp_hp', 'conditions', 'miniature_style',
		'updated_at'
	];
begin
	if auth.uid() is null then
		return new;
	end if;
	if public.user_scene_campaign_role(old.scene_id) in ('owner', 'editor') then
		return new;
	end if;
	if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
		raise exception 'O jogador pode mover, girar e ajustar PV, tamanho, condições e miniatura 3D. Nome e imagem continuam com o mestre.'
			using errcode = '42501';
	end if;
	return new;
end;
$function$;
