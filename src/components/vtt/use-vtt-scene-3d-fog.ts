import { useEffect, useMemo, useRef } from "react";
import type { StudioFog } from "@/components/vtt-v2/studio-fog-mask";
import { useRPGStore } from "@/lib/store";
import {
	exploredMeta,
	exploredRuns,
	sameExploredMeta,
} from "@/lib/vtt/explored";
import { useExploredStore } from "@/lib/vtt/explored-store";
import { exploredSync } from "@/lib/vtt/explored-sync";
import { lightAt, type VTTLightZone } from "@/lib/vtt/light-zones";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import {
	freezeDragged,
	resolveTokenVisionCells,
	sourcePolygons,
	toLightLevel,
	visionSources,
} from "@/lib/vtt/vision";
import {
	parseVisionStamp,
	selectLinkedVisionStamp,
} from "@/lib/vtt/vision-sheet";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { blockingWalls, type VTTWall, type WallPoint } from "@/lib/vtt/walls";

export function useVTTScene3DFog({
	scene,
	tokens,
	walls,
	lightZones,
	linkedCharacterIds,
	characterOwners,
	userId,
	isGM,
	isCoGM,
	previewing,
}: {
	scene: VTTScene;
	tokens: readonly VTTToken[];
	walls: readonly VTTWall[];
	lightZones: readonly VTTLightZone[];
	linkedCharacterIds: string;
	characterOwners: readonly VTTCharacterOwner[];
	userId?: string;
	isGM: boolean;
	isCoGM: boolean;
	previewing: boolean;
}) {
	const explore = scene.fogEnabled && scene.fogExploration;
	const paths = useVTTStore((state) => state.fogPaths);
	const dragged = useVTTStore((state) => state.draggedTokenIds);
	const visionReady = useVTTStore(
		(state) =>
			state.wallsStatus === "ready" &&
			(state.lightZonesStatus === "ready" ||
				state.lightZonesStatus === "missing"),
	);
	const stamp = useRPGStore((state) =>
		explore
			? selectLinkedVisionStamp(state.characters ?? [], linkedCharacterIds)
			: "",
	);
	const exploredVersion = useExploredStore((state) => explore && state.version);
	const { id, width, height, gridSize, mapScale, lightLevel } = scene;
	const meta = useMemo(
		() => exploredMeta(width * mapScale, height * mapScale, gridSize),
		[width, height, mapScale, gridSize],
	);
	const blockers = useMemo(() => blockingWalls(walls), [walls]);
	const previous = useRef<{ sceneId: string; points: Map<string, WallPoint> }>(
		null,
	);
	const sources = useMemo(() => {
		if (!explore || !visionReady) return [];
		const sceneTokens = tokens.filter((token) => token.sceneId === id);
		const standing = freezeDragged(
			sceneTokens,
			new Set(dragged),
			previous.current?.sceneId === id ? previous.current.points : new Map(),
		);
		previous.current = { sceneId: id, points: standing };
		const sheets = parseVisionStamp(stamp);
		const ambient = toLightLevel(lightLevel);
		return visionSources(
			sceneTokens,
			gridSize,
			(token) => {
				const at = standing.get(token.id) ?? token;
				return resolveTokenVisionCells(
					token,
					sheets,
					lightAt(at, lightZones, ambient, blockers),
				);
			},
			(token) => standing.get(token.id) ?? token,
		);
	}, [
		explore,
		visionReady,
		tokens,
		id,
		dragged,
		stamp,
		gridSize,
		blockers,
		lightZones,
		lightLevel,
	]);
	const polygons = useMemo(
		() =>
			sources.map((source) => ({
				id: source.id,
				parts: sourcePolygons(source, blockers),
			})),
		[sources, blockers],
	);
	const visible = useMemo(
		() => polygons.flatMap(({ parts }) => parts),
		[polygons],
	);
	useEffect(() => {
		if (!explore) return;
		const store = useExploredStore.getState();
		store.ensure(id, meta);
		if (useExploredStore.getState().grid !== store.grid)
			void exploredSync.load(id, meta);
	}, [explore, id, meta]);
	useEffect(() => {
		if (!explore) return;
		const store = useExploredStore.getState();
		const liveTokens = useVTTStore.getState().tokens;
		for (const { id: tokenId, parts } of polygons) {
			const fresh = store.mark(id, parts);
			if (!fresh.length) continue;
			const token = liveTokens.find((item) => item.id === tokenId);
			if (
				token &&
				canControlVTTToken(token, userId, isGM || isCoGM, characterOwners)
			) {
				exploredSync.track(id, meta, fresh);
			}
		}
	}, [explore, polygons, id, meta, characterOwners, userId, isGM, isCoGM]);
	const remembered = useMemo(() => {
		if (!exploredVersion) return [];
		const { sceneId, grid } = useExploredStore.getState();
		return sceneId === id && grid && sameExploredMeta(meta, grid)
			? exploredRuns(grid)
			: [];
	}, [id, meta, exploredVersion]);
	const fog = useMemo<StudioFog | null>(
		() =>
			scene.fogEnabled && (!isGM || previewing)
				? { paths, exploration: explore, remembered, visible }
				: null,
		[scene.fogEnabled, isGM, previewing, paths, explore, remembered, visible],
	);
	const vision = useMemo(
		() => ({ sources, walls: blockers }),
		[sources, blockers],
	);
	return { fog, vision };
}
