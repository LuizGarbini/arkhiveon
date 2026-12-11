-- Caverns use procedural rocks over the scene's own map and walls.
alter table public.vtt_scenes
	drop constraint vtt_scenes_studio_environment_check,
	add constraint vtt_scenes_studio_environment_check
		check (studio_environment in ('crypt', 'tavern', 'cavern'));
