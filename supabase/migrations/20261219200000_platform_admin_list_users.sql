-- =============================================================================
-- CA8-DB: lista pesquisável de todos os usuários (exclusivo Super-Admin)
-- =============================================================================
-- Aditiva: cria apenas public.admin_list_users. Não altera tabelas, policies
-- nem funções existentes do painel (20261219120000).
-- Gerada apenas; NÃO aplicada em produção sem OK explícito do Luiz.
-- =============================================================================

create or replace function public.admin_list_users(
	p_search text default null,
	p_limit integer default 50,
	p_offset integer default 0
)
returns table (
	user_id uuid,
	email text,
	created_at timestamptz,
	email_confirmed_at timestamptz,
	last_sign_in_at timestamptz,
	plan text,
	is_platform_admin boolean,
	is_super_admin boolean,
	total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_search text;
	v_limit integer;
	v_offset integer;
begin
	-- Trava estrita: só o Super-Admin. anon, usuário comum e admin delegado
	-- recebem 42501. A base de e-mails nunca é exposta a admins delegados.
	if not coalesce(private.is_super_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_search := nullif(btrim(coalesce(p_search, '')), '');
	v_limit := least(greatest(coalesce(p_limit, 50), 1), 100);
	v_offset := greatest(coalesce(p_offset, 0), 0);

	return query
	select
		u.id as user_id,
		u.email::text as email,
		u.created_at,
		u.email_confirmed_at,
		u.last_sign_in_at,
		coalesce(up.plan, 'free')::text as plan,
		(pa.user_id is not null) as is_platform_admin,
		(
			u.id = '0f08efef-f3c0-443b-885c-617aa5066022'::uuid
			and lower(u.email) = 'garbasneto@gmail.com'
			and u.email_confirmed_at is not null
		) as is_super_admin,
		count(*) over ()::bigint as total_count
	from auth.users u
	left join public.user_plans up on up.user_id = u.id
	left join public.platform_admins pa on pa.user_id = u.id
	where u.deleted_at is null
		and (
			v_search is null
			or strpos(lower(coalesce(u.email, '')), lower(v_search)) > 0
		)
	order by u.created_at desc, u.id desc
	limit v_limit
	offset v_offset;
end;
$$;

revoke all on function public.admin_list_users(text, integer, integer) from public, anon;
grant execute on function public.admin_list_users(text, integer, integer) to authenticated;

comment on function public.admin_list_users(text, integer, integer) is
	'CA8: lista paginada e pesquisável de usuários, exclusiva do Super-Admin.';
