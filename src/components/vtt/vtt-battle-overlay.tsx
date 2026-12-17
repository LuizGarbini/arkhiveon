import type { ComponentProps } from "react";
import type { VTTCharacterOwner } from "@/lib/vtt/permissions";
import { VTTBattleMoment } from "./vtt-battle-moment";
import { VTTDeathSave } from "./vtt-death-save";
import { VTTSpellFollow } from "./vtt-spell-follow";

/** O que a luta mostra por cima das duas vistas: avisos e o próximo passo. */
export function VTTBattleOverlay({
	quiet,
	characterOwners,
	...follow
}: {
	/** Ficha aberta no celular ou prévia do jogador: nada por cima. */
	quiet: boolean;
	characterOwners: readonly VTTCharacterOwner[];
} & ComponentProps<typeof VTTSpellFollow>) {
	if (quiet) return null;
	return (
		<>
			<VTTBattleMoment />
			<VTTDeathSave characterOwners={characterOwners} />
			<VTTSpellFollow {...follow} />
		</>
	);
}
