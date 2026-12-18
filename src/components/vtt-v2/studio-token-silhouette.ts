import * as THREE from "three";
import { studioTurnGlow } from "./studio-turn-label";

/**
 * Silhueta das peças escondidas por móvel, parede, escada ou telhado.
 *
 * A placa de vídeo decide pixel a pixel: só pinta onde há cenário na frente da
 * peça. Por isso o contorno acompanha a câmera sem piscar nem esperar animação.
 * As peças marcam no estêncil o que já está à vista, e a silhueta não se
 * desenha sobre elas.
 */

const DRAWN = 1;
/** Folga até o cenário, em unidades do mundo: pedras do piso não contam. */
const DEPTH_SLACK = 0.07;
/** Cenário mais baixo que isto não esconde ninguém. */
const LOW_SCENERY = 0.2;
/** Contorno em pixels da tela. Afina quando a peça fica pequena. */
const OUTLINE_PIXELS = [1.1, 2.2] as const;
const OUTLINE_WORLD = 0.03;
/** Raio do toque em pixels: 44 de diâmetro, o alvo mínimo do design system. */
const TOUCH_REACH = 22;
const MOUSE_REACH = 12;
/** Primeiro a figura, depois o contorno dela, por fim a base em volta. */
const PARTS = ["fill", "outline", "base"] as const;
const FIRST_ORDER = 3;

export type StudioSilhouetteTone = "neutral" | "enemy" | "turn" | "selected";

type SilhouettePart = (typeof PARTS)[number];

type Piece = {
	group: THREE.Group;
	base: THREE.Mesh;
	body: THREE.SkinnedMesh;
};

type Silhouette = {
	piece: Piece;
	tone: StudioSilhouetteTone;
	bodies: readonly THREE.SkinnedMesh[];
	base: THREE.Mesh;
	portrait?: THREE.Sprite;
	shown: boolean;
	/** Última leitura da névoa, para girar a câmera sem consultar o mapa. */
	fogAt: THREE.Vector2;
	covered: boolean;
};

/** A peça só marca o estêncil depois de o cenário opaco estar desenhado. */
export function markTokenInSight(material: THREE.Material) {
	material.stencilWrite = true;
	material.stencilRef = DRAWN;
	material.stencilZPass = THREE.ReplaceStencilOp;
}
export const TOKEN_RENDER_ORDER = 1;

