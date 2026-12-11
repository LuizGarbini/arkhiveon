import * as THREE from "three";

export type StudioTokenVitals = {
	current: number;
	max: number;
	temporary: number;
};

const impactColors = {
	damage: "hsl(357, 91%, 65%)",
	heal: "hsl(151, 72%, 61%)",
};
const impactDurationMs = 200;

export function studioVitalImpact(
	previous: StudioTokenVitals | undefined,
	next: StudioTokenVitals | undefined,
): keyof typeof impactColors | null {
	if (!previous || !next || previous.max !== next.max) return null;
	const delta =
		next.current + next.temporary - previous.current - previous.temporary;
	return delta < 0 ? "damage" : delta > 0 ? "heal" : null;
}

export function mountStudioTokenVitals() {
	const ringGeometry = new THREE.RingGeometry(0.43, 0.49, 32);
	ringGeometry.rotateX(-Math.PI / 2);

	function createEntry(group: THREE.Group, vitals: StudioTokenVitals) {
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

		const ring = new THREE.Mesh(
			ringGeometry,
			new THREE.MeshBasicMaterial({
				transparent: true,
				depthWrite: false,
				toneMapped: false,
			}),
		);
		ring.name = "vitals-impact";
		ring.position.y = 0.16;
		ring.visible = false;
		ring.raycast = () => undefined;
		group.add(strip, ring);
		return { vitals, context, texture, strip, ring, started: 0 };
	}

	const entries = new Map<
		string,
		NonNullable<ReturnType<typeof createEntry>>
	>();
	const pulsing = new Set<string>();

	function remove(id: string) {
		const entry = entries.get(id);
		if (!entry) return;
		pulsing.delete(id);
		entry.strip.removeFromParent();
		entry.strip.material.dispose();
		entry.ring.removeFromParent();
		entry.ring.material.dispose();
		entry.texture.dispose();
		entries.delete(id);
	}

	return {
		update(
			id: string,
			group: THREE.Group,
			next: StudioTokenVitals | undefined,
			reducedMotion: boolean,
		) {
			if (!next || next.max <= 0) {
				remove(id);
				return;
			}

			const previous = entries.get(id);
			if (
				previous &&
				previous.vitals.current === next.current &&
				previous.vitals.max === next.max &&
				previous.vitals.temporary === next.temporary
			)
				return;
			const entry = previous ?? createEntry(group, next);
			if (!entry) return;
			entries.set(id, entry);

			const impact = studioVitalImpact(previous?.vitals, next);
			entry.vitals = next;
			const { context, texture, ring } = entry;
			const ratio = THREE.MathUtils.clamp(next.current / next.max, 0, 1);
			const temporary = THREE.MathUtils.clamp(
				next.temporary / next.max,
				0,
				1 - ratio,
			);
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
			context.fillRect(4 + ratio * 120, 4, temporary * 120, 12);
			context.restore();
			texture.needsUpdate = true;

			if (impact && !reducedMotion) {
				entry.started = performance.now();
				ring.material.color.set(impactColors[impact]);
				ring.material.opacity = 0.9;
				ring.scale.setScalar(1);
				ring.visible = true;
				pulsing.add(id);
			}
		},
		remove,
		tick(now: number) {
			for (const id of pulsing) {
				const entry = entries.get(id);
				if (!entry) continue;
				const progress = THREE.MathUtils.clamp(
					(now - entry.started) / impactDurationMs,
					0,
					1,
				);
				entry.ring.scale.setScalar(1 + progress * 0.46);
				entry.ring.material.opacity = (1 - progress) * 0.9;
				if (progress === 1) {
					entry.ring.visible = false;
					pulsing.delete(id);
				}
			}
		},
		get animating() {
			return pulsing.size > 0;
		},
		dispose() {
			for (const id of entries.keys()) remove(id);
			ringGeometry.dispose();
		},
	};
}
