import * as THREE from "three";
import {
	createTokenResultLabel,
	type TokenResultLabel,
} from "@/components/vtt/token-result-label";
import { announceOutcome } from "@/lib/vtt/outcome-announcer";
import type { ActiveTokenOutcome } from "@/lib/vtt/token-outcomes";
import type { FlexibleLabel, VitalChange } from "@/lib/vtt/vital-feedback";
import { useVTTStore } from "@/lib/vtt/vtt-store";

type OutcomeEntry = {
	label: TokenResultLabel;
	group: THREE.Group;
	timer: ReturnType<typeof setTimeout>;
};

export function announceTokenResult(id: string, words: readonly string[]) {
	const token = words.length
		? useVTTStore.getState().tokens.find((item) => item.id === id)
		: undefined;
	if (token) announceOutcome(token, words);
}

/**
 * Resultados sobre as miniaturas, no mesmo rótulo da planta. Ficam em DOM para
 * manter a nitidez e não sumirem atrás das paredes que a câmera não recortou.
 */
export function mountStudioTokenOutcomes(
	host: HTMLElement,
	repaint: () => void,
) {
	const layer = document.createElement("div");
	layer.className =
		"pointer-events-none absolute inset-0 z-20 overflow-hidden text-foreground";
	layer.setAttribute("aria-hidden", "true");
	layer.dataset.vttOutcomes = "";
	const entries = new Map<string, OutcomeEntry>();
	const point = new THREE.Vector3();

	function drop(id: string) {
		const entry = entries.get(id);
		if (!entry) return;
		clearTimeout(entry.timer);
		entry.label.element.remove();
		entries.delete(id);
	}

	return {
		get size() {
			return entries.size;
		},
		has: (id: string) => entries.has(id),
		drop,
		show(
			id: string,
			group: THREE.Group,
			news: {
				outcome?: ActiveTokenOutcome;
				changes?: readonly VitalChange[];
				/** Números que a faixa de PV já mostrava antes do resultado. */
				standing?: readonly VitalChange[];
			},
			hasVitals: boolean,
		) {
			const now = performance.now();
			let previous = entries.get(id)?.label;
			if (news.standing?.length) {
				previous = createTokenResultLabel(
					previous,
					{ changes: news.standing },
					hasVitals,
					now,
				);
				previous.takeWords();
			}
			const label = createTokenResultLabel(previous, news, hasVitals, now);
			drop(id);
			if (label.empty) return;
			if (!layer.parentNode) host.append(layer);
			entries.set(id, {
				label,
				group,
				timer: setTimeout(() => {
					drop(id);
					repaint();
				}, label.result.expires - now),
			});
		},
		/** Posições na tela. Peça coberta perde o rótulo e não volta a mostrá-lo. */
		anchors(
			camera: THREE.OrthographicCamera,
			width: number,
			height: number,
			covered: ((point: THREE.Vector3) => boolean) | undefined,
			rise: (id: string, group: THREE.Group) => number,
		) {
			const anchors: (FlexibleLabel & {
				id: string;
				result: TokenResultLabel;
			})[] = [];
			for (const [id, { label, group }] of entries) {
				if (!group.visible || covered?.(group.getWorldPosition(point))) {
					drop(id);
					continue;
				}
				announceTokenResult(id, label.takeWords());
				group.getWorldPosition(point).project(camera);
				const outside =
					Math.abs(point.x) > 1 ||
					Math.abs(point.y) > 1 ||
					Math.abs(point.z) > 1;
				label.element.hidden = outside;
				if (outside) continue;
				anchors.push({
					id,
					result: label,
					x: ((1 + point.x) * width) / 2,
					bottom: ((1 - point.y) * height) / 2 - rise(id, group),
					...label.measure(layer),
				});
			}
			return anchors;
		},
		dispose() {
			for (const id of [...entries.keys()]) drop(id);
			layer.remove();
		},
	};
}
