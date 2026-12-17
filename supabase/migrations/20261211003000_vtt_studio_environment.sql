-- Persiste o ambiente para que cada participante possa abrir a mesma cena em 3D.
-- A leitura e a escrita continuam sujeitas às políticas existentes de vtt_scenes.
alter table public.vtt_scenes
	add column studio_environment text
	check (studio_environment is null or studio_environment = 'crypt');

create function public.vtt_clear_studio_environment_on_map_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
	if new.map_image_url is distinct from old.map_image_url
		or new.width is distinct from old.width
		or new.height is distinct from old.height
	then
		new.studio_environment := null;
	end if;
	return new;
end;
$$;

create trigger vtt_clear_studio_environment_on_map_change
before update of map_image_url, width, height on public.vtt_scenes
for each row execute function public.vtt_clear_studio_environment_on_map_change();
