import { readStudioSurfaceEffects } from "@/lib/vtt/studio-surface-effects";
import type { StudioMap } from "./studio-model";

export function studioSurfaceEffectLayout(map: StudioMap) {
	const effects = readStudioSurfaceEffects(
		map.effects.filter(
			(effect) =>
				effect.visible &&
				effect.audience === "everyone" &&
				map.layers[effect.layer],
		),
	);
	return {
		effects,
		ids: new Set(effects?.map(({ id }) => id)),
	};
}
