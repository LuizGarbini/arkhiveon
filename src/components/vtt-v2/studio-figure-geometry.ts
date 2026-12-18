import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import type { TokenFigure } from "@/lib/vtt/token-figure";

import { isCreature, sculptCreature } from "./studio-creature-sculpt";
import {
	CHEST_JOINT,
	CLOAK_JOINT,
	LEFT_KNEE,
	RIGHT_KNEE,
} from "./studio-figure-rig";
import { sculptHero } from "./studio-hero-sculpt";
import { type Point, sculptTools } from "./studio-sculpt";

export function createStudioFigureGeometry(figure: TokenFigure) {
	const creature = isCreature(figure);
	const parts: THREE.BufferGeometry[] = [];
	function part(
		geometry: THREE.BufferGeometry,
		tint: string,
		position: Point,
		scale: Point,
		rotation: Point = [0, 0, 0],
		joint = 0,
	) {
		geometry.scale(...scale);
		geometry.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]);
		geometry.translate(...position);
		const vertices = geometry.getAttribute("position");
		const normals = geometry.getAttribute("normal");
		const color = new THREE.Color(tint);
		const paint = geometry.getAttribute("color");
		const colors = new Float32Array(vertices.count * 3);
		const joints = new Uint16Array(vertices.count * 4);
		const weights = new Float32Array(vertices.count * 4);
		for (let i = 0; i < vertices.count; i++) {
			const shade = THREE.MathUtils.lerp(
				0.73,
				1.04,
				THREE.MathUtils.clamp(vertices.getY(i) / 0.78, 0, 1),
			);
			const edge = Math.max(0, normals.getY(i));
			// Reforço de pintura nos rostos à sombra de chapéus e capuzes.
			const face =
				!creature &&
				joint === 0 &&
				vertices.getY(i) > 0.546 &&
				vertices.getY(i) < 0.66 &&
				vertices.getZ(i) > 0.057;
			const light = shade * (1 + edge * 0.32) * (face ? 1.32 : 1);
			colors[i * 3] = color.r * light * (paint?.getX(i) ?? 1);
			colors[i * 3 + 1] = color.g * light * (paint?.getY(i) ?? 1);
			colors[i * 3 + 2] = color.b * light * (paint?.getZ(i) ?? 1);
			// A roupa acompanha a cintura gradualmente. Braços e pernas mantêm
			// seus próprios pivôs e os acessórios seguem a mão sem deformar.
			joints[i * 4] = joint;
			let blend = 0;
			if (!creature && (joint === 0 || joint === CLOAK_JOINT)) {
				blend = THREE.MathUtils.smoothstep(vertices.getY(i), 0.31, 0.445);
				joints[i * 4 + 1] = CHEST_JOINT;
			} else if (!creature && (joint === 1 || joint === 2)) {
				// Só a calça dobra no joelho. A bota inteira acompanha a canela.
				blend = 1 - THREE.MathUtils.smoothstep(vertices.getY(i), 0.14, 0.216);
				joints[i * 4 + 1] = joint === 1 ? LEFT_KNEE : RIGHT_KNEE;
			}
			weights[i * 4] = 1 - blend;
			weights[i * 4 + 1] = blend;
		}
		geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		geometry.setAttribute("skinIndex", new THREE.BufferAttribute(joints, 4));
		geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
		// As tintas são por vértice. Preservar os índices evita reenviar a
		// mesma posição, cor e pesos de pele para cada face adjacente.
		geometry.deleteAttribute("uv");
		if (!geometry.index)
			geometry.setIndex(Array.from({ length: vertices.count }, (_, i) => i));
		parts.push(geometry);
	}

	const tools = sculptTools(part);
	if (creature) sculptCreature(figure, tools);
	else sculptHero(figure, tools);
	const result = mergeGeometries(parts);
	for (const geometry of parts) geometry.dispose();
	if (!result) throw new Error("Não foi possível montar a miniatura.");
	return result;
}