/** Caixas do cenário alto, em um vetor plano para percorrer sem alocar. */
export function createStudioOccluders() {
	let boxes = new Float32Array(6 * 64);
	let count = 0;
	const seen = new Set<THREE.Object3D>();
	const sight = new THREE.Raycaster();
	const box = new THREE.Box3();
	const matrix = new THREE.Matrix4();
	const hinge = new THREE.Vector3();

	function push() {
		if (box.isEmpty() || box.max.y < LOW_SCENERY) return;
		if (boxes.length < (count + 1) * 6) {
			const grown = new Float32Array(boxes.length * 2);
			grown.set(boxes);
			boxes = grown;
		}
		box.min.toArray(boxes, count * 6);
		box.max.toArray(boxes, count * 6 + 3);
		count++;
	}

	/** Soma o que ainda não foi lido. `hinged` são folhas que giram no batente. */
	function scan(root: THREE.Object3D, hinged?: ReadonlySet<THREE.Object3D>) {
		root.updateMatrixWorld(true);
		const visit = (node: THREE.Object3D, leaf?: THREE.Object3D) => {
			if (node.userData.tokenId !== undefined) return;
			const pivot = hinged?.has(node) ? node : leaf;
			for (const child of node.children) visit(child, pivot);
			if (!(node instanceof THREE.Mesh) || seen.has(node)) return;
			const { geometry, material } = node as THREE.Mesh;
			const solid = Array.isArray(material)
				? material.some(({ depthWrite }) => depthWrite)
				: material.depthWrite;
			if (!solid) return;
			seen.add(node);
			if (!geometry.boundingBox) geometry.computeBoundingBox();
			if (!geometry.boundingBox) return;
			if (node instanceof THREE.InstancedMesh) {
				for (let i = 0; i < node.count; i++) {
					node.getMatrixAt(i, matrix);
					box
						.copy(geometry.boundingBox)
						.applyMatrix4(matrix.premultiply(node.matrixWorld));
					push();
				}
				return;
			}
			box.copy(geometry.boundingBox).applyMatrix4(node.matrixWorld);
			if (pivot) {
				// Vale para a folha aberta, fechada ou no meio do giro.
				hinge.setFromMatrixPosition(pivot.matrixWorld);
				const reach = Math.hypot(
					Math.max(hinge.x - box.min.x, box.max.x - hinge.x),
					Math.max(hinge.z - box.min.z, box.max.z - hinge.z),
				);
				box.min.set(hinge.x - reach, box.min.y, hinge.z - reach);
				box.max.set(hinge.x + reach, box.max.y, hinge.z + reach);
			}
			push();
		};
		visit(root);
	}

	return {
		scan,
		get count() {
			return count;
		},
		/** Conta exata, pela malha. Só para toques: é cara demais para cada quadro. */
		blocks(position: THREE.Vector3, towardCamera: THREE.Vector3) {
			sight.set(position, towardCamera);
			return sight.intersectObjects([...seen], false).length > 0;
		},
		/** A peça, arrastada em direção à câmera, encosta em alguma caixa? */
		between(
			position: THREE.Vector3,
			size: number,
			towardCamera: THREE.Vector3,
		) {
			const side = size * 0.55;
			const tall = size * 0.75;
			const oy = position.y + tall;
			const ix = 1 / (towardCamera.x || 1e-9);
			const iy = 1 / (towardCamera.y || 1e-9);
			const iz = 1 / (towardCamera.z || 1e-9);
			for (let at = 0; at < count * 6; at += 6) {
				const x0 = (boxes[at] - side - position.x) * ix;
				const x1 = (boxes[at + 3] + side - position.x) * ix;
				const y0 = (boxes[at + 1] - tall - oy) * iy;
				const y1 = (boxes[at + 4] + tall - oy) * iy;
				const z0 = (boxes[at + 2] - side - position.z) * iz;
				const z1 = (boxes[at + 5] + side - position.z) * iz;
				const near = Math.max(
					Math.min(x0, x1),
					Math.min(y0, y1),
					Math.min(z0, z1),
					0,
				);
				const far = Math.min(
					Math.max(x0, x1),
					Math.max(y0, y1),
					Math.max(z0, z1),
				);
				if (near <= far) return true;
			}
			return false;
		},
	};
}

