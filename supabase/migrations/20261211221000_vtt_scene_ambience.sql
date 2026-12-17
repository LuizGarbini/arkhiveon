-- Scene sound follows the existing visibility, edit policies and Realtime publication.
alter table public.vtt_scenes
    add column ambience_preset text
    constraint vtt_scenes_ambience_preset_check
    check (ambience_preset in ('rain', 'hearth', 'cave', 'shore'));
