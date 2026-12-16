-- A mesma sessão encerrada em duas abas somava o XP duas vezes e criava duas
-- crônicas. Só esta função muda; repetível e compatível com o site antigo.

/**
 * Encerra a sessão da mesa: grava a crônica, soma o XP, entrega o tesouro e
 * começa um chat limpo. `p_session_id` vem do cliente: repetir o envio depois
 * de uma queda de rede devolve o que já foi gravado, sem dar XP duas vezes.
 * `feedSessionId` em `p_session` é o chat que a tela estava vendo: se ele já foi
 * encerrado por outra aba ou pelo co-mestre, nada é gravado de novo.
 * O nível das fichas não muda aqui.
 */
create or replace function public.close_campaign_session(
	p_session_id uuid,
	p_campaign_id uuid,
	p_session jsonb,
	p_xp jsonb,
	p_deliveries jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_feed uuid;
	v_seen uuid;
	v_session public.sessions;
	v_award record;
	v_number integer;
begin
	if coalesce(public.user_campaign_role(p_campaign_id), '') not in ('owner', 'editor') then
		raise exception 'Só o mestre pode encerrar a sessão.' using errcode = '42501';
	end if;
	if p_session_id is null or jsonb_typeof(p_session) is distinct from 'object'
		or btrim(coalesce(p_session ->> 'title', '')) = ''
		or jsonb_typeof(p_xp) is distinct from 'array' or jsonb_array_length(p_xp) > 200
		or octet_length(p_session::text) > 400000 then
		raise exception 'Crônica inválida.' using errcode = '22023';
	end if;

	-- Um encerramento por vez em cada campanha.
	select current_feed_session_id into v_feed
	from public.campaigns where id = p_campaign_id for update;

	select * into v_session from public.sessions where id = p_session_id;
	if found then
		if v_session.campaign_id <> p_campaign_id then
			raise exception 'Crônica inválida.' using errcode = '22023';
		end if;
		return jsonb_build_object('id', v_session.id, 'number', v_session.session_number, 'repeated', true);
	end if;

	-- O site antigo não manda o chat que viu e segue como antes.
	if p_session ? 'feedSessionId' then
		v_seen := (p_session ->> 'feedSessionId')::uuid;
		if v_seen is distinct from v_feed then
			-- Sem chat na tela, vale qualquer encerramento feito depois do primeiro.
			select * into v_session from public.sessions s
			where s.campaign_id = p_campaign_id and s.data ? 'feedSessionId'
				and case when v_seen is not null
					then s.data ->> 'feedSessionId' = v_seen::text
					else s.created_at >= (select min(f.started_at) from public.vtt_feed_sessions f
						where f.campaign_id = p_campaign_id) end
			order by s.created_at desc limit 1;
			if found then
				raise exception 'Esta sessão já foi encerrada.'
					using errcode = 'PT409', detail = v_session.id::text;
			elsif v_seen is not null then
				raise exception 'O chat da mesa recomeçou enquanto você escrevia. Confira e grave de novo.'
					using errcode = 'PT409', hint = 'feed';
			end if;
		end if;
	end if;

	v_number := coalesce((p_session ->> 'number')::integer, (
		select coalesce(max(s.session_number), 0) + 1 from public.sessions s where s.campaign_id = p_campaign_id
	));
	insert into public.sessions (id, campaign_id, created_by, title, session_number, session_date, data)
	values (
		p_session_id, p_campaign_id, auth.uid(), btrim(p_session ->> 'title'), v_number,
		coalesce(p_session ->> 'date', ''),
		p_session || jsonb_build_object(
			'id', p_session_id, 'number', v_number, 'feedSessionId', v_feed,
			'createdAt', floor(extract(epoch from clock_timestamp()) * 1000))
	);

	perform public.deliver_campaign_loot(p_campaign_id, coalesce(p_deliveries, '[]'::jsonb));

	for v_award in
		select (a ->> 'characterId')::uuid as character_id, (a ->> 'xp')::integer as xp
		from jsonb_array_elements(p_xp) a order by 1
	loop
		if v_award.xp is null or v_award.xp not between 1 and 1000000 then
			raise exception 'O XP precisa ser um número entre 1 e 1.000.000.' using errcode = '22023';
		end if;
		update public.characters c
		set data = c.data || jsonb_build_object(
			'xp', case when c.data ->> 'xp' ~ '^[0-9]{1,9}(\.[0-9]+)?$'
				then (c.data ->> 'xp')::numeric else 0 end + v_award.xp,
			'updatedAt', floor(extract(epoch from clock_timestamp()) * 1000))
		where c.id = v_award.character_id and c.campaign_id = p_campaign_id;
		if not found then
			raise exception 'Uma das fichas saiu da campanha. Confira a lista e tente de novo.'
				using errcode = 'PT409';
		end if;
	end loop;

	perform public.start_feed_session(p_campaign_id);
	return jsonb_build_object('id', p_session_id, 'number', v_number, 'repeated', false);
end;
$$;
revoke all on function public.close_campaign_session(uuid, uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.close_campaign_session(uuid, uuid, jsonb, jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
