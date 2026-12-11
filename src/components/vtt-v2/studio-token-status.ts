import * as THREE from "three";
import {
	MAX_VISIBLE_CONDITIONS,
	summarizeConditions,
} from "@/lib/vtt/conditions";

/** A altura exibida preserva a leitura da cena em voos muito altos. */
export function studioElevationInWorld(meters: number, worldPerMeter: number) {
	return Number.isFinite(meters)
		? THREE.MathUtils.clamp(meters * worldPerMeter, 0, 5)
		: 0;
}

export function mountStudioTokenStatus() {
	const colors = new Map<number, THREE.MeshBasicMaterial>();
	const arcs = new Map<number, THREE.RingGeometry>();
	const rings = new Map<string, { key: string; group: THREE.Group }>();
	const guides = new Map<
		string,
		{ parent: THREE.Group; marker: THREE.Mesh; line: THREE.Line }
	>();
	const guideRing = new THREE.RingGeometry(0.25, 0.29, 28).rotateX(
		-Math.PI / 2,
	);
	const guideLine = new THREE.BufferGeometry().setFromPoints([
		new THREE.Vector3(),
		new THREE.Vector3(0, 1, 0),
	]);
	const guideMaterial = new THREE.MeshBasicMaterial({
		color: "hsl(193, 81%, 72%)",
		toneMapped: false,
		transparent: true,
		opacity: 0.75,
		depthWrite: false,
	});
	const lineMaterial = new THREE.LineBasicMaterial({
		color: guideMaterial.color,
		toneMapped: false,
		transparent: true,
		opacity: 0.65,
		depthWrite: false,
	});

	function remove(id: string) {
		rings.get(id)?.group.removeFromParent();
		rings.delete(id);
		const guide = guides.get(id);
		if (guide) {
			guide.marker.removeFromParent();
			guide.line.removeFromParent();
			guides.delete(id);
		}
	}

	function updateConditions(
		id: string,
		parent: THREE.Group,
		conditions?: readonly string[],
	) {
		const key = JSON.stringify(conditions ?? []);
		const previous = rings.get(id);
		if (previous?.key === key || (!previous && !conditions?.length)) return;
		previous?.group.removeFromParent();
		const group = new THREE.Group();
		group.position.y = 0.15;
		const { visible } = summarizeConditions(conditions, MAX_VISIBLE_CONDITIONS);
		if (visible.length > 0) {
			const step = (Math.PI * 2) / visible.length;
			const gap = visible.length === 1 ? 0 : 0.11;
			let geometry = arcs.get(visible.length);
			if (!geometry) {
				geometry = new THREE.RingGeometry(
					0.323,
					0.378,
					Math.max(8, Math.ceil(40 / visible.length)),
					1,
					gap / 2,
					step - gap,
				);
				geometry.rotateX(-Math.PI / 2);
				arcs.set(visible.length, geometry);
			}
			visible.forEach(({ hex }, index) => {
				let material = colors.get(hex);
				if (!material) {
					material = new THREE.MeshBasicMaterial({
						color: hex,
						toneMapped: false,
						depthWrite: false,
					});
					colors.set(hex, material);
				}
				const arc = new THREE.Mesh(geometry, material);
				arc.rotation.y = index * step;
				arc.raycast = () => undefined;
				group.add(arc);
			});
		}
		rings.set(id, { key, group });
		parent.add(group);
	}

	function ensureElevationGuide(id: string, parent: THREE.Group) {
		if (guides.has(id)) return;
		const marker = new THREE.Mesh(guideRing, guideMaterial);
		const line = new THREE.Line(guideLine, lineMaterial);
		marker.raycast = line.raycast = () => undefined;
		parent.add(marker, line);
		guides.set(id, { parent, marker, line });
	}

	return {
		remove,
		updateConditions,
		ensureElevationGuide,
		syncElevation() {
			for (const { parent, marker, line } of guides.values()) {
				const lift = parent.position.y / parent.scale.y;
				marker.visible = line.visible = lift > 0.0001;
				marker.position.y = line.position.y = -lift + 0.11 / parent.scale.y;
				line.scale.y = Math.max(0, lift);
			}
		},
		dispose() {
			for (const id of rings.keys()) remove(id);
			for (const id of guides.keys()) remove(id);
			for (const geometry of arcs.values()) geometry.dispose();
			for (const material of colors.values()) material.dispose();
			for (const resource of [
				guideRing,
				guideLine,
				guideMaterial,
				lineMaterial,
			])
				resource.dispose();
		},
	};
}
