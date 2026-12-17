import { useRPGStore } from "./store";
import type { Character } from "./store/types";
import { getSupabase } from "./supabase";

/**
 * Vaga aberta: herói pronto que ainda é do mestre. Quando um jogador o pega, a
 * ficha passa a ser dele e a marca some, no banco.
 */
export function isOpenSeat(
	character: Pick<Character, "seat" | "createdBy">,
	masterId: string | undefined,
) {
	return (
		character.seat === "open" &&
		Boolean(masterId) &&
		character.createdBy === masterId
	);
}

/** O herói de cada jogador é a ficha que ele tem na campanha. */
export function heroOf<T extends Pick<Character, "createdBy">>(
	characters: readonly T[],
	userId: string | undefined,
) {
	if (!userId) return undefined;
	return characters.find((character) => character.createdBy === userId);
}

export function openSeats<T extends Pick<Character, "seat" | "createdBy">>(
	characters: readonly T[],
	masterId: string | undefined,
) {
	return characters.filter((character) => isOpenSeat(character, masterId));
}

/** O jogador pega o herói. Rejeita com a mensagem pronta para a tela. */
export async function claimOpenSeat(characterId: string, userId: string) {
	const client = getSupabase();
	if (!client) throw new Error("Conecte-se para escolher um herói.");
	const { error } = await client.rpc("claim_open_seat", {
		p_character_id: characterId,
	});
	if (error) {
		const told = error.code === "PT409" || error.code === "42501";
		throw new Error(
			told
				? error.message
				: "Não foi possível pegar este herói. Tente de novo.",
		);
	}
	useRPGStore.setState((state) => ({
		characters: state.characters.map((character) => {
			if (character.id !== characterId) return character;
			const { seat: _closed, ...rest } = character;
			return { ...rest, createdBy: userId };
		}),
	}));
}
