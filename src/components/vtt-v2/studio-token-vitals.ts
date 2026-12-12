import * as THREE from "three";
import { mountStudioTokenAura } from "./studio-token-aura";
import { mountStudioTokenHit } from "./studio-token-hit";

export type StudioTokenVitals = {
	current: number;
	max: number;
	temporary: number;
	fromSheet?: true;
};

const impactColors = {
	damage: "hsl(357, 91%, 65%)",
	heal: "hsl(151, 72%, 61%)",
	temporary: "hsl(182, 67%, 61%)",
};
const impactDurationMs = 180;
const feedbackDurationMs = 1250;
const feedbackGap = 0.015;

type VitalChange = {
	kind: keyof typeof impactColors;
	amount: number;
	temporary?: boolean;
};

export function studioVitalChanges(
	previous: StudioTokenVitals | undefined,
	next: StudioTokenVitals | undefined,
): VitalChange[] {
	if (!previous || !next || !sameVitalsSource(previous, next)) return [];
	const health = next.current - previous.current;
	const temporary = next.temporary - previous.temporary;
	if (health < 0 && temporary < 0)
		return [{ kind: "damage", amount: health + temporary }];
	const changes: VitalChange[] = [];
	if (health !== 0)
		changes.push({ kind: health < 0 ? "damage" : "heal", amount: health });
	if (temporary !== 0)
		changes.push({
			kind: temporary < 0 ? "damage" : "temporary",
			amount: temporary,
			temporary: true,
		});
	return changes;
}

function sameVitalsSource(
	previous: StudioTokenVitals,
	next: StudioTokenVitals,
) {
	return previous.max === next.max && previous.fromSheet === next.fromSheet;
}

const numberFormat = new Intl.NumberFormat("pt-BR", {
	maximumFractionDigits: 2,
});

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
	return { sprite, context, texture };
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
		const signed = `${change.amount > 0 ? "+" : "−"}${numberFormat.format(Math.abs(change.amount))}`;
		const x = 6 + cell * (index + 0.5);
		context.font = "700 56px system-ui, sans-serif";
		const boxWidth = Math.min(
			cell - 8,
			Math.max(
				context.measureText(signed).width + 26,
				change.temporary ? 112 : 0,
			),
		);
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
		context: CanvasRenderingContext2D;
		texture: THREE.CanvasTexture;
		strip: THREE.Sprite;
		started: number;
		feedback: ReturnType<typeof createFeedback>;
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
		strip.position.y = 1.02;
		strip.scale.set(1.08, 0.17, 1);
		strip.raycast = () => undefined;

		group.add(strip);
		return {
			vitals,
			context,
			texture,
			strip,
			started: 0,
			feedback: null,
		};
	}

	const entries = new Map<string, VitalEntry>();
	const pulsing = new Set<string>();
	const activeFeedback = new Set<string>();
	const anchor = new THREE.Vector3();
	const size = new THREE.Vector3();
	const hits = mountStudioTokenHit();
	const auras = mountStudioTokenAura();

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
				(previous.feedback?.sprite.visible || pulsing.has(id)) &&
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

			const changes = studioVitalChanges(previous?.vitals, next);
			if (previous && !sameVitalsSource(previous.vitals, next))
				hideFeedback(id, entry);
			entry.vitals = next;
			const { context, texture } = entry;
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
			context.fillStyle = "hsl(264, 86%, 70%)";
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

			if (!changes.length || canShowFeedback?.() === false) return;
			entry.feedback ??= createFeedback(group);
			if (entry.feedback) {
				const feedback = entry.feedback;
				paintFeedback(feedback, changes, getComputedStyle(host));
				feedback.sprite.position.y = reducedMotion ? 1.62 : 1.42;
				feedback.sprite.visible = true;
				feedback.sprite.center.y = 0;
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
		remove,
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
				if (entry.feedback?.sprite.visible)
					entry.feedback.sprite.position.y =
						1.42 + 0.2 * THREE.MathUtils.smoothstep(progress, 0, 1);
				if (progress === 1) pulsing.delete(id);
			}
		},
		layoutFeedback(camera: THREE.OrthographicCamera) {
			if (activeFeedback.size < 2) {
				for (const id of activeFeedback) {
					const sprite = entries.get(id)?.feedback?.sprite;
					if (sprite) sprite.center.y = 0;
				}
				return;
			}

			camera.updateMatrixWorld();
			const scaleX = (2 * camera.zoom) / (camera.right - camera.left);
			const scaleY = (2 * camera.zoom) / (camera.top - camera.bottom);
			const labels = [];
			for (const id of activeFeedback) {
				const sprite = entries.get(id)?.feedback?.sprite;
				if (!sprite?.visible || !sprite.parent?.visible) continue;
				sprite.center.y = 0;
				sprite.getWorldPosition(anchor).project(camera);
				if (
					Math.abs(anchor.x) > 1 ||
					Math.abs(anchor.y) > 1 ||
					Math.abs(anchor.z) > 1
				)
					continue;

				sprite.getWorldScale(size);
				const halfWidth = (size.x * scaleX) / 2;
				labels.push({
					sprite,
					bottom: anchor.y,
					height: size.y * scaleY,
					left: anchor.x - halfWidth,
					right: anchor.x + halfWidth,
				});
			}
			// Empilha de baixo para cima e mantém cada número ligado à sua miniatura.
			labels.sort((a, b) => a.bottom - b.bottom || a.left - b.left);
			const placed: {
				left: number;
				right: number;
				bottom: number;
				top: number;
			}[] = [];
			for (const label of labels) {
				const { bottom, height, left, right } = label;
				let row = bottom;
				for (const other of placed) {
					if (
						left >= other.right ||
						right <= other.left ||
						row >= other.top + feedbackGap ||
						row + height + feedbackGap <= other.bottom
					)
						continue;
					const lifted = other.top + feedbackGap;
					if (lifted + height <= 1) row = lifted;
				}
				label.sprite.center.y = (bottom - row) / height;
				placed.push({ left, right, bottom: row, top: row + height });
				placed.sort((a, b) => a.bottom - b.bottom);
			}
		},
		get animating() {
			return pulsing.size > 0 || hits.animating || auras.animating;
		},
		get impactAnimating() {
			return hits.animating;
		},
		dispose() {
			for (const id of entries.keys()) remove(id);
			hits.dispose();
			auras.dispose();
		},
	};
}
