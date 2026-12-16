import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { showToast } from "@/components/ui/toast";
import { ASSETS } from "@/components/vtt-v2/studio-assets";
import type { StudioDiscoveryMarker } from "@/components/vtt-v2/studio-discovery";
import { studioPaintedFogCoverage } from "@/components/vtt-v2/studio-fog-mask";
import { cn } from "@/lib/utils";
import { DISCOVERY_KIND_LABELS, discoveryKind } from "@/lib/vtt/discovery-kind";
import {
	activityOutcome,
	activityRoll,
	attemptKey,
	canRetry,
	createDiscoveryNotices,
	isFreeTalk,
} from "@/lib/vtt/discovery-notice";
import {
	allowDiscoveryRetry,
	type DiscoveryActivity,
	isMissingDiscoveries,
	loadDiscoveryActivity,
	loadOpenChestPoints,
	loadPlayerDiscoveries,
	loadPlayerPassages,
	loadStaffDiscoveries,
	type PlayerDiscovery,
	type PlayerPassage,
	type SceneDiscoveryRow,
	subscribeSceneDiscoveries,
} from "@/lib/vtt/discovery-sync";
import type { VTTFogPath, VTTScene, VTTToken } from "@/lib/vtt/types";
import { isSeenByAny, type VisionSource, visionKey } from "@/lib/vtt/vision";
import { blockingWalls, type VTTWall, type WallPoint } from "@/lib/vtt/walls";
import { useSceneControlsPlace } from "./use-scene-controls-place";
import { DiscoveryEditor, type EditorState } from "./vtt-discovery-editor";
import { DiscoveryInspection } from "./vtt-discovery-inspection";

type ReadState = {
	staff: SceneDiscoveryRow[];
	player: PlayerDiscovery[];
	passages: PlayerPassage[];
	tokenKey: string;
	walls?: readonly VTTWall[];
	fogPaths?: readonly VTTFogPath[];
	fogEnabled: boolean;
	visionSignature: string;
	status: "ready" | "missing" | "error";
	version: number;
};

const NONE: ReadonlySet<string> = new Set();

