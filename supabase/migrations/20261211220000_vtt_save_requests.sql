create table public.vtt_save_requests (
	id uuid primary key default gen_random_uuid(),
	batch_id uuid not null,
	scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
	token_id uuid not null references public.vtt_tokens(id) on delete cascade,
	requested_by uuid references auth.users(id) on delete set null,
	ability text not null check (ability in ('strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma')),
	dc integer not null check (dc > 0),
	label text not null check (length(label) between 1 and 80),
	roll_id uuid references public.vtt_rolls(id) on delete set null,
	total integer,
	cancelled boolean not null default false,
	created_at timestamptz not null default now(),
	unique (batch_id, token_id)
);

create index vtt_save_requests_scene_recent_idx
	on public.vtt_save_requests(scene_id, created_at desc);

alter table public.vtt_save_requests enable row level security;
revoke all on public.vtt_save_requests from public, anon, authenticated;
grant select on public.vtt_save_requests to authenticated;

create function public.vtt_may_see_save_request(p_scene_id uuid, p_token_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
	select exists (
		select 1 from public.vtt_scenes scene
		join public.memberships member on member.campaign_id = scene.campaign_id
		join public.vtt_tokens token on token.scene_id = scene.id
		where scene.id = p_scene_id and token.id = p_token_id
			and member.user_id = auth.uid()
			and (
				member.role = 'owner'
				or (member.role = 'editor' and not token.is_hidden and token.layer <> 'gm')
				or (
					scene.is_active and token.layer = 'token'
					and not token.is_hidden and not token.is_locked
					and (
						token.controlled_by ? auth.uid()::text
						or exists (
							select 1 from public.characters sheet where sheet.id = token.character_id
								and sheet.campaign_id = scene.campaign_id
								and auth.uid() in (sheet.user_id, sheet.created_by)
						)
					)
				)
			)
	)
$$;
revoke all on function public.vtt_may_see_save_request(uuid, uuid) from public, anon;
grant execute on function public.vtt_may_see_save_request(uuid, uuid) to authenticated;

create policy "Controllers and staff read save requests"
	on public.vtt_save_requests for select to authenticated
	using (public.vtt_may_see_save_request(scene_id, token_id));

create function public.request_vtt_saves(
	p_scene_id uuid, p_batch_id uuid, p_ids uuid[], p_ability text, p_dc integer, p_label text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
	v_campaign uuid;
	v_count integer;
begin
	select campaign_id into v_campaign from public.vtt_scenes where id = p_scene_id and is_active;
	if public.user_campaign_role(v_campaign) is distinct from 'owner' then
		raise exception 'Só o mestre pode solicitar salvaguardas na cena publicada.' using errcode = '42501';
	end if;
	v_count := coalesce(cardinality(p_ids), 0);
	if p_batch_id is null or v_count not between 1 and 50
		or (select count(distinct item) from unnest(p_ids) item) <> v_count
		or p_dc is null or p_dc < 1
		or p_ability is null or p_ability not in ('strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma')
		or p_label is null or length(btrim(p_label)) not between 1 and 80
	then
		raise exception 'Revise os alvos, o atributo e a CD da salvaguarda.' using errcode = '22023';
	end if;
	if (select count(*) from public.vtt_tokens where id = any(p_ids)
		and scene_id = p_scene_id and layer <> 'map') <> v_count
	then
		raise exception 'A seleção mudou. Revise os alvos do molde.' using errcode = '22023';
	end if;

	insert into public.vtt_save_requests (batch_id, scene_id, token_id, requested_by, ability, dc, label)
	select p_batch_id, p_scene_id, token_id, auth.uid(), p_ability, p_dc, btrim(p_label)
	from unnest(p_ids) token_id
	on conflict (batch_id, token_id) do nothing;
end;
$$;

create function public.answer_vtt_save(
	p_request_id uuid, p_modifier integer, p_mode text default 'normal'
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_request public.vtt_save_requests;
	v_scene public.vtt_scenes;
	v_token public.vtt_tokens;
	v_role text;
	v_formula text;
	v_roll jsonb;
	v_secret boolean;
begin
	select * into v_request from public.vtt_save_requests where id = p_request_id for update;
	if not found or not public.vtt_may_see_save_request(v_request.scene_id, v_request.token_id) then
		raise exception 'A salvaguarda não está disponível para você.' using errcode = '42501';
	end if;
	if v_request.total is not null then
		return jsonb_build_object('total', v_request.total, 'roll_id', v_request.roll_id);
	end if;
	select * into v_scene from public.vtt_scenes where id = v_request.scene_id and is_active;
	select * into v_token from public.vtt_tokens where id = v_request.token_id
		and scene_id = v_request.scene_id and layer <> 'map' for share;
	if v_scene.id is null or v_token.id is null or v_request.cancelled then
		raise exception 'A salvaguarda foi cancelada ou saiu da cena ativa.' using errcode = '22023';
	end if;
	if p_modifier is null or p_modifier not between -1000000 and 1000000
		or p_mode is null or p_mode not in ('normal', 'kh1', 'kl1')
	then
		raise exception 'Informe um modificador e um modo válidos.' using errcode = '22023';
	end if;
	v_role := public.user_campaign_role(v_scene.campaign_id);
	v_secret := v_token.is_hidden or v_token.layer = 'gm';
	if v_secret and v_role is distinct from 'owner' then
		raise exception 'A salvaguarda não está disponível para você.' using errcode = '42501';
	end if;

	v_formula := case p_mode when 'normal' then '1d20' else '2d20' || p_mode end
		|| case when p_modifier > 0 then '+' || p_modifier::text
			when p_modifier < 0 then p_modifier::text else '' end;
	v_roll := public.roll_dice(
		v_scene.campaign_id,
		v_scene.id,
		v_formula,
		v_secret,
		case when not v_secret then left('Salvaguarda de ' ||
			case v_request.ability
				when 'strength' then 'Força' when 'dexterity' then 'Destreza'
				when 'constitution' then 'Constituição' when 'intelligence' then 'Inteligência'
				when 'wisdom' then 'Sabedoria' when 'charisma' then 'Carisma'
			end || ' · ' || v_token.name, 80) end,
		null
	);
	update public.vtt_save_requests
	set roll_id = (v_roll->>'id')::uuid, total = (v_roll->>'total')::integer
	where id = p_request_id;

	return jsonb_build_object('total', v_roll->'total', 'roll_id', v_roll->'id');
end;
$$;

create function public.cancel_vtt_saves(p_scene_id uuid, p_batch_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
	if public.user_scene_campaign_role(p_scene_id) is distinct from 'owner' then
		raise exception 'Só o mestre pode cancelar este pedido.' using errcode = '42501';
	end if;
	update public.vtt_save_requests set cancelled = true
	where scene_id = p_scene_id and batch_id = p_batch_id and total is null;
end;
$$;

revoke all on function public.request_vtt_saves(uuid, uuid, uuid[], text, integer, text),
	public.answer_vtt_save(uuid, integer, text), public.cancel_vtt_saves(uuid, uuid)
	from public, anon;
grant execute on function public.request_vtt_saves(uuid, uuid, uuid[], text, integer, text),
	public.answer_vtt_save(uuid, integer, text), public.cancel_vtt_saves(uuid, uuid)
	to authenticated;

alter publication supabase_realtime add table public.vtt_save_requests;
