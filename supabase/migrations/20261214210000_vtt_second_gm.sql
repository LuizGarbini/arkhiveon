-- Piloto por campanha. Uma linha habilita a opção, sem conceder acesso.
-- A titularidade, o papel de editor e as cotas continuam nas tabelas de origem.
begin;

create table public.vtt_second_gms (
    campaign_id uuid primary key references public.campaigns(id) on delete cascade,
    user_id uuid references auth.users(id) on delete set null
);
alter table public.vtt_second_gms enable row level security;
revoke all on public.vtt_second_gms from public, anon, authenticated;
grant select on public.vtt_second_gms to authenticated;

-- Todos os editores precisam receber o UPDATE de revogação (user_id nulo).
create policy "Staff can see the VTT delegation" on public.vtt_second_gms
    for select to authenticated using (public.user_campaign_role(campaign_id) in ('owner', 'editor'));
alter publication supabase_realtime add table public.vtt_second_gms;

-- Mesmo recorte da Rise of Tiamat usado em 0037. Nenhum e-mail ou papel fixo.
insert into public.vtt_second_gms (campaign_id)
select id from public.campaigns where id = '3e9555fc-085e-43dd-a063-bcd02847032d';

create function public.is_vtt_gm(p_campaign_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.campaigns c
        where c.id = p_campaign_id and c.owner_id = auth.uid()
    ) or exists (
        select 1 from public.vtt_second_gms g
        join public.memberships m using (campaign_id, user_id)
        where g.campaign_id = p_campaign_id and g.user_id = auth.uid() and m.role = 'editor'
    );
$$;
revoke all on function public.is_vtt_gm(uuid) from public, anon;
grant execute on function public.is_vtt_gm(uuid) to authenticated;

create function public.set_vtt_second_gm(p_campaign_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
    -- Serializa a decisão com uma eventual transferência da campanha.
    perform 1 from public.campaigns
        where id = p_campaign_id and owner_id = auth.uid() for update;
    if not found then
        raise exception 'Somente o titular pode alterar o segundo mestre.' using errcode = '42501';
    end if;
    if p_user_id is not null then
        perform 1 from public.memberships
            where campaign_id = p_campaign_id and user_id = p_user_id and role = 'editor'
            for update;
        if not found then
            raise exception 'Escolha um co-mestre desta campanha.' using errcode = '22023';
        end if;
    end if;
    update public.vtt_second_gms set user_id = p_user_id where campaign_id = p_campaign_id;
    if not found then
        raise exception 'Opção indisponível nesta campanha.' using errcode = '42501';
    end if;
end;
$$;
revoke all on function public.set_vtt_second_gm(uuid, uuid) from public, anon;
grant execute on function public.set_vtt_second_gm(uuid, uuid) to authenticated;

-- Sair e voltar, mudar de função ou transferir a mesa exige nova autorização.
create function public.clear_vtt_second_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if tg_table_name = 'campaigns' then
        update public.vtt_second_gms set user_id = null
            where campaign_id = old.id and user_id is not null;
    elsif old.role = 'editor' then
        update public.vtt_second_gms set user_id = null
            where campaign_id = old.campaign_id and user_id = old.user_id;
    end if;
    return null;
end;
$$;
revoke all on function public.clear_vtt_second_gm() from public, anon, authenticated;
create trigger vtt_revoke_on_member_exit after delete on public.memberships
    for each row execute function public.clear_vtt_second_gm();
create trigger vtt_revoke_on_member_change after update of role, user_id, campaign_id on public.memberships
    for each row when ((old.role, old.user_id, old.campaign_id) is distinct from (new.role, new.user_id, new.campaign_id))
    execute function public.clear_vtt_second_gm();
create trigger vtt_revoke_on_owner_change after update of owner_id on public.campaigns
    for each row when (old.owner_id is distinct from new.owner_id)
    execute function public.clear_vtt_second_gm();

-- Só no piloto, limitar o editor comum à cena publicada e aos tokens visíveis
-- também na API. Políticas restritivas nunca dão acesso a quem não o tinha.
create function public.vtt_limited_editor(p_campaign_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.vtt_second_gms g
        join public.memberships m on m.campaign_id = g.campaign_id
        where g.campaign_id = p_campaign_id and m.user_id = auth.uid()
          and m.role = 'editor' and g.user_id is distinct from auth.uid()
    );
$$;
revoke all on function public.vtt_limited_editor(uuid) from public, anon;
grant execute on function public.vtt_limited_editor(uuid) to authenticated;

create policy "Pilot limits scene access" on public.vtt_scenes as restrictive
    for select to authenticated using (is_active or not public.vtt_limited_editor(campaign_id));
create policy "Pilot limits scene creation" on public.vtt_scenes as restrictive
    for insert to authenticated with check (not public.vtt_limited_editor(campaign_id));
create policy "Pilot limits scene editing" on public.vtt_scenes as restrictive
    for update to authenticated using (not public.vtt_limited_editor(campaign_id))
    with check (not public.vtt_limited_editor(campaign_id));
create policy "Pilot limits scene deletion" on public.vtt_scenes as restrictive
    for delete to authenticated using (not public.vtt_limited_editor(campaign_id));

create policy "Pilot limits access to secret pieces" on public.vtt_tokens as restrictive
    for all to authenticated using (
        public.user_scene_campaign_role(scene_id) <> 'editor' or exists (
            select 1 from public.vtt_scenes s where s.id = scene_id
              and ((not is_hidden and layer <> 'gm') or not public.vtt_limited_editor(s.campaign_id))
        )
    );

notify pgrst, 'reload schema';
commit;