const activityClock = new Intl.DateTimeFormat("pt-BR", {
	hour: "2-digit",
	minute: "2-digit",
});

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
	onRequestPassage,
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
	onRequestPassage?: (point: WallPoint, passageId: string) => void;
}) {
	const controlsPlace = useSceneControlsPlace();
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
	const [libraryTab, setLibraryTab] = useState<"pistas" | "activity">("pistas");
	const [activityVersion, setActivityVersion] = useState(0);
	const [activity, setActivity] = useState<{
		sceneId: string;
		rows: DiscoveryActivity;
		version: number;
		error?: true;
	}>();
	const [rollingKeys, setRollingKeys] = useState<ReadonlySet<string>>(NONE);
	const [retrying, setRetrying] = useState<string | null>(null);
	/** Pistas que esta pessoa não achou: avisa quando puder tentar de novo. */
	const missed = useRef(new Set<string>());
	const refreshActivity = useCallback(
		() => setActivityVersion((count) => count + 1),
		[],
	);
	const [nearbyOpen, setNearbyOpen] = useState(false);
	const [showStaffMarkers, setShowStaffMarkers] = useState(false);
	const [placing, setPlacing] = useState<"new" | SceneDiscoveryRow | null>(
		null,
	);
	const [editor, setEditor] = useState<EditorState | null>(null);
	const [inspection, setInspection] = useState<PlayerDiscovery | null>(null);
	const [notices] = useState(createDiscoveryNotices);
	const openClue = useRef<string | null>(null);
	const clues = useRef<readonly SceneDiscoveryRow[]>([]);
	const tokenId = staff ? undefined : token?.id;
	const showPlayerPassages = Boolean(onRequestPassage);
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
				staff ? refreshActivity : undefined,
			);
	}, [
		enabled,
		sceneId,
		staff,
		tokenId,
		refresh,
		showChests,
		refreshChests,
		refreshActivity,
	]);

	const activityShown = libraryOpen && libraryTab === "activity";
	// Cada mudança é lida mesmo com a lista fechada: o mestre recebe o aviso.
	useEffect(() => {
		if (!enabled || !staff || !(activityShown || activityVersion)) return;
		const controller = new AbortController();
		const { signal } = controller;
		void loadDiscoveryActivity(sceneId, signal)
			.then((rows) => {
				if (signal.aborted) return;
				notices.attempts(sceneId, rows, clues.current, (key, rolling) =>
					setRollingKeys((current) => {
						const next = new Set(current);
						if (rolling) next.add(key);
						else next.delete(key);
						return next;
					}),
				);
				setActivity({ sceneId, rows, version: activityVersion });
			})
			.catch(() => {
				if (!signal.aborted)
					setActivity({
						sceneId,
						rows: [],
						version: activityVersion,
						error: true,
					});
			});
		return () => controller.abort();
	}, [enabled, staff, activityShown, sceneId, activityVersion, notices]);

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

	async function allowRetry(attempt: DiscoveryActivity[number]) {
		if (retrying) return;
		setRetrying(attemptKey(attempt));
		try {
			await allowDiscoveryRetry(sceneId, attempt.discovery_id, attempt.user_id);
			showToast("success", {
				title: "Nova tentativa liberada",
				description: `${attempt.actor_name || "A pessoa"} pode examinar de novo.`,
			});
			refreshActivity();
		} catch (cause) {
			showToast("error", {
				title:
					cause instanceof Error
						? cause.message
						: "Não foi possível liberar a tentativa.",
			});
		} finally {
			setRetrying(null);
		}
	}

	function inspect(entry: PlayerDiscovery) {
		setHeldChestPoints(chests?.points);
		openClue.current = entry.id;
		setInspection(entry);
	}

	useEffect(() => {
		if (!enabled) return;
		const controller = new AbortController();
		const { signal } = controller;
		const timer = setTimeout(
			() => {
				async function load() {
					const [staffRows, playerRows, passages] = await Promise.all([
						staff ? loadStaffDiscoveries(sceneId, signal) : [],
						staff ? [] : loadPlayerDiscoveries(sceneId, tokenId, signal),
						tokenId && showPlayerPassages
							? loadPlayerPassages(sceneId, tokenId, signal).catch(() => [])
							: [],
					]);
					if (signal.aborted) return;
					clues.current = staffRows;
					for (const entry of playerRows)
						if (!entry.card && missed.current.delete(entry.id))
							showToast("info", {
								title: "Você pode tentar de novo",
								description: entry.label,
								durationMs: 7000,
							});
					if (staff) notices.staffShares(sceneId, staffRows);
					else
						notices.playerShares(
							sceneId,
							playerRows,
							openClue.current,
							(entry) => {
								openClue.current = entry.id;
								setInspection(entry);
							},
						);
					setData({
						staff: staffRows,
						player: playerRows,
						passages,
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
							passages: [],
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
		showPlayerPassages,
		notices,
	]);

	useEffect(() => {
		if (!placing) return;
		const cancel = (event: KeyboardEvent) => {
			if (event.key === "Escape") setPlacing(null);
		};
		window.addEventListener("keydown", cancel);
		return () => window.removeEventListener("keydown", cancel);
	}, [placing]);

	const isPlacing = enabled && staff && Boolean(placing) && selectTool;
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const savedPlayer = data?.player ?? [];
	const currentActivity = activity?.sceneId === sceneId ? activity : undefined;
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
	function edit(row: SceneDiscoveryRow) {
		setEditor({ id: row.id, x: row.x_ratio, y: row.y_ratio, current: row });
	}

	// Keep the map and the list under the same visibility and reach checks.
	const visiblePlayer =
		available && !staff && tokenId
			? savedPlayer.flatMap((entry) =>
					entry.position && canSeeDiscovery(entry.position)
						? [{ entry, point: worldPoint(entry.position) }]
						: [],
				)
			: [];
	const nearby = visiblePlayer.filter(({ entry }) => !entry.card);
	const playerMarkers: StudioDiscoveryMarker[] = visiblePlayer.map(
		({ entry, point }) => ({
			id: entry.id,
			point,
			label: entry.card
				? `Reabrir ${entry.card.title}`
				: entry.noTest
					? entry.label
					: `Inspecionar ${entry.label}`,
			onInspect: () => inspect(entry),
		}),
	);

	const passageMarkers: StudioDiscoveryMarker[] =
		available && !staff && onRequestPassage
			? data.passages.flatMap(({ id, label, x_ratio: x, y_ratio: y }) => {
					if (!canSeeDiscovery({ x, y })) return [];
					const point = worldPoint({ x, y });
					return [
						{
							id: `player-passage-${id}`,
							point,
							label: `Pedir passagem · ${label}`,
							onInspect: () => onRequestPassage(point, id),
						},
					];
				})
			: [];
	const markers =
		!available || isPlacing
			? []
			: staff
				? showStaffMarkers
					? data.staff.map((row) => ({
							id: row.id,
							point: worldPoint({ x: row.x_ratio, y: row.y_ratio }),
							label: `Editar ${row.label}`,
							onInspect: () => edit(row),
						}))
					: []
				: [...playerMarkers, ...passageMarkers];

	function place(point: WallPoint) {
		if (!isPlacing || !placing) return false;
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
		setPlacing(null);
		setEditor({
			id: placing === "new" ? crypto.randomUUID() : placing.id,
			current: placing === "new" ? undefined : placing,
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
		: found.some(({ shareStatus }) => shareStatus === "shared")
			? "Cartas da cena"
			: "Cartas encontradas";
	const liveInspection =
		inspection && savedPlayer.find(({ id }) => id === inspection.id);
	const inspectionPosition = liveInspection?.position ?? inspection?.position;
	const inspectionHidden = Boolean(
		inspectionPosition && !canSeeDiscovery(inspectionPosition),
	);

	const controls = enabled &&
		data?.status !== "missing" &&
		(staff || found.length > 0 || nearby.length > 0) &&
		selectTool &&
		!isPlacing && (
			<div
				className={cn(
					"absolute bottom-[9.75rem] z-30 flex flex-wrap justify-end gap-2",
					controlsPlace,
				)}
			>
				{staff && showStaffMarkers && (
					<Button
						type="button"
						variant="secondary"
						size="touch"
						onClick={() => setShowStaffMarkers(false)}
					>
						Ocultar pistas no mapa
					</Button>
				)}
				{nearby.length > 0 && (
					<Button
						type="button"
						variant="secondary"
						size="touch"
						onClick={() => setNearbyOpen(true)}
					>
						Pistas próximas ({nearby.length})
					</Button>
				)}
				{(staff || found.length > 0) && (
					<Button
						type="button"
						variant="secondary"
						size="touch"
						onClick={() => setLibraryOpen(true)}
					>
						{staff ? "Pistas da cena" : `${archiveLabel} (${found.length})`}
					</Button>
				)}
			</div>
		);
	const dialogs =
		enabled && data?.status !== "missing" ? (
			<>
				{isPlacing && (
					<div className="absolute right-3 bottom-[9.75rem] z-30 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card p-2">
						<output className="px-2 text-sm">
							{placing !== "new" && placing
								? `Marque a nova posição de ${placing.label}.`
								: "Marque a posição da pista no mapa."}
							{scene.studioFurniture?.length
								? " Toque em um objeto para encaixá-la."
								: ""}
						</output>
						<Button
							type="button"
							variant="ghost"
							size="touch"
							onClick={() => setPlacing(null)}
						>
							Cancelar
						</Button>
					</div>
				)}
				<Dialog open={nearbyOpen} onOpenChange={setNearbyOpen}>
					{nearbyOpen && (
						<DialogContent className="max-h-[90dvh] overflow-auto overscroll-contain">
							<DialogHeader>
								<DialogTitle>Pistas próximas</DialogTitle>
								<DialogDescription>
									Escolha o que seu personagem quer examinar.
								</DialogDescription>
							</DialogHeader>
							{nearby.length === 0 ? (
								<output className="text-sm text-muted-foreground">
									{available || !tokenId
										? "Nenhuma pista visível ao alcance."
										: data?.status === "error"
											? "Não foi possível verificar as pistas próximas."
											: "Verificando quais pistas estão ao alcance…"}
								</output>
							) : (
								<ul className="space-y-1">
									{nearby.map(({ entry }) => (
										<li key={entry.id}>
											<Button
												type="button"
												variant="outline"
												size="touch"
												className="w-full justify-start whitespace-normal text-left"
												onClick={() => {
													setNearbyOpen(false);
													inspect(entry);
												}}
											>
												{entry.label}
											</Button>
										</li>
									))}
								</ul>
							)}
						</DialogContent>
					)}
				</Dialog>
				<Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
					{libraryOpen && (
						<DialogContent className="max-h-[90dvh] overflow-auto overscroll-contain">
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
							{staff && (
								<fieldset className="flex flex-wrap gap-2">
									<legend className="sr-only">
										Pistas e atividade da cena
									</legend>
									<Button
										type="button"
										variant={libraryTab === "pistas" ? "secondary" : "ghost"}
										size="touch"
										aria-pressed={libraryTab === "pistas"}
										onClick={() => setLibraryTab("pistas")}
									>
										Pistas
									</Button>
									<Button
										type="button"
										variant={libraryTab === "activity" ? "secondary" : "ghost"}
										size="touch"
										aria-pressed={libraryTab === "activity"}
										onClick={() => setLibraryTab("activity")}
									>
										Atividade
									</Button>
								</fieldset>
							)}
							{staff && libraryTab === "activity" && (
								<div
									className="space-y-2"
									aria-busy={currentActivity?.version !== activityVersion}
								>
									{!currentActivity ? (
										<output className="text-sm text-muted-foreground">
											Carregando atividade…
										</output>
									) : currentActivity.error ? (
										<Button
											type="button"
											size="touch"
											variant="secondary"
											onClick={refreshActivity}
										>
											Tentar carregar atividade novamente
										</Button>
									) : currentActivity.rows.length === 0 ? (
										<p className="text-sm text-muted-foreground">
											As novas tentativas dos jogadores aparecem aqui.
										</p>
									) : (
										<ul className="divide-y divide-border/70">
											{currentActivity.rows.map((attempt) => {
												const clue = data?.staff.find(
													({ id }) => id === attempt.discovery_id,
												);
												const rolling = rollingKeys.has(attemptKey(attempt));
												const time = attempt.attempted_at
													? new Date(attempt.attempted_at)
													: null;
												return (
													<li
														key={`${attempt.discovery_id}-${attempt.user_id}`}
														className="space-y-1 py-2.5 text-sm"
													>
														<div className="flex items-start justify-between gap-2">
															<p className="min-w-0 break-words font-medium">
																{attempt.actor_name || "Aventureiro"}
															</p>
															{time && (
																<time
																	dateTime={time.toISOString()}
																	className="shrink-0 text-xs text-muted-foreground tabular-nums"
																>
																	{activityClock.format(time)}
																</time>
															)}
														</div>
														<p className="break-words text-muted-foreground">
															{clue?.label ?? "Descoberta"} ·{" "}
															{rolling
																? "Examinando…"
																: activityOutcome(attempt, clue)}
														</p>
														<p className="text-xs text-muted-foreground tabular-nums">
															{rolling
																? "O dado está rolando"
																: activityRoll(attempt, clue)}
															{!rolling &&
																attempt.trap_damage != null &&
																` · ${attempt.trap_damage} de dano ${attempt.trap_damage_applied ? "aplicado" : "pendente"}`}
														</p>
														{!rolling && canRetry(attempt) && (
															<Button
																type="button"
																size="touch"
																variant="outline"
																className="mt-1"
																disabled={retrying !== null}
																onClick={() => void allowRetry(attempt)}
															>
																{retrying === attemptKey(attempt)
																	? "Liberando…"
																	: "Permitir nova tentativa"}
															</Button>
														)}
													</li>
												);
											})}
										</ul>
									)}
								</div>
							)}
							{(!staff || libraryTab === "pistas") && !data && (
								<output>Carregando pistas…</output>
							)}
							{(!staff || libraryTab === "pistas") &&
								data?.status === "error" && (
									<Button type="button" variant="secondary" onClick={refresh}>
										Tentar carregar novamente
									</Button>
								)}
							{staff && libraryTab === "pistas" && data?.status === "ready" && (
								<>
									{data.staff.length > 0 && (
										<ul className="space-y-1">
											{data.staff.map((row) => (
												<li key={row.id} className="flex items-center gap-1">
													<Button
														type="button"
														variant="ghost"
														size="touch"
														className="min-w-0 flex-1 justify-between"
														onClick={() => {
															setLibraryOpen(false);
															edit(row);
														}}
													>
														<span className="truncate">{row.label}</span>
														<span className="shrink-0 text-xs text-muted-foreground">
															{isFreeTalk(row)
																? "Conversa"
																: DISCOVERY_KIND_LABELS[
																		discoveryKind(row.kind)
																	]}{" "}
															·{" "}
															{row.difficulty === 0 || isFreeTalk(row)
																? "Sem teste"
																: `CD ${row.difficulty}`}
															{row.shared_letter && " · Compartilhada"}
														</span>
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="touch"
														aria-label={`Mover ${row.label}`}
														onClick={() => {
															setLibraryOpen(false);
															setPlacing(row);
														}}
													>
														Mover
													</Button>
												</li>
											))}
										</ul>
									)}
									<div className="flex flex-wrap gap-2">
										<Button
											type="button"
											size="touch"
											onClick={() => {
												setLibraryOpen(false);
												setPlacing("new");
											}}
										>
											Posicionar pista
										</Button>
										{data.staff.length > 0 && !showStaffMarkers && (
											<Button
												type="button"
												variant="secondary"
												size="touch"
												onClick={() => {
													setLibraryOpen(false);
													setShowStaffMarkers(true);
												}}
											>
												Mostrar pistas no mapa
											</Button>
										)}
									</div>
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
						shareStatus={liveInspection?.shareStatus ?? inspection.shareStatus}
						letterRemoved={data?.status === "ready" && !liveInspection}
						sharedCard={
							liveInspection?.shareStatus === "shared"
								? liveInspection.card
								: undefined
						}
						hiddenByFog={inspectionHidden}
						entry={inspection}
						onClose={() => {
							openClue.current = null;
							setInspection(null);
						}}
						onResolved={(nothingFound) => {
							if (nothingFound) missed.current.add(inspection.id);
							refresh();
							if (showChests) refreshChests();
						}}
					/>
				)}
			</>
		) : null;
	return {
		markers,
		ui: dialogs ? (
			<>
				{controls}
				{dialogs}
			</>
		) : null,
		controls,
		dialogs,
		place,
		isPlacing,
		openChestPoints: showChests
			? inspection
				? heldChestPoints
				: chests?.points
			: undefined,
	};
}
