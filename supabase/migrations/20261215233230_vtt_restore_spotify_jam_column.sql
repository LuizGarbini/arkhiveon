-- O esquema original do Drizzle já incluía a coluna. Instalações feitas
-- exclusivamente pelas migrações Supabase também precisam do convite da mesa.
alter table public.campaigns add column if not exists spotify_jam_link text;

-- A allowlist da 0059 só concedeu UPDATE nas colunas presentes naquela data.
-- A política de campanhas continua restringindo a edição ao titular.
grant update (spotify_jam_link) on table public.campaigns to authenticated;
