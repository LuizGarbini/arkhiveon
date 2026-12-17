import * as THREE from "three";
import { LIVE_FOG_CUTOFF } from "./studio-fog-mask";

// Uma faixa difusa, um núcleo e dois fios em hélice compartilham a mesma malha.
// Os vértices guardam atraso, lado e camada. A trajetória é a do orbe em voo.
function ribbonGeometry() {
	const segments = 32;
	const positions: number[] = [];
	const indices: number[] = [];
	for (let layer = 0; layer < 4; layer++) {
		for (let i = 0; i <= segments; i++) {
			const base = positions.length / 3;
			positions.push(i / segments, -1, layer, i / segments, 1, layer);
			if (i < segments)
				indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
		}
	}
	return new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setIndex(indices);
}

/** Recorta pela borda do mapa e pela névoa. Use `boardPoint` em coordenadas do mundo. */
export const fogClip = `
	uniform vec2 boardSize;
	uniform bool clipFog;
	uniform sampler2D fogMask;
	varying vec2 boardPoint;
	void clipSpell() {
		if (boardSize.x <= 0.0) return;
		vec2 mapUV = boardPoint / boardSize + 0.5;
		if (any(lessThan(mapUV, vec2(0.0))) || any(greaterThan(mapUV, vec2(1.0)))) discard;
		if (clipFog && texture2D(fogMask, mapUV).a >= ${LIVE_FOG_CUTOFF}) discard;
	}
`;

