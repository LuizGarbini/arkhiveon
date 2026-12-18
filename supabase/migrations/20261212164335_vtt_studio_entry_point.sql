alter table public.vtt_scenes
	add column studio_entry_x_ratio double precision,
	add column studio_entry_y_ratio double precision,
	add constraint vtt_scenes_studio_entry_point_check check (
		(studio_entry_x_ratio is null and studio_entry_y_ratio is null)
		or (
			studio_entry_x_ratio is not null and studio_entry_y_ratio is not null
			and studio_entry_x_ratio between 0 and 1
			and studio_entry_y_ratio between 0 and 1
		)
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
		new.arrival_x_ratio := null;
		new.arrival_y_ratio := null;
		new.studio_entry_x_ratio := null;
		new.studio_entry_y_ratio := null;
	end if;
	return new;
end;
$$;
