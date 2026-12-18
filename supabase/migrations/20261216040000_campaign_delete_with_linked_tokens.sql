-- Permitir que o dono exclua a campanha com fichas na mesa.
--
-- Excluir a campanha apaga as fichas em cascata, e cada ficha apagada limpa
-- vtt_tokens.character_id. Nesse momento a campanha já não existe, quem chama
-- deixa de ter papel nela e a guarda do jogador (0048/0081) recusava a limpeza
-- com 42501. A exclusão inteira falhava.
--
-- Mesmo caminho da 0087: se a campanha já se foi, não há jogador a conter. Com
-- a campanha viva, nada muda.
--
-- Rollback: supabase/rollbacks/20261216040000_campaign_delete_with_linked_tokens.down.sql
-- Teste: supabase/tests/20261216040000_campaign_delete_with_linked_tokens.test.sql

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
		if not exists (
			select 1
			from public.vtt_scenes s
			join public.campaigns c on c.id = s.campaign_id
			where s.id = old.scene_id
		) then
			return new;
		end if;
		raise exception 'O jogador pode mover, girar e ajustar PV, tamanho, condições e miniatura 3D. Nome e imagem continuam com o mestre.'
			using errcode = '42501';
	end if;
	return new;
end;
$function$;
