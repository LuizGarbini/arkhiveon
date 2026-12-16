import { studioPaintedFogCoverage } from "@/components/vtt-v2/studio-fog-mask";
import { announceOutcome } from "@/lib/vtt/outcome-announcer";
import type { ActiveTokenOutcome } from "@/lib/vtt/token-outcomes";
import type { VTTFogPath, VTTScene, VTTToken } from "@/lib/vtt/types";
import {
	fitVitalLabels,
	layoutVitalLabels,
	sameVitalsSource,
	type TokenVitals,
	vitalChanges,
} from "@/lib/vtt/vital-feedback";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { WallPoint } from "@/lib/vtt/walls";
import {
	createTokenResultLabel,
	type TokenResultLabel,
} from "./token-result-label";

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

// O ticker de movimento já acompanha a posição interpolada. Só consultamos
// a névoa e o DOM enquanto houver um número para desenhar.
export function mountPlanVitalFeedback(
	host: HTMLElement,
	readFrame: () => PlanFrame,
	readOutcomes: () => readonly ActiveTokenOutcome[] = () =>
		useVTTStore.getState().tokenOutcomes,
) {
	let outcomes = readOutcomes();
	let previous = new Map<string, TokenVitals>();
	let sceneId: string | undefined;
	let gm = false;
	let paths: readonly VTTFogPath[] | undefined;
	let covered: ReturnType<typeof studioPaintedFogCoverage> | undefined;
	const active = new Map<string, TokenResultLabel>();

	function drop(id: string) {
		active.get(id)?.element.remove();
		active.delete(id);
	}
	function show(
		id: string,
		news: Parameters<typeof createTokenResultLabel>[1],
		now: number,
	) {
		const label = createTokenResultLabel(
			active.get(id),
			news,
			previous.has(id),
			now,
		);
		if (label.empty) active.delete(id);
		else active.set(id, label);
	}
	function receiveOutcomes(now: number) {
		const latest = readOutcomes();
		if (latest === outcomes) return;
		const known = new Set(outcomes);
		outcomes = latest;
		if (document.hidden) return;
		for (const outcome of latest)
			if (!known.has(outcome)) show(outcome.tokenId, { outcome }, now);
	}
	function clear() {
		for (const id of active.keys()) drop(id);
	}

	function paint() {
		const now = performance.now();
		receiveOutcomes(now);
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
		const { x, y, scale } = state.viewport;
		const labels = [];
		for (const [id, entry] of active) {
			const token = state.tokens.find((t) => t.id === id);
			const sprite = sprites.get(id);
			if (
				!token ||
				token.sceneId !== scene.id ||
				// O mestre também resolve salvaguardas de peças na camada dele.
				(token.layer !== "token" &&
					!(gm && token.layer === "gm" && entry.result.outcome)) ||
				(!gm && token.isHidden) ||
				!sprite?.visible ||
				entry.result.expires <= now ||
				!canSee(token) ||
				!canSee(sprite) ||
				((token.targetX !== undefined || token.targetY !== undefined) &&
					!canSee({ x: token.targetX ?? token.x, y: token.targetY ?? token.y }))
			) {
				drop(id);
				continue;
			}
			const { element } = entry;
			announceOutcome(token, entry.takeWords());
			const cx = x + sprite.x * scale;
			const cy = y + sprite.y * scale;
			if (cx < 0 || cy < 0 || cx > screen.width || cy > screen.height) {
				element.hidden = true;
				continue;
			}
			element.hidden = false;
			const radius = (token.sizeCells * (scene.gridSize || 70) * scale) / 2;
			const offset = state.attackFeedback?.targetId === id ? 46 : 14;
			labels.push({
				label: entry,
				x: cx,
				bottom: cy - radius - offset,
				...entry.measure(host),
			});
		}
		for (const { label, left, top } of layoutVitalLabels(
			fitVitalLabels(labels),
			screen.width,
			screen.height,
		))
			label.label.place(
				left,
				top,
				label.short,
				label.x,
				label.bottom - top - label.height,
			);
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
				outcomes = readOutcomes();
				paths = undefined;
				covered = undefined;
			}
			for (const [key, { result }] of active)
				if (!next.has(key) && !result.outcome) drop(key);
			for (const [key, vitals] of next) {
				const before = previous.get(key);
				if (!before || !sameVitalsSource(before, vitals)) {
					drop(key);
					continue;
				}
				const changes = vitalChanges(before, vitals);
				if (!changes.length || document.hidden) continue;
				show(key, { changes }, performance.now());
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
