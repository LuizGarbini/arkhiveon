create policy "Co-GMs can invite players"
on public.invites for insert to authenticated
with check (
  public.user_campaign_role(campaign_id) = 'editor'
  and invited_by = (select auth.uid())
  and role = 'viewer'
  and status = 'pending'
);
