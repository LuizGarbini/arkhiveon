import { useEffect, useRef } from "react";
import { snapToGrid } from "@/lib/vtt/grid-math";
import { subscribeRulerBroadcast } from "@/lib/vtt/ruler-broadcast";
import {
	type RulerGestureState,
	rulerOnKey,
	rulerPointerDown,
	rulerPointerMove,
	rulerPointerUp,
} from "@/lib/vtt/ruler-gesture";
import type { RulerContext } from "@/lib/vtt/ruler-path";
import { isVttShortcutBlocked } from "@/lib/vtt/shortcut-guard";
import type { VTTRulerMeasurement, VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioRulerPointer = (
	phase: "down" | "move" | "up" | "cancel",
	point: WallPoint | null,
	event: Pick<PointerEvent, "clientX" | "clientY">,
) => void;

function rulerContext(scene: VTTScene): RulerContext {
	return {
		gridSize: scene.gridSize,
		scaleDistance: scene.gridScaleDistance,
		unit: scene.gridScaleUnit,
		diagonalRule: useVTTStore.getState().diagonalRule,
	};
}

export function useVTTScene3DRuler(
	scene: VTTScene,
	onBroadcast?: (measurement: VTTRulerMeasurement | null) => void,
): StudioRulerPointer {
	const gesture = useRef<Pick<RulerGestureState, "press" | "lastClick">>({
		press: null,
		lastClick: null,
	});
	const initial = useRef<VTTRulerMeasurement | null>(null);

	useEffect(() => {
		if (onBroadcast) return subscribeRulerBroadcast(onBroadcast);
	}, [onBroadcast]);

	useEffect(() => {
		const unsubscribe = useVTTStore.subscribe((state, previous) => {
			if (
				state.activeTool !== previous.activeTool ||
				state.activeSceneId !== previous.activeSceneId
			) {
				gesture.current = { press: null, lastClick: null };
				initial.current = null;
			}
		});
		function onKey(event: KeyboardEvent) {
			const view = useVTTStore.getState();
			if (
				view.activeTool !== "ruler" ||
				!view.activeMeasurement ||
				view.activeSceneId !== scene.id ||
				isVttShortcutBlocked(event)
			)
				return;
			const { key, target } = event;
			if (key !== "Escape" && key !== "Backspace" && key !== "Enter") return;
			if (
				key === "Enter" &&
				target instanceof Element &&
				target.closest("button, a")
			)
				return;
			event.preventDefault();
			const next = rulerOnKey(
				{ ...gesture.current, measurement: view.activeMeasurement },
				key,
				rulerContext(scene),
			);
			gesture.current = { press: next.press, lastClick: next.lastClick };
			view.setActiveMeasurement(next.measurement);
		}
		window.addEventListener("keydown", onKey);
		return () => {
			unsubscribe();
			window.removeEventListener("keydown", onKey);
		};
	}, [scene]);

	return (phase, point, event) => {
		const view = useVTTStore.getState();
		if (view.activeTool !== "ruler" || view.activeSceneId !== scene.id) return;
		if (phase === "cancel") {
			if (gesture.current.press) view.setActiveMeasurement(initial.current);
			gesture.current = { press: null, lastClick: null };
			initial.current = null;
			return;
		}
		const measurement = view.activeMeasurement;
		const withinScene =
			point &&
			point.x >= 0 &&
			point.y >= 0 &&
			point.x < scene.width * scene.mapScale &&
			point.y < scene.height * scene.mapScale;
		if (!withinScene && phase !== "up") return;
		const world = withinScene
			? snapToGrid(point, scene.gridType, scene.gridSize, 1, {
					x: scene.gridOffsetX ?? 0,
					y: scene.gridOffsetY ?? 0,
				})
			: measurement && { x: measurement.currentX, y: measurement.currentY };
		if (!world) return;

		const current = { ...gesture.current, measurement };
		const context = rulerContext(scene);
		const input = { screenX: event.clientX, screenY: event.clientY, world };
		let next: RulerGestureState;
		switch (phase) {
			case "down":
				initial.current = measurement;
				next = rulerPointerDown(
					current,
					{ ...input, now: Date.now() },
					context,
				);
				break;
			case "move":
				next = rulerPointerMove(current, input, context);
				break;
			case "up":
				// Um arrasto iniciado na origem também confirma o destino ao soltar.
				if (current.press?.moved) {
					current.press = { ...current.press, fresh: false };
					current.lastClick = null;
				}
				next = rulerPointerUp(current, input, context);
				initial.current = null;
				break;
		}
		gesture.current = { press: next.press, lastClick: next.lastClick };
		if (next.measurement !== measurement)
			view.setActiveMeasurement(next.measurement);
	};
}
