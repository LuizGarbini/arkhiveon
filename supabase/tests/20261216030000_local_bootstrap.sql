-- Bootstrap LOCAL descartável do teste de campanha portátil. Não é migração.
-- Réplica mínima do que gotrue, storage-api e realtime criam em produção.
-- Rode como supabase_admin num contêiner novo, antes das migrações.
grant usage on schema auth, storage, realtime to anon, authenticated, service_role, postgres;
grant all on schema storage, realtime to postgres;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub',true),''), nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'),'')::uuid $$;
create table storage.buckets(id text primary key, name text not null, owner uuid, public boolean default false, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
alter table storage.objects enable row level security;
alter table storage.objects owner to postgres; alter table storage.buckets owner to postgres;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
create table realtime.messages(id uuid default gen_random_uuid(), topic text, extension text, payload jsonb, event text, private boolean default false, inserted_at timestamp default now(), updated_at timestamp default now());
alter table realtime.messages enable row level security; alter table realtime.messages owner to postgres;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic',true),'') $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.messages(payload,event,topic,private,extension) values(payload,event,topic,private,'broadcast') $$;
grant select,insert,update,delete on all tables in schema storage to authenticated, anon, service_role;
grant references, select on auth.users to postgres;
grant all on auth.users to postgres;
do $$ begin if not exists(select 1 from pg_publication where pubname='supabase_realtime') then create publication supabase_realtime; end if; end $$;
alter publication supabase_realtime owner to postgres;
