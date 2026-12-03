-- Read the active campaign and the shared quota of its owner.
-- Legacy uploads can predate storage_objects, so reconcile known object keys
-- before summing. Legacy PDFs never updated the old user_plans counter.
create or replace function public.campaign_storage_summary(p_campaign_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_uid uuid := auth.uid();
	v_payer uuid;
	v_plan text;
	v_metered bigint;
	v_since timestamptz;
	v_payer_files bigint;
	v_unmetered_pdfs bigint;
	v_campaign_used bigint;
	v_images bigint;
	v_pdfs bigint;
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para ver o consumo da mesa.' using errcode = '28000';
	end if;

	v_payer := private.storage_resolve_payer(v_uid, p_campaign_id);
	if p_campaign_id is null or v_payer is null then
		raise exception 'Você não tem acesso ao consumo desta mesa.' using errcode = '42501';
	end if;

	select plan, storage_used_bytes, over_limit_since
	into v_plan, v_metered, v_since
	from public.user_plans
	where user_id = v_payer;
	v_plan := coalesce(v_plan, 'free');

	with owned_campaigns as (
		select id
		from public.campaigns
		where owner_id = v_payer
	), raw_objects as (
		select
			o.bucket, o.r2_key, o.campaign_id,
			case when o.kind = 'image' then 'image' else 'pdf' end as category,
			o.size_bytes, true as in_meter
		from public.storage_objects o
		where o.owner_id = v_payer or o.campaign_id in (select id from owned_campaigns)
		union all
		select 'images', i.storage_key, i.campaign_id, 'image', i.size_bytes, true
		from public.image_assets i
		where i.campaign_id in (select id from owned_campaigns)
			and i.storage_key is not null and i.storage_key <> ''
		union all
		select 'library', f.r2_key, f.campaign_id, 'pdf', f.size_bytes, false
		from public.campaign_library_files f
		where f.campaign_id in (select id from owned_campaigns) and f.status = 'ready'
	), objects as (
		select
			max(size_bytes) as size_bytes,
			bool_or(campaign_id = p_campaign_id) as in_campaign,
			bool_or(in_meter) as in_meter,
			category
		from raw_objects
		group by bucket, r2_key, category
	)
	select
		coalesce(sum(size_bytes) filter (where in_meter), 0),
		coalesce(sum(size_bytes) filter (where not in_meter), 0),
		coalesce(sum(size_bytes) filter (where in_campaign), 0),
		coalesce(sum(size_bytes) filter (where in_campaign and category = 'image'), 0),
		coalesce(sum(size_bytes) filter (where in_campaign and category = 'pdf'), 0)
	into v_payer_files, v_unmetered_pdfs, v_campaign_used, v_images, v_pdfs
	from objects;

	return jsonb_build_object(
		'campaign_used', v_campaign_used,
		'campaign_images', v_images,
		'campaign_pdfs', v_pdfs,
		'payer_used', greatest(coalesce(v_metered, 0), v_payer_files) + v_unmetered_pdfs,
		'payer_limit', public.storage_limit(v_plan),
		'payer_plan', v_plan,
		'is_owner', v_uid = v_payer,
		'over_limit_since', v_since
	);
end;
$$;

revoke all on function public.campaign_storage_summary(uuid) from public, anon;
grant execute on function public.campaign_storage_summary(uuid) to authenticated;
