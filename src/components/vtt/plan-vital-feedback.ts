import { studioPaintedFogCoverage } from "@/components/vtt-v2/studio-fog-mask";
import type { VTTFogPath, VTTScene, VTTToken } from "@/lib/vtt/types";
import {
	feedbackDurationMs,
	layoutVitalLabels,
	sameVitalsSource,
	signedVitalAmount,
	type TokenVitals,
	type VitalChange,
	vitalChanges,
} from "@/lib/vtt/vital-feedback";
import type { WallPoint } from "@/lib/vtt/walls";

type PlanFrame = {
	scene: Pick<
		VTTScene,
		"id" | "gridSize" | "fogEnabled" | "fogExploration"
	> | null;
	state: {
		isGM: boolean;
		activeSceneId: string | null;
		fogPaths: readonly VTTFogPath[];
		fogLoadStatus: string;
		tokens: readonly VTTToken[];
		viewport: { x: number; y: number; scale: number };
		attackFeedback?: { targetId: string } | null;
	};
	visionReady: boolean;
	sees: (point: WallPoint) => boolean;
	sprites: ReadonlyMap<string, WallPoint & { visible: boolean }>;
	screen: { width: number; height: number };
};

function createLabel(changes: VitalChange[]) {
	const label = document.createElement("div");
	label.className =
		"absolute left-0 top-0 flex w-max select-none gap-1 tabular-nums";
	for (const change of changes) {
		const value = document.createElement("span");
		const tone = change.temporary
			? "text-cyan-300"
			: change.kind === "damage"
				? "text-destructive"
				: "text-emerald-400";
		value.className =
			"flex flex-col items-center rounded-md border border-border/70 bg-background/95 px-2 py-1 text-base font-bold leading-5 shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-150 " +
			tone;
		value.textContent = signedVitalAmount(change.amount);
		if (change.temporary) {
			const caption = document.createElement("span");
			caption.className = "text-xs font-medium text-foreground";
			caption.textContent = "PV temp.";
			value.append(caption);
		}
		label.append(value);
	}
	return label;
}

// O ticker de movimento já acompanha a posição interpolada. Só consultamos
// a névoa e o DOM enquanto houver um número para desenhar.
export function mountPlanVitalFeedback(
	host: HTMLElement,
	readFrame: () => PlanFrame,
) {
	let previous = new Map<string, TokenVitals>();
	let sceneId: string | undefined;
	let gm = false;
	let paths: readonly VTTFogPath[] | undefined;
	let covered: ReturnType<typeof studioPaintedFogCoverage> | undefined;
	const active = new Map<
		string,
		{ element: HTMLDivElement; expires: number; width: number; height: number }
	>();

	function drop(id: string) {
		active.get(id)?.element.remove();
		active.delete(id);
	}
	function clear() {
		for (const id of active.keys()) drop(id);
	}

	function paint() {
		if (!active.size) return;
		const { scene, state, sees, visionReady, sprites, screen } = readFrame();
		if (
			document.hidden ||
			!scene ||
			scene.id !== sceneId ||
			sceneId !== state.activeSceneId ||
			gm !== state.isGM
		)
			return clear();
		const fog = !gm && scene.fogEnabled;
		if (fog && (state.fogLoadStatus !== "ready" || !visionReady))
			return clear();
		if (fog && !scene.fogExploration && paths !== state.fogPaths) {
			paths = state.fogPaths;
			covered = studioPaintedFogCoverage(paths);
		}
		const canSee = (p: WallPoint) =>
			!fog || (scene.fogExploration ? sees(p) : !covered?.(p));
		const now = performance.now();
		const { x, y, scale } = state.viewport;
		const labels = [];
		for (const [id, entry] of active) {
			const token = state.tokens.find((t) => t.id === id);
			const sprite = sprites.get(id);
			if (
				!token ||
				token.sceneId !== scene.id ||
				token.layer !== "token" ||
				(!gm && token.isHidden) ||
				!sprite?.visible ||
				entry.expires <= now ||
				!canSee(token) ||
				!canSee(sprite) ||
				((token.targetX !== undefined || token.targetY !== undefined) &&
					!canSee({ x: token.targetX ?? token.x, y: token.targetY ?? token.y }))
			) {
				drop(id);
				continue;
			}
			const cx = x + sprite.x * scale;
			const cy = y + sprite.y * scale;
			if (cx < 0 || cy < 0 || cx > screen.width || cy > screen.height) {
				entry.element.hidden = true;
				continue;
			}
			entry.element.hidden = false;
			if (!entry.element.parentNode) {
				host.append(entry.element);
				entry.width = entry.element.offsetWidth;
				entry.height = entry.element.offsetHeight;
			}
			const radius = (token.sizeCells * (scene.gridSize || 70) * scale) / 2;
			const offset = state.attackFeedback?.targetId === id ? 46 : 14;
			labels.push({
				element: entry.element,
				x: cx,
				bottom: cy - radius - offset,
				width: entry.width,
				height: entry.height,
			});
		}
		for (const { label, left, top } of layoutVitalLabels(
			labels,
			screen.width,
			screen.height,
		)) {
			label.element.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
		}
	}

	document.addEventListener("visibilitychange", clear);
	return {
		paint,
		sync(id: string, isGM: boolean, next: Map<string, TokenVitals>) {
			if (sceneId !== id || gm !== isGM) {
				clear();
				previous = new Map();
				sceneId = id;
				gm = isGM;
				paths = undefined;
				covered = undefined;
			}
			for (const key of active.keys()) if (!next.has(key)) drop(key);
			for (const [key, vitals] of next) {
				const before = previous.get(key);
				if (!before || !sameVitalsSource(before, vitals)) {
					drop(key);
					continue;
				}
				const changes = vitalChanges(before, vitals);
				if (!changes.length || document.hidden) continue;
				drop(key);
				active.set(key, {
					element: createLabel(changes),
					expires: performance.now() + feedbackDurationMs,
					width: 0,
					height: 0,
				});
			}
			previous = next;
			paint();
		},
		dispose() {
			document.removeEventListener("visibilitychange", clear);
			clear();
		},
	};
}
