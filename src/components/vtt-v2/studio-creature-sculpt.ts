import * as THREE from "three";
import type { CreatureFigure, TokenFigure } from "@/lib/vtt/token-figure";
import { sculptDrake } from "./studio-figure-drake";
import { sculptSpider } from "./studio-figure-spider";
import { sculptWolf } from "./studio-figure-wolf";

import type { Point, SculptTools } from "./studio-sculpt";

const creatures = {
	wolf: {
		sculpt: sculptWolf,
		rear: [0.075, 0.29, -0.157],
		front: [0.083, 0.29, 0.145],
		neck: [0, 0.34, 0.095],
		mouth: [0, 0.365, 0.401],
	},
	spider: {
		sculpt: sculptSpider,
		rear: [0.07, 0.2, 0.05],
		front: [0.07, 0.2, 0.05],
		neck: [0, 0.215, 0.13],
		mouth: [0, 0.17, 0.315],
	},
	drake: {
		sculpt: sculptDrake,
		rear: [0.095, 0.27, -0.04],
		front: [0.08, 0.39, 0],
		neck: [0, 0.38, 0.065],
		mouth: [0, 0.502, 0.407],
	},
} as const;
export type { CreatureFigure };
export function isCreature(figure: TokenFigure): figure is CreatureFigure {
	return Object.hasOwn(creatures, figure);
}

// Mesmos seis índices das figuras humanas. Os quatro membros são independentes
// do pescoço para que uma mordida não arraste os pés pelo chão.
export function creatureRig(figure: CreatureFigure) {
	const { rear, front, neck, mouth } = creatures[figure];
	const mirror = ([x, y, z]: readonly number[]): Point => [-x, y, z];
	return {
		pivots: [
			[0, 0, 0],
			mirror(rear),
			rear,
			mirror(front),
			front,
			neck,
		] as const,
		muzzle: new THREE.Vector3()
			.fromArray(mouth)
			.sub(new THREE.Vector3().fromArray(neck)),
	};
}

export function sculptCreature(figure: CreatureFigure, tools: SculptTools) {
	creatures[figure].sculpt(tools);
}
