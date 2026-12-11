create table public.vtt_scene_passages (
    id uuid primary key default gen_random_uuid(),
    scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
    destination_scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
    label text not null check (char_length(btrim(label)) between 1 and 80),
    x_ratio double precision not null check (x_ratio between 0 and 1),
    y_ratio double precision not null check (y_ratio between 0 and 1),
    check (scene_id <> destination_scene_id)
);

create index vtt_scene_passages_source_idx on public.vtt_scene_passages (scene_id);
create index vtt_scene_passages_destination_idx on public.vtt_scene_passages (destination_scene_id);

alter table public.vtt_scene_passages enable row level security;
revoke all on public.vtt_scene_passages from public, anon, authenticated;
grant select, insert, delete on public.vtt_scene_passages to authenticated;

-- Only the GM who can publish a scene can see or set up its passages.
create policy "Owners manage passages within one campaign"
    on public.vtt_scene_passages
    for all to authenticated
    using (
        exists (
            select 1
            from public.vtt_scenes source
            join public.vtt_scenes destination on destination.campaign_id = source.campaign_id
            where source.id = scene_id and destination.id = destination_scene_id
                and public.user_campaign_role(source.campaign_id) = 'owner'
        )
    )
    with check (
        exists (
            select 1
            from public.vtt_scenes source
            join public.vtt_scenes destination on destination.campaign_id = source.campaign_id
            where source.id = scene_id and destination.id = destination_scene_id
                and public.user_campaign_role(source.campaign_id) = 'owner'
        )
    );