export function mountSpellFlight(
	scene: THREE.Scene,
	cell: number,
	size?: { width: number; depth: number },
) {
	const uniforms = {
		tint: { value: new THREE.Color() },
		heart: { value: new THREE.Color() },
		origin: { value: new THREE.Vector3() },
		destination: { value: new THREE.Vector3() },
		height: { value: 0 },
		progress: { value: 0 },
		phase: { value: 0 },
		span: { value: 0 },
		pixel: { value: 0 },
		strength: { value: 1 },
		poolFade: { value: 1 },
		cell: { value: cell },
		boardSize: { value: new THREE.Vector2(size?.width ?? 0, size?.depth ?? 0) },
		clipFog: { value: false },
		fogMask: { value: null as THREE.Texture | null },
	};
	const glow = {
		uniforms,
		transparent: true,
		depthWrite: false,
		toneMapped: false,
		blending: THREE.AdditiveBlending,
	};
	const orb = new THREE.Group();
	orb.name = "studio-spell-projectile";
	const shell = new THREE.IcosahedronGeometry(1, 2);
	// A câmera do tabuleiro é ortográfica. A normal em espaço de vista
	// mantém o centro luminoso no orbe inclusive nos cantos da tela.
	const core = new THREE.Mesh(
		shell,
		new THREE.ShaderMaterial({
			...glow,
			vertexShader: `
			varying vec2 boardPoint;
			varying vec3 eyeNormal;
			void main() {
				vec4 world = modelMatrix * vec4(position, 1.0);
				boardPoint = world.xz;
				eyeNormal = normalMatrix * normal;
				gl_Position = projectionMatrix * viewMatrix * world;
			}
		`,
			fragmentShader: `
			${fogClip}
			uniform vec3 heart, tint;
			uniform float phase;
			varying vec3 eyeNormal;
			void main() {
				clipSpell();
				vec2 p = normalize(eyeNormal).xy;
				float r = length(p);
				float aa = max(0.012, fwidth(r));
				// O filamento se desfaz quando fica menor que um pixel.
				float a = sin(phase + p.x * 11.0 + p.y * 6.0);
				float b = sin(p.y * 14.0 - phase + 1.5 * a);
				float wave = abs(r - 0.39 - 0.087 * a - 0.05 * b);
				float line = (1.0 - smoothstep(0.0, aa + 0.028, wave)) * (1.0 - smoothstep(0.05,0.26,aa));
				float hot = 1.0 - smoothstep(0.055, 0.24 + aa, r);
				float halo = pow(max(0.0, 1.0 - r*r), 4.0);
				vec3 color = mix(tint, heart, clamp(0.6 * line + hot, 0.0, 1.0));
				gl_FragColor = vec4(color, 0.52 * halo + hot * 0.8 + line * (0.42 + 0.2 * b));
				#include <colorspace_fragment>
			}
		`,
		}),
	);
	orb.add(core);
	const wake = new THREE.Mesh(
		ribbonGeometry(),
		new THREE.ShaderMaterial({
			...glow,
			side: THREE.DoubleSide,
			vertexShader: `
			uniform vec3 origin, destination;
			uniform float height, progress, span, cell, strength, pixel;
			varying vec2 boardPoint;
			varying vec3 ribbon;
			void main() {
				float lag = position.x;
				float layer = position.z;
				float t = progress - lag * span;
				vec3 center = mix(origin, destination, t);
				center.y += 4.0 * height * t * (1.0 - t);
				vec3 velocity = destination - origin;
				velocity.y += 4.0 * height * (1.0 - 2.0 * t);
				vec3 tangent = length(velocity) < 0.00001 ? vec3(1,0,0) : normalize(velocity);
				vec3 side = cross(tangent, abs(tangent.y) < 0.98 ? vec3(0,1,0) : vec3(1,0,0));
				side = normalize(side);
				vec3 axis = cross(side, tangent);
				float width = layer < 0.5 ? 0.19 : (layer < 1.5 ? 0.052 : 0.028);
				float taper = 1.0 - smoothstep(0.05, 1.0, lag);
				if (layer > 1.5) {
					float phase = t * 29.0 - progress * 12.0 + (layer - 2.0) * 3.141593;
					float reach = smoothstep(0.0, 0.28, lag) * (1.0 - lag * 0.55);
					center += cell * strength * 0.205 * reach * (cos(phase) * side + sin(phase) * axis);
				}
				vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
				vec3 normal = cross(eye,tangent);
				normal = length(normal) < 0.001 ? side : normalize(normal);
				float radius = max(cell * width * strength * taper, pixel * 0.92);
				vec3 world = center + normal * position.y * radius;
				boardPoint = world.xz;
				ribbon = vec3(position.y, taper, layer);
				gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
			}
		`,
			fragmentShader: `
			${fogClip}
			uniform vec3 tint, heart;
			varying vec3 ribbon;
			void main() {
				clipSpell();
				float edge = 1.0 - smoothstep(0.0, 1.0, abs(ribbon.x));
				float line = ribbon.z < 0.5 ? 0.26 : (ribbon.z < 1.5 ? 0.9 : 0.64);
				float white = ribbon.z < 0.5 ? 0.0 : (ribbon.z < 1.5 ? 0.92 : 0.32);
				gl_FragColor = vec4(mix(tint,heart,white), edge * ribbon.y * line);
				#include <colorspace_fragment>
			}
		`,
		}),
	);
	wake.name = "studio-spell-filaments";
	wake.material.forceSinglePass = true;
	// A geometria da faixa só adquire posição no vertex shader.
	wake.frustumCulled = false;

	const reflection = new THREE.Mesh(
		new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
		new THREE.ShaderMaterial({
			...glow,
			polygonOffset: true,
			polygonOffsetFactor: -1,
			polygonOffsetUnits: -1,
			vertexShader: `
				varying vec2 boardPoint, local;
				void main() {
					vec4 world = modelMatrix * vec4(position, 1.0);
					boardPoint = world.xz;
					local = position.xz;
					gl_Position = projectionMatrix * viewMatrix * world;
				}
			`,
			fragmentShader: `
				${fogClip}
				uniform vec3 tint;
				uniform float strength, poolFade;
				varying vec2 local;
				void main() {
					clipSpell();
					float falloff = max(0.0, 1.0 - dot(local,local));
					float pool = falloff * falloff * falloff;
					gl_FragColor = vec4(tint, poolFade * strength * (0.23 * pool + 0.12 * pow(pool, 7.0)));
					#include <colorspace_fragment>
				}
			`,
		}),
	);
	reflection.name = "studio-spell-reflection";
	for (const mesh of [core, wake, reflection]) mesh.raycast = () => {};
	scene.add(orb, wake, reflection);
	function hide() {
		orb.visible = wake.visible = reflection.visible = false;
	}
	hide();
	return {
		hide,
		setFogMask(texture: THREE.Texture | null) {
			uniforms.clipFog.value = texture !== null;
			uniforms.fogMask.value = texture;
		},
		start(origin: THREE.Vector3, height: number, critical: boolean) {
			uniforms.origin.value.copy(origin);
			uniforms.height.value = height;
			uniforms.heart.value.set(
				critical ? "hsl(280, 100%, 89%)" : "hsl(196, 100%, 89%)",
			);
			uniforms.tint.value.set(
				critical ? "hsl(282, 90%, 62%)" : "hsl(202, 94%, 61%)",
			);
			uniforms.strength.value = critical ? 1.35 : 1;
		},
		paint(
			tip: THREE.Vector3,
			destination: THREE.Vector3,
			progress: number,
			pixel: number,
			charge = 1,
		) {
			const distance = uniforms.origin.value.distanceTo(destination);
			const pulse = 1 + Math.sin(progress * Math.PI * 7) * 0.075;
			const size = cell * uniforms.strength.value * pulse * charge;
			orb.visible = true;
			orb.position.copy(tip);
			orb.scale.setScalar(Math.max(size * 0.315, pixel * 2.2));
			uniforms.progress.value = progress;
			uniforms.phase.value = (charge - 1) * 2.6 + progress * 10;
			uniforms.destination.value.copy(destination);
			uniforms.pixel.value = pixel;
			uniforms.span.value = Math.min(
				progress,
				0.5,
				(3.25 * cell) / Math.max(cell, distance),
			);
			wake.visible = progress > 0 && distance > 0.001;
			const altitude = Math.max(0, tip.y / cell);
			reflection.visible = altitude < 3;
			reflection.position.set(tip.x, 0.12, tip.z);
			reflection.scale.setScalar(size * (0.82 + Math.min(altitude, 2) * 0.15));
			uniforms.poolFade.value =
				charge * (1 - THREE.MathUtils.smoothstep(altitude, 0.45, 3));
		},
		dispose() {
			orb.removeFromParent();
			for (const mesh of [core, wake, reflection]) {
				mesh.removeFromParent();
				mesh.geometry.dispose();
				mesh.material.dispose();
			}
		},
	};
}
