-- Herói pronto: o mestre deixa a ficha "com vaga aberta" (`data.seat = 'open'`)
-- e um jogador da campanha a pega para si, numa transação só. Ficha e peças
-- mudam de mão juntas, como em `assign_character_player`. Dois jogadores no
-- mesmo herói: só o primeiro leva. Cada jogador pega no máximo um.
-- Aditiva e repetível.

create or replace function public.claim_open_seat(p_character_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_me uuid := auth.uid();
	v_character public.characters;
	v_master uuid;
	v_keep text[];
	v_claims text;
begin
	select * into v_character from public.characters where id = p_character_id;
	if v_me is null or not found
		or public.user_campaign_role(v_character.campaign_id) is null
		or public.user_campaign_role(v_character.campaign_id) = 'owner' then
		raise exception 'Só quem joga nesta campanha escolhe um herói.' using errcode = '42501';
	end if;
	select owner_id into v_master from public.campaigns where id = v_character.campaign_id;

	-- Um pedido por jogador de cada vez: segura a vaga dele na campanha.
	perform 1 from public.memberships
	where campaign_id = v_character.campaign_id and user_id = v_me for update;
	if not found then
		raise exception 'Você não está mais nesta campanha.' using errcode = 'PT409';
	end if;

	-- Peças antes da ficha, a mesma ordem do dano e da troca de jogador.
	perform 1 from public.vtt_tokens
	where character_id = p_character_id order by id for update;
	select * into v_character from public.characters where id = p_character_id for update;
	if not found
		or v_character.data ->> 'seat' is distinct from 'open'
		or v_character.created_by is distinct from v_master then
		raise exception 'Outra pessoa já escolheu este herói.' using errcode = 'PT409';
	end if;

	if exists (
		select 1 from public.characters
		where campaign_id = v_character.campaign_id
			and created_by = v_me and id <> p_character_id
	) then
		raise exception 'Você já tem um herói nesta mesa.' using errcode = 'PT409';
	end if;

	v_keep := array(
		select user_id::text from public.memberships
		where campaign_id = v_character.campaign_id
			and (user_id = v_me or role in ('owner', 'editor'))
	);
	-- Quem pede é jogador, e a guarda das peças recusaria a troca de controle.
	-- A troca é da própria função: a guarda passa só por este comando.
	v_claims := current_setting('request.jwt.claims', true);
	perform set_config('request.jwt.claims', '', true);
	update public.vtt_tokens t
	set controlled_by = coalesce((
			select jsonb_agg(person) from jsonb_array_elements_text(t.controlled_by) person
			where person = any (v_keep)), '[]'::jsonb),
		placed_by = case when t.placed_by::text = any (v_keep) then t.placed_by else v_me end
	where t.character_id = p_character_id;
	perform set_config('request.jwt.claims', v_claims, true);

	update public.characters
	set created_by = v_me, user_id = v_master, data = data - 'seat'
	where id = p_character_id;
	return v_me;
end;
$$;
revoke all on function public.claim_open_seat(uuid) from public, anon;
grant execute on function public.claim_open_seat(uuid) to authenticated;

notify pgrst, 'reload schema';
