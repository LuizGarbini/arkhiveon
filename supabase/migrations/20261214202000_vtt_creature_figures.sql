-- A miniatura continua opcional e pertence apenas ao token da cena.
alter table public.vtt_tokens
    drop constraint vtt_tokens_miniature_style_check,
    add constraint vtt_tokens_miniature_style_check
        check (miniature_style in ('traveler', 'scout', 'guard', 'mystic', 'wolf', 'spider', 'drake'));

-- A política de atualização continua exigindo controle do token e ausência de trava.
-- A lista da 0081 recebe apenas o modelo 3D. A imagem da ficha permanece protegida.
create or replace function public.vtt_tokens_player_update_guard()
returns trigger
language plpgsql
security definer
set search_path to ''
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
