-- Frase curta que a mesa lê ao chegar em uma cena. Opcional: sem ela, a
-- chegada mostra só o nome do lugar. O site anterior ignora a coluna.
alter table public.vtt_scenes
	add column if not exists arrival_text text;

do $$
begin
	if not exists (
		select 1 from pg_constraint
		where conname = 'vtt_scenes_arrival_text_check'
			and conrelid = 'public.vtt_scenes'::regclass
	) then
		alter table public.vtt_scenes
			add constraint vtt_scenes_arrival_text_check
			check (arrival_text is null or char_length(btrim(arrival_text)) between 1 and 240);
	end if;
end
$$;

comment on column public.vtt_scenes.arrival_text is
	'Frase curta mostrada a todos na chegada à cena. Não guarda segredos.';

notify pgrst, 'reload schema';
