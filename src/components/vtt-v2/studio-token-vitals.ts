import * as THREE from "three";
import type { ActiveTokenOutcome } from "@/lib/vtt/token-outcomes";
import {
	feedbackDurationMs,
	fitVitalLabels,
	layoutVitalLabels,
	type TokenVitals as StudioTokenVitals,
	sameVitalsSource,
	signedVitalAmount,
	vitalChanges as studioVitalChanges,
	type VitalChange,
} from "@/lib/vtt/vital-feedback";
import { mountStudioTokenAura } from "./studio-token-aura";
import { tokenClearance } from "./studio-token-clearance";
import { mountStudioTokenHit } from "./studio-token-hit";
import {
	announceTokenResult,
	mountStudioTokenOutcomes,
} from "./studio-token-outcomes";
export { type StudioTokenVitals, studioVitalChanges };

const impactColors = {
	damage: "hsl(357, 91%, 65%)",
	heal: "hsl(151, 72%, 61%)",
	temporary: "hsl(182, 67%, 61%)",
};
const impactDurationMs = 180;
const stripHeight = 1.02;
const turnLabelClearance = 36;

function createFeedback(group: THREE.Group) {
	const canvas = document.createElement("canvas");
	canvas.width = 384;
	canvas.height = 112;
	const context = canvas.getContext("2d");
	if (!context) return null;
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	const sprite = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map: texture,
			depthWrite: false,
			toneMapped: false,
		}),
	);
	sprite.name = "vitals-feedback";
	sprite.raycast = () => undefined;
	sprite.scale.set(1.9, (1.9 * canvas.height) / canvas.width, 1);
	sprite.center.set(0.5, 0);
	group.add(sprite);
	sprite.frustumCulled = false;
	return { sprite, context, texture, paintedWidth: canvas.width };
}

function paintFeedback(
	feedback: NonNullable<ReturnType<typeof createFeedback>>,
	changes: readonly VitalChange[],
	palette: CSSStyleDeclaration,
) {
	const { context, texture } = feedback;
	const { width, height } = context.canvas;
	const foreground = palette.getPropertyValue("--foreground").trim() || "white";
	const background = palette.getPropertyValue("--background").trim() || "black";
	context.clearRect(0, 0, width, height);
	context.textAlign = "center";
	context.textBaseline = "middle";
	const cell = (width - 12) / changes.length;
	for (const [index, change] of changes.entries()) {
		const signed = signedVitalAmount(change.amount);
		const x = 6 + cell * (index + 0.5);
		context.font = "700 56px system-ui, sans-serif";
		const boxWidth = Math.min(
			cell - 8,
			Math.max(
				context.measureText(signed).width + 26,
				change.temporary ? 112 : 0,
			),
		);
		feedback.paintedWidth = changes.length === 1 ? boxWidth : width;
		context.beginPath();
		context.roundRect(
			x - boxWidth / 2,
			change.temporary ? 5 : 16,
			boxWidth,
			change.temporary ? 102 : 80,
			18,
		);
		context.globalAlpha = 0.94;
		context.fillStyle = background;
		context.fill();
		context.globalAlpha = 1;
		context.fillStyle = change.temporary
			? impactColors.temporary
			: change.kind === "damage"
				? palette.getPropertyValue("--destructive").trim() ||
					impactColors.damage
				: impactColors[change.kind];
		context.fillText(signed, x, change.temporary ? 41 : 59, boxWidth - 18);
		if (change.temporary) {
			context.font = "600 22px system-ui, sans-serif";
			context.fillStyle = foreground;
			context.fillText("PV temp.", x, 82);
		}
	}
	texture.needsUpdate = true;
}

