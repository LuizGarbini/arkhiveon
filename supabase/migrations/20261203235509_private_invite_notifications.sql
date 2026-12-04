-- Send an invalidation only to the invitee. The client fetches details under
-- the existing invites SELECT policy, including when an invite is revoked.
create schema if not exists private;

create policy "Users receive their own invite notifications"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and (select realtime.topic()) = 'invites:user:' || (select auth.uid())::text
);

create function private.notify_invite_recipient()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient_email text;
  recipient_id uuid;
begin
  if tg_op = 'DELETE' then
    recipient_email := old.email;
  else
    recipient_email := new.email;
  end if;

  for recipient_id in
    select u.id
    from auth.users u
    where u.email = lower(btrim(recipient_email))
  loop
    perform realtime.send('{}'::jsonb, 'changed', 'invites:user:' || recipient_id::text, true);
  end loop;

  return null;
end;
$$;

revoke all on function private.notify_invite_recipient() from public, anon, authenticated;

create trigger notify_invite_recipient
after insert or update of status or delete
on public.invites
for each row execute function private.notify_invite_recipient();
