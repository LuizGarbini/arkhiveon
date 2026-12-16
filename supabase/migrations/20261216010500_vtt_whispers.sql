-- Sussurros da mesa, em tabela própria.
--
-- Não entram em vtt_rolls: a policy daquela tabela mostra cada linha a todos os
-- membros, e um cliente antigo exibiria o sussurro como mensagem comum.
-- Só o autor e os destinatários leem a linha. O mestre não tem exceção.
-- A condição usa as colunas da própria linha (e memberships, como na 0052),
-- para o Realtime aplicar a mesma regra a cada assinante.
-- Não há policy nem grant de escrita: a única entrada é send_table_whisper, e
-- um erro nela desfaz tudo. Nenhum caminho daqui grava no feed público.

begin;

create table public.vtt_whispers (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns(id) on delete cascade,
	scene_id uuid references public.vtt_scenes(id) on delete set null,
	session_id uuid not null references public.vtt_feed_sessions(id) on delete cascade,
	author_id uuid not null references auth.users(id) on delete cascade,
	character_id uuid references public.characters(id) on delete set null,
	recipient_ids uuid[] not null,
	message text not null,
	client_key uuid not null,
	created_at timestamptz not null default now(),
	constraint vtt_whispers_recipients check (
		cardinality(recipient_ids) between 1 and 50
		and array_position(recipient_ids, null) is null
		and not (author_id = any (recipient_ids))
	),
	constraint vtt_whispers_message check (char_length(btrim(message)) between 1 and 2000),
	constraint vtt_whispers_author_client_key unique (author_id, client_key)
);

create index vtt_whispers_session_idx
	on public.vtt_whispers (campaign_id, session_id, created_at);

alter table public.vtt_whispers enable row level security;
revoke all on table public.vtt_whispers from public, anon, authenticated;
grant select on table public.vtt_whispers to authenticated;

create policy "Participants read their whispers"
	on public.vtt_whispers
	for select to authenticated
	using (
		(author_id = auth.uid() or auth.uid() = any (recipient_ids))
		and exists (
			select 1 from public.memberships m
			where m.campaign_id = vtt_whispers.campaign_id
				and m.user_id = auth.uid()
		)
	);

create function public.send_table_whisper(
	p_client_key uuid,
	p_campaign_id uuid,
	p_scene_id uuid,
	p_recipient_ids uuid[],
	p_message text,
	p_character_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_uid uuid := auth.uid();
	v_role text;
	v_message text := btrim(p_message);
	v_recipients uuid[];
	v_sent public.vtt_whispers;
	v_id uuid;
begin
	v_role := public.vtt_require_member(p_campaign_id);
	if p_client_key is null then
		raise exception 'Envio sem identificação.' using errcode = '22023';
	end if;
	if v_message is null or char_length(v_message) not between 1 and 2000 then
		raise exception 'A mensagem precisa ter de 1 a 2000 caracteres.' using errcode = '22023';
	end if;
	select array_agg(distinct person order by person) into v_recipients
	from unnest(p_recipient_ids) person
	where person is distinct from v_uid;
	if v_recipients is null then
		raise exception 'Escolha quem vai receber o sussurro.' using errcode = '22023';
	end if;

	perform pg_advisory_xact_lock(
		hashtextextended(v_uid::text || ':' || p_client_key::text, 0)
	);
	select * into v_sent from public.vtt_whispers
	where author_id = v_uid and client_key = p_client_key;
	if v_sent.id is not null then
		if v_sent.campaign_id is distinct from p_campaign_id
			or v_sent.recipient_ids is distinct from v_recipients then
			raise exception 'Este envio já foi usado em outra mensagem.' using errcode = '22023';
		end if;
		return v_sent.id;
	end if;

	if exists (
		select 1 from unnest(v_recipients) person
		where not exists (
			select 1 from public.memberships m
			where m.campaign_id = p_campaign_id and m.user_id = person
		)
	) then
		raise exception 'Um dos destinatários não participa desta mesa. Nada foi enviado.'
			using errcode = '42501';
	end if;

	perform public.vtt_assert_scene(p_campaign_id, p_scene_id);
	perform public.vtt_assert_character(p_campaign_id, p_character_id, v_role);

	insert into public.vtt_whispers (
		campaign_id, scene_id, session_id, author_id, character_id,
		recipient_ids, message, client_key
	) values (
		p_campaign_id, p_scene_id,
		public.vtt_open_feed_session(p_campaign_id, v_uid, false),
		v_uid, p_character_id, v_recipients, v_message, p_client_key
	)
	returning id into v_id;
	return v_id;
end;
$$;

revoke all on function public.send_table_whisper(uuid, uuid, uuid, uuid[], text, uuid) from public, anon;
grant execute on function public.send_table_whisper(uuid, uuid, uuid, uuid[], text, uuid) to authenticated;

alter publication supabase_realtime add table public.vtt_whispers;

commit;
