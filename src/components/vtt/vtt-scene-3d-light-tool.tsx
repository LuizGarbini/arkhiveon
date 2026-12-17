import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { StudioArea } from "@/components/vtt-v2/studio-areas";
import { createLightZone, deleteLightZone } from "@/lib/vtt/light-zone-sync";
import {
	findSconceMount,
	isLightSource,
	isLightSourceMode,
	LIGHT_SHAPE_LABEL,
	type LightSourceKind,
	lightFootprint,
	sourceFromDrag,
	type VTTLightSource,
	zoneAt,
} from "@/lib/vtt/light-zones";
import { stage } from "@/lib/vtt/stage";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";

type EmitterDraft = {
	point: WallPoint;
	source: LightSourceKind;
	cells: number;
	sceneId: string;
};
const maxCells = 24;
const aimColor = "hsl(42, 88%, 67%)";

function draftGeometry(
	draft: EmitterDraft,
	scene: VTTScene,
	walls: readonly VTTWall[],
) {
	const mount =
		draft.source === "sconce"
			? findSconceMount(walls, draft.point, 56 / scene.gridSize)
			: null;
	if (draft.source === "sconce" && !mount) return null;
	const geometry = sourceFromDrag(
		draft.source,
		draft.point,
		draft.point,
		scene.gridSize,
		mount ?? undefined,
	);
	return { ...geometry, radius: scene.gridSize * draft.cells };
}

