-- Trocar quem joga com um personagem numa transação só: a ficha e as peças
-- dela mudam de mão juntas, ou nada muda. Antes a tela gravava em duas etapas e
-- a segunda podia falhar em silêncio, com o antigo jogador ainda movendo a peça.
-- Aditiva e repetível. O site antigo continua gravando direto na tabela.

create or replace function public.assign_character_player(
	p_character_id uuid,
	p_player_id uuid default null -- nulo devolve ao mestre
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_master uuid := auth.uid();
	v_owner uuid := coalesce(p_player_id, auth.uid());
	v_character public.characters;
	v_keep text[];
begin
	select * into v_character from public.characters where id = p_character_id;
	if not found
		or public.user_campaign_role(v_character.campaign_id) is distinct from 'owner' then
		raise exception 'Só o mestre escolhe quem joga com o personagem.' using errcode = '42501';
	end if;

	-- Segura a saída do jogador enquanto ele recebe a ficha.
	perform 1 from public.memberships
	where campaign_id = v_character.campaign_id and user_id = v_owner for share;
	if not found then
		raise exception 'Essa pessoa não está mais na campanha.' using errcode = 'PT409';
	end if;

	-- Peças antes da ficha, a mesma ordem do dano e da cura.
	perform 1 from public.vtt_tokens
	where character_id = p_character_id order by id for update;
	select * into v_character from public.characters where id = p_character_id for update;
	if not found then
		raise exception 'Esta ficha saiu da campanha.' using errcode = 'PT409';
	end if;

	-- `controlled_by` move a peça e `placed_by` deixa tirá-la da mesa. Só ficam quem
	-- joga agora e a equipe do mestre: sobra de trocas antigas sai também.
	v_keep := array(
		select user_id::text from public.memberships
		where campaign_id = v_character.campaign_id
			and (user_id = v_owner or role in ('owner', 'editor'))
	);
	update public.vtt_tokens t
	set controlled_by = coalesce((
			select jsonb_agg(person) from jsonb_array_elements_text(t.controlled_by) person
			where person = any (v_keep)), '[]'::jsonb),
		placed_by = case when t.placed_by::text = any (v_keep) then t.placed_by else v_owner end
	where t.character_id = p_character_id;

	update public.characters set created_by = v_owner, user_id = v_master
	where id = p_character_id;
	return v_owner;
end;
$$;
revoke all on function public.assign_character_player(uuid, uuid) from public, anon;
grant execute on function public.assign_character_player(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
