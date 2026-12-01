begin;

create index vtt_scene_interactive_attempts_actor_idx
	on private.vtt_scene_interactive_attempts (actor_id, scene_id, interactive_id, attempt_no desc)
	where (result->>'status') = 'success';

-- Card definitions and receipts reside in private tables. In a player read,
-- always use the text from that reader's own successful receipt.
create function public.get_vtt_mentioned_cards(
	p_campaign_id uuid,
	p_kind text default null,
	p_entity_id text default null,
	p_card_id uuid default null
)
returns table (card_id uuid, scene_id uuid, scene_name text, body text, reveal_url text)
language sql stable security definer set search_path = ''
as $$
	with viewer as (
		select auth.uid() as id, public.user_campaign_role(p_campaign_id) as role
	)
	select card.id, scene.id, scene.name, reveal.body, reveal.url
	from viewer
	join public.vtt_scenes scene on scene.campaign_id = p_campaign_id
	join private.vtt_scene_interactives card on card.scene_id = scene.id
	cross join lateral (
		select card.definition->>'reveal' as body, card.definition->>'revealUrl' as url
		where viewer.role = 'owner'
		union all
		(
			select attempt.result->>'reveal', attempt.result->>'revealUrl'
			from private.vtt_scene_interactive_attempts attempt
			where viewer.role <> 'owner'
				and attempt.scene_id = scene.id and attempt.interactive_id = card.id
				and attempt.actor_id = viewer.id and attempt.result->>'status' = 'success'
			order by attempt.attempt_no desc limit 1
		)
	) reveal
	where viewer.id is not null and viewer.role is not null
		and (viewer.role = 'owner' or scene.is_active)
		and card.definition->>'type' = 'clue'
		and (
			(p_card_id is not null and card.id = p_card_id)
			or (
				p_card_id is null and p_kind in ('character', 'npc', 'session', 'item', 'location', 'lore', 'quest', 'faction', 'scene', 'partyLoot', 'customTemplate')
				and p_entity_id ~ '^[a-zA-Z0-9_-]{1,128}$'
				and strpos(reveal.body, '[[' || p_kind || ':' || p_entity_id || '|') > 0
			)
		)
	order by scene.order_index, card.position, card.id
	limit 30;
$$;

revoke execute on function public.get_vtt_mentioned_cards(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.get_vtt_mentioned_cards(uuid, text, text, uuid) to authenticated;

commit;
