import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { ASSETS } from "@/components/vtt-v2/studio-assets";
import type { StudioDiscoveryMarker } from "@/components/vtt-v2/studio-discovery";
import { studioPaintedFogCoverage } from "@/components/vtt-v2/studio-fog-mask";
import { DISCOVERY_KIND_LABELS, discoveryKind } from "@/lib/vtt/discovery-kind";
import {
	isMissingDiscoveries,
	loadOpenChestPoints,
	loadPlayerDiscoveries,
	loadStaffDiscoveries,
	type PlayerDiscovery,
	type SceneDiscoveryRow,
	subscribeSceneDiscoveries,
} from "@/lib/vtt/discovery-sync";
import type { VTTFogPath, VTTScene, VTTToken } from "@/lib/vtt/types";
import { isSeenByAny, type VisionSource, visionKey } from "@/lib/vtt/vision";
import { blockingWalls, type VTTWall, type WallPoint } from "@/lib/vtt/walls";
import { DiscoveryEditor, type EditorState } from "./vtt-discovery-editor";
import { DiscoveryInspection } from "./vtt-discovery-inspection";

type ReadState = {
	staff: SceneDiscoveryRow[];
	player: PlayerDiscovery[];
	tokenKey: string;
	walls?: readonly VTTWall[];
	fogPaths?: readonly VTTFogPath[];
	fogEnabled: boolean;
	visionSignature: string;
	status: "ready" | "missing" | "error";
	version: number;
};

