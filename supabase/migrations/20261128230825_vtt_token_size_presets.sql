create table public.vtt_token_size_presets (
	campaign_id uuid primary key references public.campaigns(id) on delete cascade,
	tiny numeric not null,
	small numeric not null,
	medium numeric not null,
	large numeric not null,
	huge numeric not null,
	gargantuan numeric not null,
	colossal numeric not null,
	constraint vtt_token_size_presets_range check (
		least(tiny, small, medium, large, huge, gargantuan, colossal) >= 0.5
		and greatest(tiny, small, medium, large, huge, gargantuan, colossal) <= 10
		and mod(tiny, 0.5) + mod(small, 0.5) + mod(medium, 0.5) + mod(large, 0.5)
			+ mod(huge, 0.5) + mod(gargantuan, 0.5) + mod(colossal, 0.5) = 0
	)
);

alter table public.vtt_token_size_presets enable row level security;
revoke all on public.vtt_token_size_presets from anon, authenticated;
grant select, insert, update on public.vtt_token_size_presets to authenticated;

create policy "Campaign members read token size presets"
on public.vtt_token_size_presets for select to authenticated
using (public.user_campaign_role(campaign_id) is not null);

create policy "Campaign managers insert token size presets"
on public.vtt_token_size_presets for insert to authenticated
with check (public.user_campaign_role(campaign_id) in ('owner', 'editor'));

create policy "Campaign managers update token size presets"
on public.vtt_token_size_presets for update to authenticated
using (public.user_campaign_role(campaign_id) in ('owner', 'editor'))
with check (public.user_campaign_role(campaign_id) in ('owner', 'editor'));
