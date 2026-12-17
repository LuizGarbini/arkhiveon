import * as THREE from "three";
import { AREA_IMPACT_COLOR, AREA_IMPACT_MS } from "@/lib/vtt/area-impact";

type AuraKind = "heal" | "gain" | "absorb" | "area";
const styles = {
	heal: { color: "hsl(152, 82%, 71%)", rings: 2, rise: 0.82 },
	gain: { color: "hsl(180, 84%, 74%)", rings: 2, rise: 0.52 },
	absorb: { color: "hsl(188, 91%, 77%)", rings: 3, rise: 0.24 },
	area: { color: AREA_IMPACT_COLOR, rings: 2, rise: 0.42 },
} as const;
const STUDIO_TOKEN_PULSE_MS = 195;

export function mountStudioTokenAura() {
	const active = new Map<
		string,
		{
			root: THREE.Group;
			rings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[];
			kind: AuraKind;
			started: number;
			duration: number;
		}
	>();
	let geometry: THREE.TorusGeometry | undefined;

	function stop(id: string) {
		const aura = active.get(id);
		if (!aura) return;
		aura.root.removeFromParent();
		for (const ring of aura.rings) ring.material.dispose();
		active.delete(id);
	}

	function update(
		aura: NonNullable<ReturnType<typeof active.get>>,
		progress: number,
	) {
		const { root, rings, kind } = aura;
		const style = styles[kind];
		const flare = (1 - progress) ** 1.4;
		const rise = THREE.MathUtils.smoothstep(progress, 0, 1);
		root.rotation.y = progress * 0.4;
		for (const [index, ring] of rings.entries()) {
			if (kind === "absorb") {
				ring.rotation.set(Math.PI * 0.43, (index * Math.PI) / 3, 0, "YXZ");
				ring.position.y = 0.47 + progress * style.rise;
				ring.scale.setScalar(0.9 + progress * 0.37);
			} else if (kind === "area") {
				ring.rotation.x = -Math.PI / 2;
				ring.position.y = 0.07 + index * 0.12 + rise * style.rise;
				ring.scale.setScalar(0.8 + index * 0.34 + rise * 1.12);
			} else {
				ring.rotation.x = -Math.PI / 2;
				ring.position.y = 0.12 + index * 0.16 + rise * style.rise;
				ring.scale.setScalar(0.91 + index * 0.14 + progress * 0.31);
			}
			ring.material.opacity = flare * (index === 0 ? 0.92 : 0.6);
		}
	}

	return {
		pulse(
			id: string,
			token: THREE.Group,
			kind: AuraKind,
			now: number,
			wave?: { color: string; delay: number; duration: number },
		) {
			stop(id);
			geometry ??= new THREE.TorusGeometry(0.53, 0.018, 5, 32);
			const style = styles[kind];
			const root = new THREE.Group();
			root.name = `token-aura-${kind}`;
			const rings = Array.from({ length: style.rings }, () => {
				const ring = new THREE.Mesh(
					geometry,
					new THREE.MeshBasicMaterial({
						color: wave?.color ?? style.color,
						transparent: true,
						depthWrite: false,
						toneMapped: false,
					}),
				);
				ring.raycast = () => undefined;
				root.add(ring);
				return ring;
			});
			token.add(root);
			const delay = wave?.delay ?? 0;
			root.visible = delay === 0;
			const duration = wave
				? wave.duration - delay
				: kind === "area"
					? AREA_IMPACT_MS
					: STUDIO_TOKEN_PULSE_MS;
			const aura = { root, kind, rings, started: now + delay, duration };
			active.set(id, aura);
			update(aura, 0);
		},
		stop,
		tick(now: number) {
			for (const [id, aura] of active) {
				if (now < aura.started) continue;
				aura.root.visible = true;
				const progress = (now - aura.started) / aura.duration;
				if (progress >= 1) stop(id);
				else update(aura, progress);
			}
		},
		get animating() {
			return active.size > 0;
		},
		dispose() {
			for (const id of active.keys()) stop(id);
			geometry?.dispose();
		},
	};
}