export function mountStudioTokenVitals(host: HTMLElement, repaint: () => void) {
	type VitalEntry = {
		vitals: StudioTokenVitals;
		enemy: boolean;
		context: CanvasRenderingContext2D;
		texture: THREE.CanvasTexture;
		strip: THREE.Sprite;
		started: number;
		feedback: ReturnType<typeof createFeedback>;
		changes?: readonly VitalChange[];
		timer?: ReturnType<typeof setTimeout>;
	};

	function createEntry(
		group: THREE.Group,
		vitals: StudioTokenVitals,
	): VitalEntry | null {
		const canvas = document.createElement("canvas");
		canvas.width = 128;
		canvas.height = 20;
		const context = canvas.getContext("2d");
		if (!context) return null;
		const texture = new THREE.CanvasTexture(canvas);
		texture.colorSpace = THREE.SRGBColorSpace;
		const strip = new THREE.Sprite(
			new THREE.SpriteMaterial({
				map: texture,
				depthWrite: false,
				toneMapped: false,
			}),
		);
		strip.name = "token-vitals";
		strip.frustumCulled = false;
		strip.position.y = stripHeight;
		strip.scale.set(1.08, 0.17, 1);
		strip.raycast = () => undefined;

		group.add(strip);
		return {
			vitals,
			enemy: false,
			context,
			texture,
			strip,
			started: 0,
			feedback: null,
		};
	}

	function paintStrip({ context, texture, vitals: next, enemy }: VitalEntry) {
		const ratio = THREE.MathUtils.clamp(next.current / next.max, 0, 1);
		const temporary = THREE.MathUtils.clamp(next.temporary / next.max, 0, 1);
		context.clearRect(0, 0, 128, 20);
		context.beginPath();
		context.roundRect(1, 1, 126, 18, 9);
		context.fillStyle = "hsl(229, 24%, 9%)";
		context.fill();
		context.strokeStyle = "hsl(244, 21%, 59%)";
		context.lineWidth = 2;
		context.stroke();
		context.save();
		context.beginPath();
		context.roundRect(4, 4, 120, 12, 6);
		context.clip();
		context.fillStyle = enemy ? "hsl(2, 82%, 63%)" : "hsl(264, 86%, 70%)";
		context.fillRect(4, 4, ratio * 120, 12);
		context.fillStyle = "hsl(182, 67%, 61%)";
		context.fillRect(4, 4, temporary * 120, 4);
		context.restore();
		if (next.current <= 0) {
			context.fillStyle = impactColors.damage;
			context.fillRect(4, 5, 3, 10);
			context.fillRect(121, 5, 3, 10);
			context.font = "700 13px system-ui, sans-serif";
			context.fillStyle = "hsl(0, 0%, 100%)";
			context.textAlign = "center";
			context.textBaseline = "middle";
			context.fillText("0 PV", 64, 10, 68);
		}
		texture.needsUpdate = true;
	}

	const entries = new Map<string, VitalEntry>();
	const enemies = new Set<string>();
	const pulsing = new Set<string>();
	const activeFeedback = new Set<string>();
	const anchor = new THREE.Vector3();
	const size = new THREE.Vector3();
	const towardCamera = new THREE.Vector3();
	const hits = mountStudioTokenHit();
	const auras = mountStudioTokenAura();
	const outcomes = mountStudioTokenOutcomes(host, repaint);

	function hideFeedback(id: string, entry: VitalEntry) {
		clearTimeout(entry.timer);
		if (entry.feedback) entry.feedback.sprite.visible = false;
		pulsing.delete(id);
		activeFeedback.delete(id);
		hits.stop(id);
		auras.stop(id);
	}

	function remove(id: string) {
		const entry = entries.get(id);
		if (!entry) return;
		hideFeedback(id, entry);
		if (entry.feedback) {
			entry.feedback.sprite.removeFromParent();
			entry.feedback.sprite.material.dispose();
			entry.feedback.texture.dispose();
		}
		entry.strip.removeFromParent();
		entry.strip.material.dispose();
		entry.texture.dispose();
		entries.delete(id);
	}

	return {
		setEnemy(id: string, enemy: boolean) {
			if (enemy) enemies.add(id);
			else enemies.delete(id);
			const entry = entries.get(id);
			if (!entry || entry.enemy === enemy) return;
			entry.enemy = enemy;
			paintStrip(entry);
		},
		setCompact(id: string, compact: boolean) {
			const entry = entries.get(id);
			if (!entry) return;
			const { current, max, temporary } = entry.vitals;
			entry.strip.visible = !compact || current !== max || temporary > 0;
		},
		update(
			id: string,
			group: THREE.Group,
			next: StudioTokenVitals | undefined,
			reducedMotion: boolean,
			canShowFeedback?: () => boolean,
			showImpact = true,
		) {
			if (!next || next.max <= 0) {
				remove(id);
				return;
			}

			const previous = entries.get(id);
			if (
				previous &&
				(activeFeedback.has(id) || pulsing.has(id)) &&
				canShowFeedback?.() === false
			)
				hideFeedback(id, previous);
			if (
				previous &&
				previous.vitals.current === next.current &&
				sameVitalsSource(previous.vitals, next) &&
				previous.vitals.temporary === next.temporary
			)
				return;
			const entry = previous ?? createEntry(group, next);
			if (!entry) return;
			entries.set(id, entry);
			entry.enemy = enemies.has(id);

			const changes = studioVitalChanges(previous?.vitals, next);
			if (previous && !sameVitalsSource(previous.vitals, next))
				hideFeedback(id, entry);
			entry.vitals = next;
			paintStrip(entry);

			if (!changes.length || canShowFeedback?.() === false) return;
			entry.changes = changes;
			// Com um resultado na peça, o número entra no mesmo rótulo.
			if (outcomes.has(id)) outcomes.show(id, group, { changes }, true);
			else entry.feedback ??= createFeedback(group);
			if (entry.feedback && !outcomes.has(id)) {
				announceTokenResult(
					id,
					changes.map(
						({ amount, temporary }) =>
							`${signedVitalAmount(amount)} PV${temporary ? " temporários" : ""}`,
					),
				);
				const feedback = entry.feedback;
				paintFeedback(feedback, changes, getComputedStyle(host));
				feedback.sprite.position.y = reducedMotion ? 1.62 : 1.42;
				feedback.sprite.visible = true;
				feedback.sprite.center.set(0.5, 0);
				activeFeedback.add(id);
				clearTimeout(entry.timer);
				entry.timer = setTimeout(() => {
					feedback.sprite.visible = false;
					activeFeedback.delete(id);
					repaint();
				}, feedbackDurationMs);
			}

			if (!reducedMotion) {
				const impact =
					changes.find(({ kind }) => kind === "damage") ?? changes[0];
				entry.started = performance.now();
				pulsing.add(id);
				if (!showImpact) return;
				if (impact.kind === "damage" && !impact.temporary) {
					auras.stop(id);
					hits.strike(id, group, entry.started);
				} else {
					hits.stop(id);
					const kind =
						impact.kind === "damage"
							? "absorb"
							: impact.kind === "heal"
								? "heal"
								: "gain";
					auras.pulse(id, group, kind, entry.started);
				}
			}
		},
		remove(id: string) {
			remove(id);
			outcomes.drop(id);
		},
		showOutcome(id: string, group: THREE.Group, outcome: ActiveTokenOutcome) {
			const entry = entries.get(id);
			const standing = activeFeedback.has(id) ? entry?.changes : undefined;
			outcomes.show(id, group, { outcome, standing }, Boolean(entry));
			if (!entry?.feedback || !outcomes.has(id)) return;
			clearTimeout(entry.timer);
			entry.feedback.sprite.visible = false;
			activeFeedback.delete(id);
		},
		tick(now: number) {
			hits.tick(now);
			auras.tick(now);
			for (const id of pulsing) {
				const entry = entries.get(id);
				if (!entry) continue;
				const progress = THREE.MathUtils.clamp(
					(now - entry.started) / impactDurationMs,
					0,
					1,
				);
				if (entry.feedback && activeFeedback.has(id))
					entry.feedback.sprite.position.y =
						1.42 + 0.2 * THREE.MathUtils.smoothstep(progress, 0, 1);
				if (progress === 1) pulsing.delete(id);
			}
		},
		layoutFeedback(
			camera: THREE.OrthographicCamera,
			covered?: (point: THREE.Vector3) => boolean,
			attackTarget?: string,
			actor?: THREE.Object3D,
			target?: THREE.Object3D,
			namedId?: string | null,
		) {
			if (!entries.size && !outcomes.size) return;
			camera.updateMatrixWorld();
			const span = (camera.top - camera.bottom) / camera.zoom;
			const height = host.clientHeight || span * 64;
			const width =
				host.clientWidth ||
				((camera.right - camera.left) * height) / (camera.zoom * span);
			const pixelsPerUnit = height / span;
			const up = Math.abs(camera.matrixWorld.elements[5]);
			const tilt = Math.sqrt(Math.max(0, 1 - up * up));
			// Proteja as duas silhuetas em ação. Uma peça coberta não pode
			// denunciar sua presença mudando o lugar das barras vizinhas.
			function silhouette(group?: THREE.Object3D) {
				if (!group?.visible) return;
				group.getWorldPosition(anchor);
				if (covered?.(anchor)) return;
				anchor.project(camera);
				if (Math.abs(anchor.x) > 1 || Math.abs(anchor.y) > 1) return;
				const unit = group.scale.y * pixelsPerUnit;
				const y = ((1 - anchor.y) * height) / 2;
				return {
					group,
					x: ((1 + anchor.x) * width) / 2,
					top: y - tokenClearance(group, camera) * unit,
					bottom: y + 0.32 * tilt * unit,
					radius: 0.32 * unit + 2,
				};
			}
			towardCamera.setFromMatrixColumn(camera.matrixWorld, 2);
			const primary = silhouette(actor);
			const secondary = silhouette(target);
			for (const { strip } of entries.values()) {
				const parent = strip.parent;
				if (!parent?.visible || !strip.visible) continue;
				const unit = Math.max(1, parent.scale.y * pixelsPerUnit);
				const barWidth = Math.min(0.91, 72 / unit);
				strip.scale.set(barWidth, barWidth * 0.117, 1);
				let bottom = tokenClearance(parent, camera) + Math.min(0.09, 3 / unit);
				if (primary || secondary) {
					parent.getWorldPosition(anchor).project(camera);
					const x = ((1 + anchor.x) * width) / 2;
					const y = ((1 - anchor.y) * height) / 2;
					const barHeight = strip.scale.y * unit;
					const half = (barWidth * unit) / 2;
					// Pequena folga ao voltar para cima para evitar alternância nas bordas.
					const margin = strip.center.y > 1 ? 4 : 0;
					const overlaps = (focus: typeof primary, edge: number, pad: number) =>
						focus &&
						focus.group !== parent &&
						Math.abs(x - focus.x) < focus.radius + half + pad &&
						edge > focus.top - pad &&
						edge - barHeight < focus.bottom + pad;
					const above = y - bottom * unit;
					const below = -(0.5 * tilt + 0.055 + strip.scale.y);
					const edge = y - below * unit;
					if (
						(overlaps(primary, above, margin) ||
							overlaps(secondary, above, margin)) &&
						edge < height - 3 &&
						!overlaps(primary, edge, 0) &&
						!overlaps(secondary, edge, 0)
					)
						bottom = below;
				}
				strip.position.set(0, stripHeight, 0);
				strip.center.y = (strip.position.y * up - bottom) / strip.scale.y;
				if (bottom < 0) {
					// Abaixo da base, o piso pode interceptar a faixa. Aproxime a
					// âncora pelo eixo da câmera sem alterar a projeção nem desligar o teste de profundidade.
					const lift =
						(0.05 - bottom * up) / Math.max(0.15, tilt) - stripHeight * tilt;
					if (lift > 0) {
						parent.localToWorld(strip.position);
						strip.position.addScaledVector(towardCamera, lift * parent.scale.y);
						parent.worldToLocal(strip.position);
					}
				}
			}
			if (!activeFeedback.size && !outcomes.size) return;
			let attackTop: number | undefined;
			const labels = [];
			for (const id of activeFeedback) {
				const entry = entries.get(id);
				const feedback = entry?.feedback;
				if (!entry || !feedback) continue;
				const { sprite, paintedWidth, context } = feedback;
				const parent = sprite.parent;
				if (!parent?.visible || covered?.(parent.getWorldPosition(anchor))) {
					hideFeedback(id, entry);
					continue;
				}
				parent.getWorldPosition(anchor).project(camera);
				sprite.visible =
					Math.abs(anchor.x) <= 1 &&
					Math.abs(anchor.y) <= 1 &&
					Math.abs(anchor.z) <= 1;
				if (!sprite.visible) continue;

				parent.getWorldScale(size);
				const { width: texWidth, height: texHeight } = context.canvas;
				// O tamanho aparente independe da escala da miniatura e do zoom.
				const labelHeight = THREE.MathUtils.clamp(
					((1.9 * texHeight) / texWidth) * size.y * pixelsPerUnit,
					32,
					42,
				);
				const spriteWidth = (labelHeight * texWidth) / texHeight;
				sprite.scale.set(
					spriteWidth / (pixelsPerUnit * size.x),
					labelHeight / (pixelsPerUnit * size.y),
					1,
				);
				sprite.getWorldPosition(anchor).project(camera);
				// Quem age tem o nome logo acima da barra. O número fica sobre ele.
				const nameplate = id === namedId ? turnLabelClearance : 0;
				const painted = {
					width: (paintedWidth * labelHeight) / texHeight,
					height: labelHeight,
				};
				labels.push({
					id,
					sprite,
					spriteWidth,
					result: undefined,
					x: ((1 + anchor.x) * width) / 2,
					anchorBottom: ((1 - anchor.y) * height) / 2,
					bottom:
						((1 - anchor.y) * height) / 2 -
						nameplate -
						Math.max(
							0,
							stripHeight * up +
								(1 - entry.strip.center.y) * entry.strip.scale.y +
								0.06 -
								sprite.position.y * up,
						) *
							size.y *
							pixelsPerUnit,
					full: painted,
					compact: painted,
				});
			}
			const results = outcomes.anchors(
				camera,
				width,
				height,
				covered,
				(id, group) => {
					const strip = entries.get(id)?.strip;
					const bar = strip?.visible ? Math.max(0.08, strip.scale.y) + 0.06 : 0;
					return (
						(tokenClearance(group, camera) + 0.08 + bar) *
							group.scale.y *
							pixelsPerUnit +
						(id === namedId ? turnLabelClearance : 4)
					);
				},
			);
			for (const { label, left, top } of layoutVitalLabels(
				fitVitalLabels([...labels, ...results]),
				width,
				height,
			)) {
				if (label.id === attackTarget) attackTop = top;
				if (label.result) {
					label.result.place(
						left,
						top,
						label.short,
						label.x,
						label.bottom - top - label.height,
					);
					continue;
				}
				const {
					sprite,
					x,
					anchorBottom,
					width: painted,
					height,
					spriteWidth,
				} = label;
				sprite.center.set(
					0.5 + (x - left - painted / 2) / spriteWidth,
					(top - (anchorBottom - height)) / height,
				);
			}
			return attackTop;
		},
		get animating() {
			return pulsing.size > 0 || hits.animating || auras.animating;
		},
		get impactAnimating() {
			return hits.animating;
		},
		dispose() {
			for (const id of entries.keys()) remove(id);
			outcomes.dispose();
			hits.dispose();
			auras.dispose();
		},
	};
}
