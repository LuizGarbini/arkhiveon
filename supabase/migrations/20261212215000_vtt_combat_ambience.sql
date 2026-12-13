begin;

alter table public.vtt_scenes
	drop constraint vtt_scenes_ambience_preset_check,
	add constraint vtt_scenes_ambience_preset_check
		check (ambience_preset in ('rain', 'hearth', 'cave', 'shore', 'crypt', 'tension')),
	add column combat_ambience_preset text
		check (combat_ambience_preset in ('rain', 'hearth', 'cave', 'shore', 'crypt', 'tension'));

commit;
