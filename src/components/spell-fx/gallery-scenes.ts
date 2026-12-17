import {
	SPELL_DIRECTION_IDS,
	type SpellDirectionId,
} from "@/lib/vtt/spell-fx/directions";
import { FAMILY_FX, GENERIC_FX } from "@/lib/vtt/spell-fx/families";
import { OWN_FX } from "@/lib/vtt/spell-fx/own";
import {
	type FxPoint,
	type FxScene,
	SPELL_FAMILIES,
	type SpellFamily,
	type SpellFx,
	type SpellTone,
} from "@/lib/vtt/spell-fx/types";

export type GalleryEntry = { id: string; fx: SpellFx; own: boolean };
export const GALLERY_ENTRIES: GalleryEntry[] = [
	...SPELL_DIRECTION_IDS.map((id: SpellDirectionId) => ({
		id: id as string,
		fx: OWN_FX[id],
		own: true,
	})),
	...SPELL_FAMILIES.map((id: SpellFamily) => ({
		id: `familia-${id}`,
		fx: FAMILY_FX[id],
		own: false,
	})),
	{ id: "generica", fx: GENERIC_FX, own: false },
];

const GROUP: FxPoint[] = [
	[2.5, 0.6, -0.3],
	[3.2, 0.6, 1.5],
	[2, 0.6, -2],
	[0.8, 0.6, 1.6],
];
/** Saem de quem conjura e não apontam ninguém. */
const SELF = /misty|teleport|ward|guardians|boon|sense|shift/;

/** Monta a cena de exemplo: quem recebe e onde fica cada um depende da magia. */
export function sceneFor(
	id: string,
	count: number,
	darts: number,
	tone: SpellTone,
): FxScene {
	return {
		origin:
			SELF.test(id) || id === "shield" ? [-1.2, 0.8, 0.2] : [-3, 0.8, 0.2],
		targets: SELF.test(id)
			? []
			: GROUP.slice(0, id === "cure-wounds" ? 1 : count),
		seed: 4127,
		projectiles: darts,
		destination: /misty|teleport/.test(id) ? [2.4, 0.8, -0.6] : undefined,
		tone,
	};
}
