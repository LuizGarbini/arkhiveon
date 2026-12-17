-- Scene ambience uses the existing edit, publication and visibility rules.
alter table public.vtt_scenes
	drop constraint vtt_scenes_ambience_preset_check,
	add constraint vtt_scenes_ambience_preset_check
		check (ambience_preset in ('rain', 'hearth', 'cave', 'shore', 'crypt'));
