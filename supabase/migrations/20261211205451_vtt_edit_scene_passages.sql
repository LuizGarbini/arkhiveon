-- Keep the existing owner and same-campaign checks for passage edits.
grant update (label, destination_scene_id)
    on public.vtt_scene_passages to authenticated;
