-- A ficha de uma rolagem secreta sai da linha pública, como já saiu o rótulo.
-- Ela passa para vtt_roll_results.details.character_id, com a mesma leitura do
-- total. As rolagens antigas são movidas; nada é apagado.
--
-- O que a linha secreta ainda mostra à mesa, de propósito:
--   author_id   quem rolou. A interface já diz "Mestre rolou em segredo".
--   scene_id    um uuid. O jogador só consegue ler a cena que está em jogo, e o
--               dano com alvo confere a cena por esta coluna.
--   session_id, created_at, client_key   sessão, horário e chave sorteada.
-- Nenhum deles aponta o alvo ou o teste. formula, label, message e character_id
-- ficam nulos, e o alvo do dano (details.attack_damage) nunca esteve na linha.

begin;

update public.vtt_roll_results o
set details = o.details || jsonb_build_object('character_id', r.character_id)
from public.vtt_rolls r
where r.id = o.roll_id and r.is_secret and r.character_id is not null;

-- A tabela tem identidade FULL: o Realtime mandaria a linha antiga, com o segredo,
-- a quem estiver na mesa. Só durante esta mudança, o evento leva apenas o id.
alter table public.vtt_rolls replica identity default;

update public.vtt_rolls r
set character_id = null
where r.is_secret and r.character_id is not null
	and exists (select 1 from public.vtt_roll_results o where o.roll_id = r.id);

alter table public.vtt_rolls replica identity full;

-- roll_dice e roll_dice_once chamam este nome. O dado continua no núcleo; aqui
-- só se decide onde a ficha fica gravada.
alter function private.vtt_roll_dice(uuid, uuid, uuid, text, boolean, text, uuid)
	rename to vtt_roll_dice_core;

create function private.vtt_roll_dice(
	p_client_key uuid,
	p_campaign_id uuid,
	p_scene_id uuid,
	p_formula text,
	p_secret boolean,
	p_label text,
	p_character_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_roll jsonb;
begin
	if coalesce(p_secret, false) is false or p_character_id is null then
		return private.vtt_roll_dice_core(
			p_client_key, p_campaign_id, p_scene_id, p_formula, p_secret, p_label, p_character_id
		);
	end if;

	perform public.vtt_assert_character(
		p_campaign_id, p_character_id, public.vtt_require_member(p_campaign_id)
	);
	v_roll := private.vtt_roll_dice_core(
		p_client_key, p_campaign_id, p_scene_id, p_formula, p_secret, p_label, null
	);
	-- O reenvio da mesma chave devolve a rolagem anterior e mantém a ficha dela.
	update public.vtt_roll_results
	set details = details || jsonb_build_object('character_id', p_character_id)
	where roll_id = (v_roll->>'id')::uuid and not details ? 'character_id';
	return v_roll;
end;
$$;

revoke all on function private.vtt_roll_dice(uuid, uuid, uuid, text, boolean, text, uuid) from public, anon, authenticated;

commit;