export function useVTTSceneDiscoveries({
	enabled,
	scene,
	staff,
	token,
	walls,
	fogPaths,
	visionSource,
	showChests = false,
	selectTool,
}: {
	enabled: boolean;
	scene: VTTScene;
	staff: boolean;
	token?: VTTToken;
	walls: readonly VTTWall[];
	fogPaths?: readonly VTTFogPath[];
	visionSource?: VisionSource;
	showChests?: boolean;
	selectTool: boolean;
}) {
	const [version, setVersion] = useState(0);
	const [chestVersion, setChestVersion] = useState(0);
	const [chests, setChests] = useState<{
		points: readonly WallPoint[];
		version: number;
	}>();
	const [heldChestPoints, setHeldChestPoints] =
		useState<readonly WallPoint[]>();
	const [data, setData] = useState<ReadState | null>(null);
	const [libraryOpen, setLibraryOpen] = useState(false);
	const [placing, setPlacing] = useState(false);
	const [editor, setEditor] = useState<EditorState | null>(null);
	const [inspection, setInspection] = useState<PlayerDiscovery | null>(null);
	const tokenId = staff ? undefined : token?.id;
	const tokenKey = tokenId
		? `${tokenId}:${token?.x}:${token?.y}:${scene.fogExploration ? token?.rotation : ""}`
		: "";
	const relevantWalls = staff ? undefined : walls;
	const fogEnabled = !staff && scene.fogEnabled;
	const relevantFog = fogEnabled ? fogPaths : undefined;
	const automaticVision =
		fogEnabled && scene.fogExploration ? visionSource : undefined;
	const visionSignature = automaticVision ? visionKey([automaticVision]) : "";
	const blockers = useMemo(() => blockingWalls(walls), [walls]);
	const covered = useMemo(
		() => (fogEnabled ? studioPaintedFogCoverage(relevantFog ?? []) : null),
		[fogEnabled, relevantFog],
	);
	const refresh = useCallback(() => setVersion((count) => count + 1), []);

	const refreshChests = useCallback(
		() => setChestVersion((count) => count + 1),
		[],
	);
	const sceneId = scene.id;

	useEffect(() => {
		if (enabled)
			return subscribeSceneDiscoveries(
				sceneId,
				staff,
				tokenId,
				refresh,
				showChests ? refreshChests : undefined,
			);
	}, [enabled, sceneId, staff, tokenId, refresh, showChests, refreshChests]);

	useEffect(() => {
		if (!enabled || !showChests) return;
		const controller = new AbortController();
		void loadOpenChestPoints(sceneId, controller.signal)
			.then((points) => {
				if (!controller.signal.aborted)
					setChests({ points, version: chestVersion });
			})
			.catch(() => {});
		return () => controller.abort();
	}, [enabled, showChests, sceneId, chestVersion]);

	function inspect(entry: PlayerDiscovery) {
		setHeldChestPoints(chests?.points);
		setInspection(entry);
	}

	useEffect(() => {
		if (!enabled) return;
		const controller = new AbortController();
		const { signal } = controller;
		const timer = setTimeout(
			() => {
				async function load() {
					const snapshot = staff
						? { staff: await loadStaffDiscoveries(sceneId, signal), player: [] }
						: {
								staff: [],
								player: await loadPlayerDiscoveries(sceneId, tokenId, signal),
							};
					if (!signal.aborted)
						setData({
							...snapshot,
							status: "ready",
							version,
							tokenKey,
							walls: relevantWalls,
							fogPaths: relevantFog,
							fogEnabled,
							visionSignature,
						});
				}
				void load().catch((error) => {
					if (!signal.aborted)
						setData({
							status: isMissingDiscoveries(error) ? "missing" : "error",
							staff: [],
							player: [],
							version,
							tokenKey,
							walls: relevantWalls,
							fogPaths: relevantFog,
							fogEnabled,
							visionSignature,
						});
				});
			},
			staff ? 0 : 130,
		);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [
		enabled,
		sceneId,
		staff,
		tokenId,
		tokenKey,
		relevantWalls,
		fogEnabled,
		relevantFog,
		visionSignature,
		version,
	]);

	useEffect(() => {
		if (!placing) return;
		const cancel = (event: KeyboardEvent) => {
			if (event.key === "Escape") setPlacing(false);
		};
		window.addEventListener("keydown", cancel);
		return () => window.removeEventListener("keydown", cancel);
	}, [placing]);

	const isPlacing = enabled && staff && placing && selectTool;
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const savedPlayer = data?.player ?? [];
	const available =
		enabled &&
		data?.status === "ready" &&
		selectTool &&
		data.version === version &&
		data.tokenKey === tokenKey &&
		data.walls === relevantWalls &&
		data.fogPaths === relevantFog &&
		data.fogEnabled === fogEnabled &&
		data.visionSignature === visionSignature;
	const worldPoint = ({ x, y }: WallPoint) => ({ x: x * width, y: y * height });
	const canSeeDiscovery = (position: WallPoint) => {
		const point = worldPoint(position);
		return (
			!covered?.(point) ||
			Boolean(
				automaticVision && isSeenByAny(point, [automaticVision], blockers),
			)
		);
	};
	const markers: StudioDiscoveryMarker[] = available
		? savedPlayer.flatMap((entry) =>
				entry.position && canSeeDiscovery(entry.position)
					? [
							{
								id: entry.id,
								point: worldPoint(entry.position),
								label: entry.card
									? `Reabrir ${entry.card.title}`
									: `Inspecionar ${entry.label}`,
								onInspect: () => inspect(entry),
							},
						]
					: [],
			)
		: [];

	function place(point: WallPoint) {
		if (!isPlacing) return false;
		if (point.x < 0 || point.y < 0 || point.x > width || point.y > height)
			return true;
		let nearest = Infinity;
		let anchor: NonNullable<VTTScene["studioFurniture"]>[number] | undefined;
		for (const object of scene.studioFurniture ?? []) {
			const distance = Math.hypot(
				point.x - object.point.x * width,
				point.y - object.point.y * height,
			);
			const hitRadius = Math.max(
				scene.gridSize * 0.45,
				Math.min((object.size * width) / 2, scene.gridSize * 1.25),
			);
			if (distance <= hitRadius && distance < nearest) {
				nearest = distance;
				anchor = object;
			}
		}
		setPlacing(false);
		setEditor({
			id: crypto.randomUUID(),
			x: anchor?.point.x ?? point.x / width,
			y: anchor?.point.y ?? point.y / height,
			suggestedLabel: anchor
				? ASSETS.find(({ id }) => id === anchor.kind)?.name
				: undefined,
		});
		return true;
	}

	const found = savedPlayer.filter((entry) => entry.card);
	const archiveLabel = found.some(
		({ card }) => discoveryKind(card?.kind) !== "letter",
	)
		? "Descobertas"
		: "Cartas encontradas";
	const liveInspection =
		inspection && savedPlayer.find(({ id }) => id === inspection.id);
	const inspectionPosition = liveInspection?.position ?? inspection?.position;
	const inspectionHidden = Boolean(
		inspectionPosition && !canSeeDiscovery(inspectionPosition),
	);
	const ui =
		enabled && data?.status !== "missing" ? (
			<>
				{(staff || found.length > 0) && selectTool && !isPlacing && (
					<Button
						type="button"
						variant="secondary"
						size="touch"
						className="absolute right-3 bottom-[9.75rem] z-30"
						onClick={() => setLibraryOpen(true)}
					>
						{staff ? "Pistas da cena" : `${archiveLabel} (${found.length})`}
					</Button>
				)}
				{isPlacing && (
					<div className="absolute right-3 bottom-[9.75rem] z-30 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card p-2">
						<output className="px-2 text-sm">
							{scene.studioFurniture?.length
								? "Marque a pista no mapa. Toque em um objeto para encaixá-la."
								: "Marque a posição da pista no mapa."}
						</output>
						<Button
							type="button"
							variant="ghost"
							size="touch"
							onClick={() => setPlacing(false)}
						>
							Cancelar
						</Button>
					</div>
				)}
				<Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
					{libraryOpen && (
						<DialogContent className="max-h-[90dvh] overflow-auto">
							<DialogHeader>
								<DialogTitle>
									{staff ? "Pistas da cena" : archiveLabel}
								</DialogTitle>
								<DialogDescription>
									{staff
										? "O jogador precisa se aproximar para tentar inspecionar a descoberta."
										: "O que você descobriu nesta cena."}
								</DialogDescription>
							</DialogHeader>
							{!data && <output>Carregando pistas…</output>}
							{data?.status === "error" && (
								<Button type="button" variant="secondary" onClick={refresh}>
									Tentar carregar novamente
								</Button>
							)}
							{staff && data?.status === "ready" && (
								<>
									{data.staff.length > 0 && (
										<ul className="space-y-1">
											{data.staff.map((row) => (
												<li key={row.id}>
													<Button
														type="button"
														variant="ghost"
														size="touch"
														className="w-full justify-between"
														onClick={() => {
															setLibraryOpen(false);
															setEditor({
																id: row.id,
																x: row.x_ratio,
																y: row.y_ratio,
																current: row,
															});
														}}
													>
														<span className="truncate">{row.label}</span>
														<span className="shrink-0 text-xs text-muted-foreground">
															{DISCOVERY_KIND_LABELS[discoveryKind(row.kind)]} ·
															CD {row.difficulty}
														</span>
													</Button>
												</li>
											))}
										</ul>
									)}
									<Button
										type="button"
										size="touch"
										onClick={() => {
											setLibraryOpen(false);
											setPlacing(true);
										}}
									>
										Posicionar pista
									</Button>
								</>
							)}
							{!staff &&
								found.map((entry) => (
									<Button
										type="button"
										variant="outline"
										size="touch"
										key={entry.id}
										onClick={() => {
											setLibraryOpen(false);
											inspect(entry);
										}}
									>
										{entry.card?.title}
									</Button>
								))}
						</DialogContent>
					)}
				</Dialog>
				{editor && staff && (
					<DiscoveryEditor
						key={editor.id}
						sceneId={sceneId}
						editor={editor}
						onClose={() => setEditor(null)}
						onSaved={() => {
							setEditor(null);
							refresh();
						}}
					/>
				)}
				{inspection && (
					<DiscoveryInspection
						key={inspection.id}
						sceneId={sceneId}
						tokenId={tokenId}
						hasCharacter={Boolean(token?.characterId)}
						inReach={Boolean(available && liveInspection?.position)}
						checkingReach={Boolean(
							tokenId && selectTool && !available && data?.status !== "error",
						)}
						syncedRewardStatus={liveInspection?.card?.reward?.status}
						hiddenByFog={inspectionHidden}
						entry={inspection}
						onClose={() => setInspection(null)}
						onResolved={() => {
							refresh();
							if (showChests) refreshChests();
						}}
					/>
				)}
			</>
		) : null;
	return {
		markers,
		ui,
		place,
		isPlacing,
		openChestPoints: showChests
			? inspection
				? heldChestPoints
				: chests?.points
			: undefined,
	};
}
