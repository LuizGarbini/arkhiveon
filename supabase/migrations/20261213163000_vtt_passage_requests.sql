begin;

create table public.vtt_passage_requests (
    id uuid primary key default gen_random_uuid(),
    scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
    passage_id uuid not null references public.vtt_scene_passages(id) on delete cascade,
    requester_id uuid not null references auth.users(id) on delete cascade,
    requested_at timestamptz not null default now(),
    unique (scene_id, requester_id)
);

alter table public.vtt_passage_requests enable row level security;
revoke all on public.vtt_passage_requests from public, anon, authenticated;
grant select, delete on public.vtt_passage_requests to authenticated;

create policy "Campaign owner reviews passage requests"
    on public.vtt_passage_requests for all to authenticated
    using (
        exists (
            select 1 from public.vtt_scenes scene
            where scene.id = scene_id
                and public.user_campaign_role(scene.campaign_id) = 'owner'
        )
    );

alter publication supabase_realtime add table public.vtt_passage_requests;

create function public.request_vtt_passage(
    p_scene_id uuid,
    p_token_id uuid,
    p_passage_id uuid
) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
    if auth.uid() is null or not exists (
        select 1 from public.vtt_player_passages(p_scene_id, p_token_id) passage
        where passage.id = p_passage_id
    ) then
        return false;
    end if;

    insert into public.vtt_passage_requests (scene_id, passage_id, requester_id)
    values (p_scene_id, p_passage_id, auth.uid())
    on conflict (scene_id, requester_id) do update
    set id = excluded.id,
        passage_id = excluded.passage_id,
        requested_at = excluded.requested_at
    where vtt_passage_requests.passage_id <> excluded.passage_id
        or vtt_passage_requests.requested_at <= now() - interval '10 minutes';
    return true;
end;
$$;

revoke all on function public.request_vtt_passage(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.request_vtt_passage(uuid, uuid, uuid) to authenticated;

commit;
