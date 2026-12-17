import * as THREE from "three";
import { STUDIO_ENVIRONMENT_GRID } from "@/lib/vtt/studio-environment";
import type { VTTWall } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import tavern from "./studio-tavern-layout.json";

const { columns, rows } = STUDIO_ENVIRONMENT_GRID.tavern;

export function tavernWallBays(length: number) {
	// Mesmo número de vãos no modelo e na projeção, inclusive após mudar a escala.
	return Math.max(1, Math.ceil(length / 2.25 - 1e-6));
}

// Vidros fixos sobre o rodapé. Não inventam janelas interativas em paredes editadas.
export function tavernGlazing(wall: VTTWall, cell: number) {
	if (wall.kind && wall.kind !== "wall") return [];
	const x = wall.x1 / cell,
		z = wall.y1 / cell;
	const dx = (wall.x2 - wall.x1) / cell,
		dz = (wall.y2 - wall.y1) / cell;
	const north = Math.abs(z - 2) < 0.01 && Math.abs(dz) < 0.01;
	const east = Math.abs(x - 20) < 0.01 && Math.abs(dx) < 0.01;
	if (!north && !east) return [];
	const along = north ? dx : dz;
	const count = tavernWallBays(Math.abs(along));
	if (
		!Number.isFinite(count) ||
		count > columns ||
		Math.abs(along) / count < 1.45
	)
		return [];
	const panes = [];
	for (let i = 0; i < count; i++) {
		const u = (i + 0.5) / count;
		const cx = x + dx * u,
			cz = z + dz * u;
		if (
			north
				? !(
						(cx > 4.4 && cx < 6.1) ||
						(cx > 13.1 && cx < 15.2) ||
						(cx > 17.6 && cx < 19.4)
					)
				: cz < 8.3 || cz > 11.4
		)
			continue;
		panes.push({
			x: cx,
			z: cz,
			offset: (u - 0.5) * Math.abs(along),
			side: Math.sign(along),
			east,
		});
	}
	return panes;
}

