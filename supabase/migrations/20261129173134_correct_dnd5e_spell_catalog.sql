-- Preserva os IDs e as magias personalizadas ao corrigir o catálogo de 2014.
-- Escolas conforme a errata oficial do Player's Handbook de 2014.
update public.spells as spell
set name = correction.new_name
from (values
	('Espiga Mental (Mind Spike)', 'Espinho Mental (Mind Spike)'),
	('Sopro do Dragão (Dragon''s Breath)', 'Sopro de Dragão (Dragon''s Breath)')
) as correction(old_name, new_name)
where spell.system = 'dnd5e' and spell.user_id is null
	and spell.is_homebrew is not true and spell.name = correction.old_name;

update public.spells as spell
set school = correction.new_school
from (values
	('Curar Ferimentos em Massa', 'Evocação'),
	('Cura Completa em Massa', 'Evocação'),
	('Revivificar', 'Necromancia')
) as correction(name, new_school)
where spell.system = 'dnd5e' and spell.user_id is null
	and spell.is_homebrew is not true and spell.name = correction.name;

update public.spells
set casting_time = '1 minuto (ritual)'
where system = 'dnd5e' and user_id is null and is_homebrew is not true
	and name = 'Alarme' and casting_time = '1 minuto';
