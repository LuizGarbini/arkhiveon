import type * as THREE from "three";
import type { CreatureFigure } from "./studio-creature-sculpt";

// A passada e a investida usam os mesmos quatro pivôs em torno da base.
// Os pares diagonais alternam o apoio, com a pata livre levantada.
export function travelCreature(
	figure: CreatureFigure,
	bones: THREE.Bone[],
	step: number,
	lift: number,
) {
	const [, rearL, rearR, frontL, frontR, neck] = bones;
	if (figure === "spider") {
		rearL.rotation.set(0, step * 0.33, -Math.max(0, step) * 0.24);
		rearR.rotation.set(0, step * 0.33, Math.max(0, -step) * 0.24);
		frontL.rotation.set(0, -step * 0.33, -Math.max(0, -step) * 0.24);
		frontR.rotation.set(0, -step * 0.33, Math.max(0, step) * 0.24);
	} else {
		rearL.rotation.set(step * 0.36, 0, 0);
		rearR.rotation.set(-step * 0.36, 0, 0);
		if (figure === "drake") {
			frontL.rotation.set(0, -0.12 * lift, -0.32 * lift);
			frontR.rotation.set(0, 0.12 * lift, 0.32 * lift);
		} else {
			frontL.rotation.set(-step * 0.36, 0, 0);
			frontR.rotation.set(step * 0.36, 0, 0);
		}
	}
	neck.rotation.set(0.11 * lift, 0.085 * step, 0);
}

export function strikeCreature(
	figure: CreatureFigure,
	bones: THREE.Bone[],
	raise: number,
	reach: number,
	cast: boolean,
) {
	const [, rearL, rearR, frontL, frontR, neck] = bones;
	const spread = 0.17 * raise + 0.055 * reach;
	rearL.rotation.set(0, spread, 0);
	rearR.rotation.set(0, -spread, 0);
	if (figure === "drake") {
		const open = 0.43 * raise + 0.19 * reach;
		frontL.rotation.set(-0.16 * reach, -open, -open);
		frontR.rotation.set(-0.16 * reach, open, open);
	} else if (figure === "spider") {
		frontL.rotation.set(0, -0.24 * reach, -0.44 * raise);
		frontR.rotation.set(0, 0.24 * reach, 0.44 * raise);
	} else {
		frontL.rotation.set(-0.51 * raise - 0.29 * reach, 0, -spread);
		frontR.rotation.set(-0.42 * raise - 0.38 * reach, 0, spread);
	}
	neck.rotation.set(
		(cast ? -0.58 : -0.41) * raise + (cast ? -0.05 : 0.29) * reach,
		cast ? 0 : 0.29 * raise - 0.17 * reach,
		0.055 * raise,
	);
}
