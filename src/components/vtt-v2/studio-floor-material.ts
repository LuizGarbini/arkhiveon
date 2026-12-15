import * as THREE from "three";
import type { StudioCryptFloor } from "./studio-crypt-floor-layout";
import { floorAtlas } from "./studio-floor-art";
import {
	type FloorInlay,
	floorMotifs,
	inlayTouchesCell,
} from "./studio-floor-inlays";

// Dez triângulos por laje. Só o topo e os quatro chanfros são visíveis.
export function cutSlate() {
	const vertices: number[] = [],
		normals: number[] = [],
		uv: number[] = [],
		indices: number[] = [];
	for (const [x, z] of [
		[-1, -1],
		[-1, 1],
		[1, 1],
		[1, -1],
	]) {
		vertices.push(0.5 * x, -0.5, 0.5 * z, 0.478 * x, 0.5, 0.46 * z);
		normals.push(x * 0.49, 0.71, z * 0.49, 0, 1, 0);
		uv.push(0.5 + x * 0.5, 0.5 - z * 0.5, 0.5 + x * 0.478, 0.5 - z * 0.46);
	}
	for (let a = 0; a < 8; a += 2) {
		const b = (a + 2) % 8;
		indices.push(a, b, b + 1, a, b + 1, a + 1);
	}
	indices.push(1, 3, 5, 1, 5, 7);
	return new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3))
		.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
		.setIndex(indices);
}

export function setSlateInlays(
	geometry: THREE.BufferGeometry,
	material: THREE.MeshStandardMaterial,
	cells: StudioCryptFloor["cells"],
	inlays: readonly FloorInlay[],
	origin: THREE.Vector3,
	width: number,
	depth: number,
) {
	if (!inlays.length) return;
	const atlas = floorAtlas();
	if (!atlas) return;
	const texture = new THREE.CanvasTexture(atlas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.flipY = false;
	texture.anisotropy = 4;
	const coords = new THREE.InstancedBufferAttribute(
		new Float32Array(cells.length * 4),
		4,
		false,
		3,
	);
	// Cada célula contém três pedras. Todas compartilham o mesmo desenho
	// em coordenadas do piso, independente do recorte de textura da ardósia.
	cells.forEach((cell, i) => {
		const found = inlays.find((item) => inlayTouchesCell(item, cell));
		if (!found) return;
		coords.setXYZW(
			i,
			origin.x + (found.col + 0.5) * width,
			origin.z + (found.row + 0.5) * depth,
			0.5 / found.radius,
			1 + floorMotifs.indexOf(found.motif),
		);
	});
	geometry.setAttribute("floorInlay", coords);
	const slate = material.onBeforeCompile;
	const key = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `${key}-mosaic`;
	material.onBeforeCompile = (shader, renderer) => {
		slate.call(material, shader, renderer);
		shader.uniforms.inlayAtlas = { value: texture };
		shader.uniforms.inlayScale = {
			value: new THREE.Vector2(1 / width, 1 / depth),
		};
		shader.vertexShader = /* glsl */ `
   attribute vec4 floorInlay;
   uniform vec2 inlayScale;
   varying vec3 vInlay;
   ${shader.vertexShader.replace(
			"#include <project_vertex>",
			`
    #include <project_vertex>
    vInlay = vec3((stonePosition.xz - floorInlay.xy) * inlayScale * floorInlay.z, floorInlay.w);
   `,
		)}
  `;
		shader.fragmentShader = /* glsl */ `
   uniform sampler2D inlayAtlas;
   varying vec3 vInlay;
   ${shader.fragmentShader.replace(
			"#include <metalnessmap_fragment>",
			`
    #include <metalnessmap_fragment>
    float slot = floor(vInlay.z + 0.5) - 1.0;
    if (slot >= 0.0) {
     vec2 quadrant = vec2(mod(slot, 2.0), floor(slot * 0.5));
     vec2 atlasUv = (quadrant + clamp(vInlay.xy, -0.49, 0.49) + 0.5) * 0.5;
     vec4 tile = texture2D(inlayAtlas, atlasUv);
     tile.a *= step(dot(vInlay.xy, vInlay.xy), 0.245);
     float grain = clamp(dot(diffuseColor.rgb,vec3(1.35)) + 0.34, 0.56, 1.27);
     float gold = smoothstep(0.04,0.29,tile.r-tile.b);
     diffuseColor.rgb = mix(diffuseColor.rgb, tile.rgb * grain, tile.a * 0.96);
     roughnessFactor = mix(roughnessFactor, 0.68 - gold * 0.23, tile.a);
     metalnessFactor = tile.a * gold * 0.29;
    }
   `,
		)}
  `;
	};
	return texture;
}
