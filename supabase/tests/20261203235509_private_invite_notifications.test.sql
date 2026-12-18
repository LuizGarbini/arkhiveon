-- Somente no Supabase local descartável. A mesa e os convites usam o mesmo socket.
-- Reproduz a sonda de leitura do Realtime com o tópico de cada tentativa de entrada.
begin;

insert into realtime.messages (id, topic, extension, inserted_at, updated_at)
values ('00000000-0000-4000-8000-000000000111', 'invites:user:00000000-0000-4000-8000-000000000112', 'broadcast', now(), now());

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000112';
set local realtime.topic = 'invites:user:00000000-0000-4000-8000-000000000112';

do $$
begin
  if not exists (select 1 from realtime.messages where id = '00000000-0000-4000-8000-000000000111') then
    raise exception 'Destinatário sem acesso ao próprio canal. Verifique a migração 20261203235509.';
  end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000113';

do $$
begin
  if exists (select 1 from realtime.messages where id = '00000000-0000-4000-8000-000000000111') then
    raise exception 'Outro usuário conseguiu ler o canal privado de convites.';
  end if;
end $$;

reset role;
do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.invites'::regclass
      and tgfoid = 'private.notify_invite_recipient()'::regprocedure
      and tgenabled in ('O', 'A')
  ) then
    raise exception 'O envio de alterações de convite não está ativo.';
  end if;
end $$;

rollback;
