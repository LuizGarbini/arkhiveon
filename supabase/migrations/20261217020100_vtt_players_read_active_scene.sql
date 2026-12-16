-- O jogador já só enxerga a cena em jogo (vtt_scenes), mas peças, paredes,
-- luzes e névoa conferiam apenas se ele era da campanha. Uma peça colocada numa
-- cena fechada chegava ao navegador dele na hora. Agora as quatro perguntam a
-- mesma coisa, em um lugar só. Vale para consulta e para o Realtime.
--
-- O site antigo já lê só a cena ativa. Pode ser aplicada antes ou depois dele.
begin;

create or replace function public.can_read_vtt_scene(p_scene_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
    select exists (
        select 1 from public.vtt_scenes s
        join public.memberships m on m.campaign_id = s.campaign_id
        where s.id = p_scene_id and m.user_id = auth.uid()
            and (s.is_active or m.role in ('owner', 'editor'))
    );
$$;
revoke all on function public.can_read_vtt_scene(uuid) from public;
-- anon também: sem a permissão, uma leitura sem login daria erro em vez de vazio.
grant execute on function public.can_read_vtt_scene(uuid) to anon, authenticated;

alter policy "Users can view tokens based on role and layer" on public.vtt_tokens
    using (
        public.user_scene_campaign_role(scene_id) in ('owner', 'editor')
        or (layer <> 'gm' and not is_hidden and public.can_read_vtt_scene(scene_id))
    );
alter policy "Campaign participants can view walls" on public.vtt_walls
    using (public.can_read_vtt_scene(scene_id));
alter policy "Campaign participants can view light zones" on public.vtt_light_zones
    using (public.can_read_vtt_scene(scene_id));
alter policy "Members can view fog state" on public.vtt_fog_states
    using (public.can_read_vtt_scene(scene_id));

commit;
