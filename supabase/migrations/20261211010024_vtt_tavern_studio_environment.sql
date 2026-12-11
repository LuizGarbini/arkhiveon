-- A estalagem é mais um ambiente embutido no cliente, com as mesmas permissões da cripta.
alter table public.vtt_scenes
	drop constraint vtt_scenes_studio_environment_check,
	add constraint vtt_scenes_studio_environment_check
		check (studio_environment in ('crypt', 'tavern'));
