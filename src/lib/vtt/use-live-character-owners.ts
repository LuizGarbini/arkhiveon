import { useMemo } from "react";
import { useRPGStore } from "@/lib/store";
import type { VTTCharacterOwner } from "./permissions";

/**
 * Junta a lista lida ao abrir a mesa com as trocas de jogador que chegam depois
 * pelo Realtime das fichas. Devolve o mesmo array enquanto ninguém muda: a mesa
 * redesenha as peças quando esta lista muda.
 */
export function useLiveCharacterOwners(
	fetched: readonly VTTCharacterOwner[],
): readonly VTTCharacterOwner[] {
	const known = useRPGStore((state) =>
		state.characters
			.map((character) => `${character.id}=${character.createdBy ?? ""}`)
			.join("|"),
	);
	return useMemo(() => {
		const current = new Map(
			known.split("|").map((pair) => {
				const [id = "", createdBy = ""] = pair.split("=");
				return [id, createdBy] as const;
			}),
		);
		let changed = false;
		const merged = fetched.map((owner) => {
			const createdBy = current.get(owner.id);
			if (!createdBy || createdBy === owner.createdBy) return owner;
			changed = true;
			// Quem recebe a ficha passa a ser o único dono dela.
			return { id: owner.id, createdBy, userId: null };
		});
		const listed = new Set(fetched.map(({ id }) => id));
		for (const [id, createdBy] of current) {
			if (!id || !createdBy || listed.has(id)) continue;
			changed = true;
			merged.push({ id, createdBy, userId: null });
		}
		return changed ? merged : fetched;
	}, [fetched, known]);
}