export function mountStudioTokenSilhouettes(
	accent: THREE.Color,
	camera: THREE.OrthographicCamera,
) {
	const occluders = createStudioOccluders();
	const screen = { width: 640, height: 384 };
	const pixel = { value: new THREE.Vector2() };
	// Na câmera ortográfica a mesma folga vale para qualquer distância.
	const slack = { value: (2 * DEPTH_SLACK) / (camera.far - camera.near) };
	const colors: Record<StudioSilhouetteTone, THREE.ColorRepresentation> = {
		neutral: "hsl(205, 72%, 84%)",
		enemy: "hsl(4, 100%, 76%)",
		turn: studioTurnGlow,
		selected: accent,
	};
	const shade = new THREE.Color("hsl(228, 34%, 9%)");
	const toward = new THREE.Vector3();
	const center = new THREE.Vector3();
	const projected = new THREE.Vector3();
	const materials = new Map<string, THREE.MeshBasicMaterial>();
	const pieces = new Map<string, Silhouette>();
	// Percorrida a cada giro da câmera: um vetor evita criar iteradores.
	let drawn: Silhouette[] = [];

	/** Pinta cada pixel uma só vez, atrás do cenário e fora do que está à vista. */
	function hide(material: THREE.Material) {
		material.transparent = true;
		material.depthWrite = false;
		material.depthFunc = THREE.GreaterDepth;
		material.stencilWrite = true;
		material.stencilRef = DRAWN;
		material.stencilFunc = THREE.GreaterStencilFunc;
		material.stencilZPass = THREE.ReplaceStencilOp;
	}

	// Corpo e base usam materiais próprios: o mesmo material em malha com e sem
	// ossos faria o three procurar o programa de novo a cada troca.
	function materialFor(tone: StudioSilhouetteTone, part: SilhouettePart) {
		const key = `${tone}-${part}`;
		const ready = materials.get(key);
		if (ready) return ready;
		const outline = part === "outline";
		const material = new THREE.MeshBasicMaterial({
			color: colors[tone],
			opacity: outline ? 0.98 : part === "fill" ? 0.86 : 0.16,
			toneMapped: false,
		});
		// O miolo escuro dá leitura sobre toldo claro, fogo e madeira.
		if (part === "fill") material.color.lerp(shade, 0.93);
		hide(material);
		material.customProgramCacheKey = () => `studio-silhouette-${part}`;
		material.onBeforeCompile = (shader) => {
			shader.uniforms.silhouettePixel = pixel;
			shader.uniforms.silhouetteSlack = slack;
			const widen = `
				vec2 silhouetteSide = transformedNormal.xy;
				float silhouetteReach = length(silhouetteSide);
				if (silhouetteReach > 0.001)
					gl_Position.xy += silhouetteSide / silhouetteReach
						* silhouettePixel;`;
			shader.vertexShader = `
				uniform vec2 silhouettePixel;
				uniform float silhouetteSlack;
				${shader.vertexShader.replace(
					"#include <project_vertex>",
					`#include <project_vertex>
					gl_Position.z -= silhouetteSlack;
					${outline ? widen : ""}`,
				)}`;
		};
		materials.set(key, material);
		return material;
	}

	function dress(entry: Silhouette) {
		entry.bodies[0].material = materialFor(entry.tone, "fill");
		entry.bodies[1].material = materialFor(entry.tone, "outline");
		entry.base.material = materialFor(entry.tone, "base");
	}

	function finish(mesh: THREE.Mesh, part: SilhouettePart) {
		mesh.name = "token-silhouette";
		mesh.visible = false;
		mesh.renderOrder = FIRST_ORDER + PARTS.indexOf(part) * 0.1;
		mesh.raycast = () => undefined;
		return mesh;
	}

	function dropPortrait(entry: Silhouette) {
		entry.portrait?.removeFromParent();
		entry.portrait?.material.dispose();
		entry.portrait = undefined;
	}

	function concealed(
		entry: Silhouette,
		covered: (position: THREE.Vector3) => boolean,
	) {
		const { position } = entry.piece.group;
		if (entry.fogAt.x !== position.x || entry.fogAt.y !== position.z) {
			entry.fogAt.set(position.x, position.z);
			entry.covered = covered(position);
		}
		return entry.covered;
	}

	function show(entry: Silhouette, shown: boolean) {
		if (entry.shown === shown) return;
		entry.shown = shown;
		for (const mesh of entry.bodies) mesh.visible = shown;
		entry.base.visible = shown;
		if (entry.portrait) entry.portrait.visible = shown;
	}

	return {
		occluders,
		add(id: string, piece: Piece) {
			const { base, body } = piece;
			const bodies = (["fill", "outline"] as const).map((part) => {
				const mesh = new THREE.SkinnedMesh(body.geometry, body.material);
				finish(mesh, part);
				// Os ossos são os da peça: a pose vem junto, sem nova conta.
				mesh.bind(body.skeleton, body.bindMatrix);
				body.add(mesh);
				return mesh;
			});
			const stand = finish(
				new THREE.Mesh(base.geometry, base.material),
				"base",
			);
			base.add(stand);
			const entry: Silhouette = {
				piece,
				tone: "neutral",
				bodies,
				base: stand,
				shown: false,
				fogAt: new THREE.Vector2(Number.NaN, Number.NaN),
				covered: true,
			};
			dress(entry);
			pieces.set(id, entry);
			drawn.push(entry);
		},
		/** Escolhe a cor e acompanha a troca de escultura. */
		update(id: string, tone: StudioSilhouetteTone) {
			const entry = pieces.get(id);
			if (!entry) return;
			const { body } = entry.piece;
			for (const mesh of entry.bodies) {
				mesh.geometry = body.geometry;
				mesh.boundingSphere = body.boundingSphere;
			}
			if (entry.tone === tone) return;
			entry.tone = tone;
			dress(entry);
		},
		/** Quem usa retrato no lugar da miniatura reaparece pelo próprio retrato. */
		setPortrait(id: string, portrait?: THREE.Sprite) {
			const entry = pieces.get(id);
			if (!entry) return;
			dropPortrait(entry);
			if (!portrait) return;
			const material = portrait.material.clone();
			material.opacity = 0.62;
			hide(material);
			const ghost = new THREE.Sprite(material);
			ghost.name = "token-silhouette";
			ghost.visible = entry.shown;
			ghost.renderOrder = FIRST_ORDER;
			ghost.raycast = () => undefined;
			ghost.onBeforeRender = () => {
				ghost.center.copy(portrait.center);
				material.rotation = portrait.material.rotation;
			};
			portrait.add(ghost);
			entry.portrait = ghost;
		},
		/**
		 * Rode quando a câmera, as peças ou a névoa mudarem. `covered` é a regra de
		 * sigilo: peça sob névoa, escuridão ou só na memória nunca ganha silhueta,
		 * mesmo que o móvel na frente dela esteja à vista.
		 */
		aim(
			towardCamera: THREE.Vector3,
			covered: (position: THREE.Vector3) => boolean,
		) {
			const weight = THREE.MathUtils.clamp(
				(OUTLINE_WORLD * camera.zoom * screen.height) /
					(camera.top - camera.bottom),
				OUTLINE_PIXELS[0],
				OUTLINE_PIXELS[1],
			);
			pixel.value.set(
				(2 * weight) / screen.width,
				(2 * weight) / screen.height,
			);
			for (let index = 0; index < drawn.length; index++) {
				const entry = drawn[index];
				const { group } = entry.piece;
				show(
					entry,
					group.visible &&
						occluders.between(group.position, group.scale.x, towardCamera) &&
						!concealed(entry, covered),
				);
			}
		},
		/** A névoa mudou: releia quem está à vista antes do próximo quadro. */
		forgetFog() {
			for (const entry of pieces.values()) entry.fogAt.x = Number.NaN;
		},
		resize(width: number, height: number) {
			screen.width = width;
			screen.height = height;
		},
		/**
		 * Atrás do móvel só aparece o contorno, difícil de acertar com o dedo.
		 * Um toque perto do centro de uma peça escondida vale como toque nela.
		 */
		pick(
			pointer: { x: number; y: number },
			touch: boolean,
			selectable: (id: string) => boolean,
		) {
			let best: string | undefined;
			let reach = touch ? TOUCH_REACH : MOUSE_REACH;
			camera.getWorldDirection(toward).negate();
			for (const [id, { shown, piece }] of pieces) {
				if (!shown || !selectable(id)) continue;
				center.copy(piece.group.position);
				center.y += piece.group.scale.y * 0.5;
				projected.copy(center).project(camera);
				const distance = Math.hypot(
					((projected.x + 1) * screen.width) / 2 - pointer.x,
					((1 - projected.y) * screen.height) / 2 - pointer.y,
				);
				if (distance > reach || !occluders.blocks(center, toward)) continue;
				reach = distance;
				best = id;
			}
			return best;
		},
		remove(id: string) {
			const entry = pieces.get(id);
			if (!entry) return;
			dropPortrait(entry);
			for (const mesh of entry.bodies) mesh.removeFromParent();
			entry.base.removeFromParent();
			pieces.delete(id);
			drawn = drawn.filter((other) => other !== entry);
		},
		dispose() {
			for (const entry of pieces.values()) dropPortrait(entry);
			pieces.clear();
			drawn = [];
			for (const material of materials.values()) material.dispose();
			materials.clear();
		},
	};
}
