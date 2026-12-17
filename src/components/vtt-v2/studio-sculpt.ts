import * as THREE from "three";

export type Point = [number, number, number];
type Solid = (
	tint: string,
	position: Point,
	radii: Point,
	rotation?: Point,
	joint?: number,
) => void;
export type SculptTools = {
	part: (geometry: THREE.BufferGeometry, ...finish: Parameters<Solid>) => void;
	oval: Solid;
	gem: Solid;
	limb: (
		tint: string,
		start: Point,
		end: Point,
		startRadius: number,
		endRadius: number,
		joint?: number,
		sides?: number,
	) => void;
};

export function sculptTools(part: SculptTools["part"]): SculptTools {
	return {
		part,
		oval: (...args) => part(new THREE.SphereGeometry(1, 8, 5), ...args),
		gem: (...args) => part(new THREE.OctahedronGeometry(1), ...args),
		limb(tint, start, end, startRadius, endRadius, joint, sides = 7) {
			const from = new THREE.Vector3(...start);
			const to = new THREE.Vector3(...end);
			const axis = to.clone().sub(from);
			const geometry = new THREE.CylinderGeometry(
				endRadius,
				startRadius,
				axis.length(),
				sides,
			);
			geometry.applyQuaternion(
				new THREE.Quaternion().setFromUnitVectors(
					new THREE.Vector3(0, 1, 0),
					axis.normalize(),
				),
			);
			part(
				geometry,
				tint,
				from.lerp(to, 0.5).toArray(),
				[1, 1, 1],
				undefined,
				joint,
			);
		},
	};
}
