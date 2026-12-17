import { useMemo } from "react";
import type { AreaFootprint } from "@/lib/vtt/area-impact";
import { spellTerrain } from "@/lib/vtt/spell-terrain";
import {
	spellAreaPolygon,
	tokensInSpellTemplate,
	type VTTSpellTemplate,
} from "@/lib/vtt/template-math";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

const EMPTY_TOKENS: readonly VTTToken[] = [];

/** Quem está dentro do molde, com paredes e portas quando ele as respeita. */
export function useTemplateTargets(template: VTTSpellTemplate | undefined) {
	const all = useVTTStore((state) => (template ? state.tokens : EMPTY_TOKENS));
	const sceneId = useVTTStore((state) => state.activeSceneId);
	const scene = useVTTStore((state) =>
		state.scenes.find(({ id }) => id === state.activeSceneId),
	);
	const walls = useVTTStore((state) =>
		template?.respectWalls ? state.walls : undefined,
	);
	const wallsReady = useVTTStore((state) => state.wallsStatus === "ready");
	const terrain = useMemo(
		() => (walls ? spellTerrain(scene, walls, wallsReady) : undefined),
		[scene, walls, wallsReady],
	);
	const points = useMemo(
		() =>
			template && scene
				? spellAreaPolygon(template, scene.gridSize, terrain)
				: [],
		[template, scene, terrain],
	);
	const tokens = useMemo(
		() =>
			tokensInSpellTemplate(
				template,
				scene?.gridSize ?? 0,
				all.filter((token) => token.sceneId === sceneId),
				terrain,
				points,
			),
		[template, scene?.gridSize, all, sceneId, terrain, points],
	);
	const footprint: AreaFootprint | undefined =
		template && points.length > 0 && points.length <= 64
			? { origin: { x: template.originX, y: template.originY }, points }
			: undefined;
	return { tokens, points, terrain, footprint };
}
