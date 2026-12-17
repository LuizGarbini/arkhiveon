-- The original Studio grid remains independent of mutable campaign grid settings.
alter table public.vtt_scenes
	add column studio_crypt_floor jsonb,
	add constraint vtt_scenes_studio_crypt_floor_check check (
		case
			when studio_crypt_floor is null then true
			when jsonb_typeof(studio_crypt_floor) = 'object'
				and jsonb_typeof(studio_crypt_floor -> 'columns') = 'number'
				and jsonb_typeof(studio_crypt_floor -> 'rows') = 'number'
				and jsonb_typeof(studio_crypt_floor -> 'cells') = 'array'
			then (studio_crypt_floor ->> 'columns')::numeric between 1 and 120
				and (studio_crypt_floor ->> 'rows')::numeric between 1 and 120
				and jsonb_array_length(studio_crypt_floor -> 'cells') between 1 and 2400
				and octet_length(studio_crypt_floor::text) <= 240000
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
		new.studio_crypt_floor := null;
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
