begin;

-- Só a revisão circula pelo Realtime. Uma carta pode vir de uma cena
-- que o jogador já não tem permissão para consultar.
create table public.vtt_campaign_letter_revisions (
    id uuid primary key default gen_random_uuid(),
    campaign_id uuid not null unique references public.campaigns(id) on delete cascade,
    revision bigint not null default 1
);

alter table public.vtt_campaign_letter_revisions enable row level security;
revoke all on public.vtt_campaign_letter_revisions from public, anon, authenticated;
grant select on public.vtt_campaign_letter_revisions to authenticated;
create policy "Participants read campaign letter revisions"
    on public.vtt_campaign_letter_revisions for select to authenticated
    using (public.user_campaign_role(campaign_id) in ('owner', 'editor', 'viewer'));

create function private.bump_vtt_campaign_letters(p_campaign_id uuid)
returns void language sql security definer set search_path = ''
as $$
    insert into public.vtt_campaign_letter_revisions (campaign_id)
    select id from public.campaigns where id = p_campaign_id
    on conflict (campaign_id) do update
        set revision = public.vtt_campaign_letter_revisions.revision + 1;
$$;
revoke all on function private.bump_vtt_campaign_letters(uuid) from public, anon, authenticated;

create function private.notify_vtt_campaign_letters()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
    if tg_table_name = 'vtt_scenes' then
        -- Antes da cascata, ainda temos a campanha de origem e as cartas.
        if exists (select 1 from public.vtt_scene_discoveries
            where scene_id = old.id and shared_letter is not null) then
            perform private.bump_vtt_campaign_letters(old.campaign_id);
            if tg_op = 'UPDATE' then
                perform private.bump_vtt_campaign_letters(new.campaign_id);
            end if;
        end if;
        return case when tg_op = 'DELETE' then old else new end;
    end if;

    if tg_op = 'UPDATE' and new.shared_letter is not distinct from old.shared_letter then
        return new;
    end if;
    if tg_op <> 'DELETE' and new.shared_letter is not null then
        new.shared_letter := new.shared_letter || jsonb_build_object('shared_at', now());
    end if;
    if (tg_op <> 'INSERT' and old.shared_letter is not null)
        or (tg_op <> 'DELETE' and new.shared_letter is not null) then
        perform private.bump_vtt_campaign_letters((
            select campaign_id from public.vtt_scenes
            where id = case when tg_op = 'DELETE' then old.scene_id else new.scene_id end
        ));
    end if;
    return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function private.notify_vtt_campaign_letters() from public, anon, authenticated;

create trigger vtt_campaign_letter_change
    before insert or update of shared_letter or delete on public.vtt_scene_discoveries
    for each row execute function private.notify_vtt_campaign_letters();
create trigger vtt_campaign_letter_scene_delete
    before delete on public.vtt_scenes
    for each row execute function private.notify_vtt_campaign_letters();
create trigger vtt_campaign_letter_scene_move
    before update of campaign_id on public.vtt_scenes
    for each row when (old.campaign_id is distinct from new.campaign_id)
    execute function private.notify_vtt_campaign_letters();

alter publication supabase_realtime add table public.vtt_campaign_letter_revisions;

-- Não expor a cena, a ficha de origem, o rascunho atual ou os testes.
-- Cartas anteriores à migração não têm data de compartilhamento.
create function public.vtt_campaign_letters(p_campaign_id uuid)
returns table (id uuid, title text, body text, entity_links jsonb, shared_at timestamptz)
language sql stable security definer set search_path = ''
as $$
    select d.id,
        d.shared_letter->>'title',
        d.shared_letter->>'body',
        coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', link->>'id', 'entityId', link->>'entityId', 'entityKind', link->>'entityKind'
            ))
            from jsonb_array_elements(case when jsonb_typeof(d.shared_letter->'entity_links') = 'array'
                then d.shared_letter->'entity_links' else '[]'::jsonb end) link
        ), '[]'::jsonb),
        (d.shared_letter->>'shared_at')::timestamptz
    from public.vtt_scene_discoveries d
    join public.vtt_scenes s on s.id = d.scene_id
    where s.campaign_id = p_campaign_id
        and (select public.user_campaign_role(p_campaign_id)) in ('owner', 'editor', 'viewer')
        and d.shared_letter is not null
        and jsonb_typeof(d.shared_letter->'title') = 'string'
        and jsonb_typeof(d.shared_letter->'body') = 'string'
    order by 5 desc nulls last, d.id;
$$;
revoke all on function public.vtt_campaign_letters(uuid) from public, anon;
grant execute on function public.vtt_campaign_letters(uuid) to authenticated;

commit;
