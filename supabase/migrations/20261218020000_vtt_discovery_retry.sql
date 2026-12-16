-- O mestre libera outra busca para quem não achou a pista.
--
-- A tentativa continua única por pessoa: só a equipe da mesa a desfaz, e só
-- quando ela não revelou nada nem acionou armadilha. Apagar a linha devolve a
-- pista ao jogador, que precisa de uma revisão nova para reler a cena.
--
-- Aditiva. Rollback: drop function public.vtt_allow_discovery_retry(uuid, uuid, uuid);

begin;

create or replace function public.vtt_allow_discovery_retry(
	p_scene_id uuid,
	p_discovery_id uuid,
	p_user_id uuid
) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
	if auth.uid() is null
		or coalesce(public.user_scene_campaign_role(p_scene_id), '') not in ('owner', 'editor') then
		raise exception 'Só a equipe da mesa permite outra tentativa.' using errcode = '42501';
	end if;

	delete from public.vtt_discovery_attempts attempt
	using public.vtt_scene_discoveries discovery
	where attempt.discovery_id = p_discovery_id
		and attempt.user_id = p_user_id
		and discovery.id = attempt.discovery_id
		and discovery.scene_id = p_scene_id
		and not attempt.found
		and attempt.triggered_body is null
		and attempt.trap_damage is null;
	if not found then
		return false;
	end if;

	insert into public.vtt_scene_discovery_revisions (scene_id)
	values (p_scene_id)
	on conflict (scene_id) do update
		set revision = public.vtt_scene_discovery_revisions.revision + 1;
	return true;
end;
$$;

revoke all on function public.vtt_allow_discovery_retry(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.vtt_allow_discovery_retry(uuid, uuid, uuid) to authenticated;

commit;