export function leadedGlass() {
	const canvas = document.createElement("canvas");
	canvas.width = 320;
	canvas.height = 256;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		const random = harborRandom(735);
		ctx.fillStyle = "hsl(220, 27%, 15%)";
		ctx.fillRect(0, 0, 320, 256);
		const dusk = ctx.createLinearGradient(0, 0, 0, 256);
		dusk.addColorStop(0, "hsl(230, 46%, 48%)");
		dusk.addColorStop(0.65, "hsl(196, 52%, 76%)");
		dusk.addColorStop(1, "hsl(205, 33%, 47%)");
		for (let i = 0; i < 3; i++) {
			const x = 58 + i * 102;
			ctx.save();
			ctx.beginPath();
			ctx.moveTo(x - 45, 250);
			ctx.lineTo(x - 45, 78);
			ctx.quadraticCurveTo(x - 45, 40, x, 9);
			ctx.quadraticCurveTo(x + 45, 40, x + 45, 78);
			ctx.lineTo(x + 45, 250);
			ctx.closePath();
			ctx.fillStyle = dusk;
			ctx.fill();
			ctx.clip();
			ctx.strokeStyle = "hsl(218, 33%, 24%)";
			ctx.lineWidth = 2;
			for (let j = 0; j < 9; j++) {
				for (let k = -1; k <= 1; k++) {
					const px = x + k * 52 + (j % 2) * 26;
					const py = 4 + j * 32;
					ctx.beginPath();
					ctx.moveTo(px, py - 32);
					ctx.lineTo(px + 26, py);
					ctx.lineTo(px, py + 32);
					ctx.lineTo(px - 26, py);
					ctx.closePath();
					ctx.fillStyle =
						j === 2 && k === 0
							? "hsl(40, 78%, 70%)"
							: random() < 0.45
								? "rgba(39,68,137,.22)"
								: "rgba(204,239,255,.16)";
					ctx.fill();
					ctx.stroke();
				}
			}
			ctx.restore();
		}
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

// Uma única máscara de iluminação difusa, gerada na montagem. O próprio
// assoalho a recebe, abaixo de miniaturas, névoa e indicadores táticos.
export function tavernFloorLight(walls: readonly VTTWall[], cell: number) {
	const canvas = document.createElement("canvas");
	const pixels = 32;
	canvas.width = columns * pixels;
	canvas.height = rows * pixels;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		ctx.scale(pixels, pixels);
		ctx.fillStyle = "hsl(223, 15%, 62%)";
		ctx.fillRect(0, 0, columns, rows);
		function pool(x: number, z: number, rx: number, rz: number, color: string) {
			if (!ctx) return;
			ctx.save();
			ctx.translate(x, z);
			ctx.scale(rx, rz);
			const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
			gradient.addColorStop(0, color);
			gradient.addColorStop(1, "transparent");
			ctx.fillStyle = gradient;
			ctx.fillRect(-1, -1, 2, 2);
			ctx.restore();
		}
		for (const [x, z] of tavern.tables)
			pool(x, z, 3.4, 3.3, "rgba(255,187,108,.92)");
		pool(tavern.hearth[0], tavern.hearth[1], 6, 4, "rgba(255,155,74,.96)");
		pool(
			tavern.counter[0],
			tavern.counter[1],
			5.4,
			2.85,
			"rgba(251,194,116,.83)",
		);
		pool(
			tavern.bed[0] - 1.269,
			tavern.bed[1] - 0.678,
			1.72,
			1.57,
			"rgba(255,173,92,.91)",
		);
		for (const wall of walls) {
			for (const pane of tavernGlazing(wall, cell)) {
				ctx.save();
				ctx.translate(pane.x, pane.z);
				if (pane.east) ctx.rotate(Math.PI / 2);
				ctx.transform(1, 0, -0.24, 1, 0, 0);
				pool(0, 1.7, 2.45, 3.5, "rgba(59,144,255,.87)");
				// Leve penumbra entre as três folhas, sem simular linha de visão.
				for (const offset of [-0.49, 0, 0.49]) {
					pool(offset, 1.45, 0.32, 1.12, "rgba(170,217,255,.74)");
					pool(offset, 2.81, 0.35, 0.54, "rgba(136,204,251,.56)");
				}
				ctx.restore();
			}
			if (wall.kind === "door") continue;
			const dx = wall.x2 - wall.x1,
				dz = wall.y2 - wall.y1;
			const length = Math.hypot(dx, dz) / cell;
			ctx.save();
			ctx.translate(wall.x1 / cell, wall.y1 / cell);
			ctx.rotate(Math.atan2(dz, dx));
			const shade = ctx.createLinearGradient(0, -0.84, 0, 0.84);
			for (const stop of [0, 1]) shade.addColorStop(stop, "transparent");
			shade.addColorStop(0.5, "rgba(7,10,21,.83)");
			ctx.fillStyle = shade;
			ctx.fillRect(0, -0.84, length, 1.68);
			ctx.restore();
		}
		const shadow = "rgba(11,9,21,.92)";
		for (const [i, [x, z]] of tavern.tables.entries()) {
			pool(x, z, 1.43, 1.16, shadow);
			for (const sign of [-1, 1])
				pool(
					x + Math.cos(i * 0.58) * 1.03 * sign,
					z - Math.sin(i * 0.58) * 1.03 * sign,
					0.51,
					0.43,
					shadow,
				);
		}
		for (const [x, z] of tavern.barrels) pool(x, z, 0.79, 0.77, shadow);
		pool(tavern.bed[0], tavern.bed[1], 1.43, 2.04, shadow);
		pool(tavern.counter[0], tavern.counter[1], 4.4, 0.98, shadow);
		pool(19.32, 5.15, 0.77, 0.84, shadow);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.flipY = false;
	return texture;
}

export function shadeTavernFloor(
	material: THREE.MeshStandardMaterial,
	light: THREE.Texture,
	origin: THREE.Vector3,
	cell: number,
) {
	const oak = material.onBeforeCompile;
	material.customProgramCacheKey = () => "studio-oak-tavern";
	material.onBeforeCompile = function (shader, renderer) {
		oak.call(this, shader, renderer);
		shader.uniforms.tavernLight = { value: light };
		shader.uniforms.tavernBounds = {
			value: new THREE.Vector4(origin.x, origin.z, columns * cell, rows * cell),
		};
		shader.vertexShader = shader.vertexShader
			.replace(
				"#include <common>",
				`#include <common>
			varying vec2 roomUv;
			uniform vec4 tavernBounds;`,
			)
			.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
			roomUv = ((instanceMatrix * vec4(position,1.0)).xz - tavernBounds.xy) / tavernBounds.zw;`,
			);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				"#include <common>",
				`#include <common>
			varying vec2 roomUv;
			uniform sampler2D tavernLight;`,
			)
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
			diffuseColor.rgb *= texture2D(tavernLight,roomUv).rgb * 1.55;`,
			);
	};
}
