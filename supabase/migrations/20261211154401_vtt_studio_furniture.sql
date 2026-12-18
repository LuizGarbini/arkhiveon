-- Public Studio objects share the scene's existing access controls.
alter table public.vtt_scenes
	add column studio_furniture jsonb,
	add constraint vtt_scenes_studio_furniture_check
	check (
		case
			when studio_furniture is null then true
			when jsonb_typeof(studio_furniture) = 'array'
				then jsonb_array_length(studio_furniture) <= 320
					and octet_length(studio_furniture::text) <= 98304
			else false
		end
	);

-- Authored environments and normalized furniture belong to a particular map.
create or replace function public.vtt_clear_studio_environment_on_map_change()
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
		new.studio_furniture := null;
	end if;
	return new;
end;
$$;