export function useVTTScene3DLightTool(
	scene: VTTScene,
	walls: readonly VTTWall[],
	lights: readonly VTTLightSource[],
) {
	const mode = useVTTStore((s) =>
		s.isGM && s.activeTool === "light" ? s.lightDrawShape : null,
	);
	const ready = useVTTStore((s) => s.lightZonesStatus === "ready");
	const selectedId = useVTTStore((s) => s.selectedLightZoneId);
	const [draft, setDraft] = useState<EmitterDraft | null>(null);
	const [notice, setNotice] = useState("");
	const [saving, setSaving] = useState(false);
	const pending = useRef(false);
	const currentDraft =
		draft?.sceneId === scene.id && draft.source === mode ? draft : null;
	const selected =
		mode === "select" ? lights.find(({ id }) => id === selectedId) : undefined;
	const geometry = useMemo(
		() =>
			currentDraft
				? draftGeometry(currentDraft, scene, walls)
				: (selected ?? null),
		[currentDraft, scene, walls, selected],
	);
	const preview = useMemo<StudioArea | null>(
		() =>
			geometry
				? {
						id: "light-preview",
						color: aimColor,
						preview: true,
						points: lightFootprint(geometry, walls, {
							width: scene.width * scene.mapScale,
							top: 0,
							bottom: scene.height * scene.mapScale,
						}),
					}
				: null,
		[geometry, scene, walls],
	);

	useEffect(() => {
		const unsubscribe = useVTTStore.subscribe((state, previous) => {
			if (
				state.activeSceneId !== previous.activeSceneId ||
				state.activeTool !== previous.activeTool ||
				state.lightDrawShape !== previous.lightDrawShape
			) {
				setDraft(null);
				setNotice("");
			}
		});
		function shortcuts(event: KeyboardEvent) {
			const view = useVTTStore.getState();
			if (
				!view.isGM ||
				view.activeTool !== "light" ||
				view.activeSceneId !== scene.id ||
				pending.current
			)
				return;
			if (
				event.defaultPrevented ||
				(event.target instanceof Element &&
					event.target.closest("[role=dialog]"))
			)
				return;
			if (event.key === "Escape") {
				setDraft(null);
				setNotice("");
				view.setSelectedLightZoneId(null);
			}
			if (
				event.key === "Delete" &&
				!event.repeat &&
				view.lightDrawShape === "select" &&
				view.selectedLightZoneId &&
				view.lightZones.some(
					(zone) =>
						zone.id === view.selectedLightZoneId &&
						zone.sceneId === scene.id &&
						isLightSource(zone),
				) &&
				!(
					event.target instanceof Element &&
					event.target.closest(
						"input,textarea,select,[contenteditable], [role=dialog]",
					)
				)
			) {
				event.preventDefault();
				void deleteLightZone(view.selectedLightZoneId);
			}
		}
		window.addEventListener("keydown", shortcuts);
		return () => {
			window.removeEventListener("keydown", shortcuts);
			unsubscribe();
		};
	}, [scene.id]);

	function selectLight(id: string | null) {
		const view = useVTTStore.getState();
		if (
			view.isGM &&
			view.activeTool === "light" &&
			view.lightDrawShape === "select" &&
			view.activeSceneId === scene.id
		)
			view.setSelectedLightZoneId(id);
	}
	function choosePoint(point: WallPoint) {
		const view = useVTTStore.getState();
		if (
			!view.isGM ||
			view.activeTool !== "light" ||
			view.activeSceneId !== scene.id ||
			pending.current
		)
			return;
		if (view.lightZonesStatus !== "ready") return;
		if (
			point.x <= 0 ||
			point.y <= 0 ||
			point.x >= scene.width * scene.mapScale ||
			point.y >= scene.height * scene.mapScale
		)
			return;
		const source = view.lightDrawShape;
		if (source === "select") {
			selectLight(
				zoneAt(point, lights, Math.max(10, scene.gridSize * 0.35))?.id ?? null,
			);
			return;
		}
		if (!isLightSourceMode(source)) return;
		const next = {
			point,
			sceneId: scene.id,
			source,
			cells: currentDraft?.cells ?? 4,
		};
		if (
			!draftGeometry(
				next,
				scene,
				view.walls.filter((wall) => wall.sceneId === scene.id),
			)
		) {
			setNotice("Coloque a arandela perto de uma parede.");
			return;
		}
		view.setSelectedLightZoneId(null);
		setNotice("");
		setDraft(next);
	}

	async function confirm() {
		const view = useVTTStore.getState();
		if (
			pending.current ||
			!currentDraft ||
			!view.isGM ||
			view.activeTool !== "light" ||
			view.activeSceneId !== scene.id ||
			view.lightDrawShape !== currentDraft.source ||
			view.lightZonesStatus !== "ready"
		)
			return;
		const fresh = draftGeometry(
			currentDraft,
			scene,
			view.walls.filter((wall) => wall.sceneId === scene.id),
		);
		if (!fresh) {
			setNotice("Coloque a arandela perto de uma parede.");
			return;
		}
		pending.current = true;
		setSaving(true);
		setNotice("");
		try {
			const id = await createLightZone(fresh, "bright");
			const live = useVTTStore.getState();
			if (
				!live.isGM ||
				live.activeSceneId !== scene.id ||
				live.activeTool !== "light" ||
				live.lightDrawShape !== currentDraft.source
			)
				return;
			if (!id) {
				setNotice("Não foi possível salvar a luz. Tente novamente.");
				return;
			}
			setDraft(null);
			live.setLightDrawShape("select");
			live.setSelectedLightZoneId(id);
		} finally {
			pending.current = false;
			setSaving(false);
		}
	}

	const panel =
		mode === null ? null : (
			<div
				{...stage("bar")}
				className="absolute z-20 flex w-fit min-w-0 flex-wrap items-center justify-center gap-1.5 rounded-xl border border-border/70 bg-card/95 p-1.5 shadow-md backdrop-blur-md"
			>
				<output className="max-w-56 px-2 text-xs text-muted-foreground">
					{notice ||
						(!ready
							? "Aguarde o carregamento das luzes."
							: currentDraft
								? `${LIGHT_SHAPE_LABEL[currentDraft.source]} · ${currentDraft.cells} casas`
								: selected
									? `${LIGHT_SHAPE_LABEL[selected.source]} selecionada`
									: mode === "select"
										? "Toque numa fonte de luz para selecioná-la."
										: "Marque onde quer colocar a luz.")}
				</output>
				{currentDraft && (
					<>
						<Button
							type="button"
							size="icon-touch"
							variant="ghost"
							aria-label="Reduzir alcance"
							disabled={saving || currentDraft.cells <= 1}
							onClick={() =>
								setDraft({ ...currentDraft, cells: currentDraft.cells - 1 })
							}
						>
							−
						</Button>
						<Button
							type="button"
							size="icon-touch"
							variant="ghost"
							aria-label="Aumentar alcance"
							disabled={saving || currentDraft.cells >= maxCells}
							onClick={() =>
								setDraft({ ...currentDraft, cells: currentDraft.cells + 1 })
							}
						>
							+
						</Button>
						<Button
							type="button"
							size="touch"
							variant="ghost"
							disabled={saving}
							onClick={() => {
								setDraft(null);
								setNotice("");
							}}
						>
							Cancelar
						</Button>
						<Button
							type="button"
							size="touch"
							disabled={saving || !ready || !geometry}
							onClick={() => void confirm()}
						>
							{saving ? "Salvando…" : "Colocar luz"}
						</Button>
					</>
				)}
			</div>
		);
	return {
		panel,
		preview,
		choosePoint,
		onLight: mode === "select" ? selectLight : undefined,
	};
}
