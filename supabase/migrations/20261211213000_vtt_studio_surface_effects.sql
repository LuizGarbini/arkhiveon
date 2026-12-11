-- Surface effects follow the map image and use the scene's existing permissions.
alter table public.vtt_scenes
	add column studio_surface_effects jsonb,
	add constraint vtt_scenes_studio_surface_effects_check
	check (
		case
			when studio_surface_effects is null then true
			when jsonb_typeof(studio_surface_effects) = 'array'
				then jsonb_array_length(studio_surface_effects) <= 64
					and octet_length(studio_surface_effects::text) <= 540000
			else false
		end
	);

create or replace function public.vtt_clear_studio_environment_on_map_change()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
	if new.map_image_url is distinct from old.map_image_url
		or new.width is distinct from old.width
		or new.height is distinct from old.height
	then
		new.studio_environment := null;
		new.studio_furniture := null;
		new.studio_water := null;
		new.studio_surface_effects := null;
	end if;
	return new;
end;
$$;
