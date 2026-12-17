import * as THREE from "three";
import type { TableAttackProjectile } from "@/lib/vtt/roll-store";
import type { TokenFigure } from "@/lib/vtt/token-figure";
import type { StudioAttackOutcome } from "./studio-attack-aim";
import { strikeCreature, travelCreature } from "./studio-creature-pose";
import { creatureRig, isCreature } from "./studio-creature-sculpt";
import { createStudioFigureGeometry } from "./studio-figure-geometry";
import {
	BOOT_DEPTH,
	bootCenter,
	CLOAK_JOINT,
	LEFT_ELBOW,
	LEFT_KNEE,
	RIGHT_ELBOW,
	RIGHT_KNEE,
	SOLE_HEIGHT,
	STUDIO_FIGURE_HAND,
	STUDIO_FIGURE_JOINTS,
} from "./studio-figure-rig";
import { applyFigureRim, type StudioLightMap } from "./studio-light-map";
import {
	markTokenInSight,
	TOKEN_RENDER_ORDER,
} from "./studio-token-silhouette";
import { studioTurnGlow } from "./studio-turn-label";

const proneDuration = 180;
const baseTop = 0.172;
const bodyHeight = baseTop - SOLE_HEIGHT;
const footSides = [-1, 1] as const;

// Soma a altura da coxa e da canela já giradas. O canto mais baixo
// da sola (calcanhar ou ponta) dá o apoio, sem percorrer vértices.
function setFoot(
	bones: THREE.Bone[],
	figure: TokenFigure,
	side: -1 | 1,
	angle: number,
	bend: number,
	lift: number,
) {
	const thigh = bones[side === -1 ? 1 : 2];
	const knee = bones[side === -1 ? LEFT_KNEE : RIGHT_KNEE];
	const hip = STUDIO_FIGURE_JOINTS[1].position[1];
	const shin = hip + knee.position.y - SOLE_HEIGHT;
	const slope = angle + bend;
	const edge = bootCenter(figure, side) + Math.sign(slope) * BOOT_DEPTH;
	thigh.rotation.x = angle;
	knee.rotation.x = bend;
	thigh.position.y =
		hip +
		lift -
		knee.position.y * (Math.cos(angle) - 1) +
		knee.position.z * Math.sin(angle) +
		shin * (Math.cos(slope) - 1) +
		(edge - knee.position.z) * Math.sin(slope);
}

function solidProfile(points: readonly (readonly [number, number])[]) {
	return new THREE.LatheGeometry(
		points.map(([radius, height]) => new THREE.Vector2(radius, height)),
		24,
	);
}

// Mira em quatro arcos e área tracejada se distinguem do turno contínuo
// mesmo sem cor. Todos os setores de cada marcador usam um único desenho.
function lightBand(inner: number, outer: number, sectors = 1, coverage = 1) {
	const positions: number[] = [];
	const indices: number[] = [];
	const pitch = (Math.PI * 2) / sectors;
	const steps = Math.ceil(64 / sectors);
	for (let i = 0; i < sectors; i++) {
		const center = i * pitch;
		for (let j = 0; j <= steps; j++) {
			const angle = center + (j / steps - 0.5) * pitch * coverage;
			const x = Math.cos(angle),
				z = -Math.sin(angle);
			const start = positions.length / 3;
			positions.push(inner * x, 0, inner * z, outer * x, 0, outer * z);
			if (j > 0)
				indices.push(start - 2, start - 1, start, start, start - 1, start + 1);
		}
	}
	return new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setIndex(indices);
}

function boardAccent(host: HTMLElement) {
	const accent = getComputedStyle(host).getPropertyValue("--primary").trim();
	const sample = document.createElement("canvas");
	sample.width = sample.height = 1;
	const context = sample.getContext("2d");
	if (!accent || !context) return new THREE.Color("hsl(263, 88%, 74%)");
	context.fillStyle = "hsl(263, 88%, 74%)";
	context.fillStyle = accent;
	context.fillRect(0, 0, 1, 1);
	const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
	return new THREE.Color().setRGB(
		r / 255,
		g / 255,
		b / 255,
		THREE.SRGBColorSpace,
	);
}

export function mountStudioTokenMiniatures(
	host: HTMLElement,
	lightMap?: StudioLightMap,
) {
	const baseGeometry = solidProfile([
		[0, 0.018],
		[0.254, 0.018],
		[0.302, 0.03],
		[0.319, 0.055],
		[0.319, 0.066],
		[0.31, 0.073],
		[0.294, 0.077],
		[0.29, 0.093],
		[0.29, 0.122],
		[0.309, 0.129],
		[0.308, 0.142],
		[0.284, 0.159],
		[0.273, baseTop],
		[0.255, baseTop],
		[0.248, baseTop - 0.004],
		[0.219, baseTop - 0.002],
		[0, baseTop],
	]);
	const vertices = baseGeometry.getAttribute("position");
	const iron = new THREE.Color("hsl(222, 16%, 26%)");
	const edge = new THREE.Color("hsl(35, 26%, 62%)");
	const brass = new THREE.Color("hsl(29, 23%, 33%)");
	const stone = new THREE.Color("hsl(222, 14%, 23%)");
	const inset = new THREE.Color("hsl(224, 15%, 14%)");
	const shades = [];
	for (let vertex = 0; vertex < vertices.count; vertex++) {
		const y = vertices.getY(vertex);
		const r = Math.hypot(vertices.getX(vertex), vertices.getZ(vertex));
		const rim = y > 0.17 && r > 0.25;
		const stripe = y > 0.064 && y < 0.076;
		const color = rim
			? edge
			: stripe
				? brass
				: y > 0.15
					? stone
					: y < 0.055
						? iron
						: inset;
		const light = THREE.MathUtils.lerp(0.45, 1, Math.min(1, r / 0.21));
		shades.push(color.r * light, color.g * light, color.b * light);
	}
	baseGeometry.setAttribute(
		"color",
		new THREE.Float32BufferAttribute(shades, 3),
	);
	const baseMaterial = new THREE.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.54,
		metalness: 0.26,
	});
	const figures = new Map<TokenFigure, THREE.BufferGeometry>();
	const figureMaterial = new THREE.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.72,
		metalness: 0.06,
	});
	markTokenInSight(baseMaterial);
	markTokenInSight(figureMaterial);
	const enemyBaseMaterial = baseMaterial.clone();
	enemyBaseMaterial.color.set("hsl(4, 88%, 64%)");
	enemyBaseMaterial.emissive.set("hsl(356, 82%, 30%)");
	enemyBaseMaterial.emissiveIntensity = 0.5;
	lightMap?.bind(baseMaterial);
	lightMap?.bind(enemyBaseMaterial);
	if (lightMap) lightMap.bind(figureMaterial, true);
	else applyFigureRim(figureMaterial);
	const selectionGeometry = lightBand(0.388, 0.427);
	const turnGeometry = lightBand(0.444, 0.481);
	const targetGeometry = lightBand(0.502, 0.55, 4, 0.59);
	const areaGeometry = lightBand(0.57, 0.605, 16, 0.6);
	const selectionMaterial = new THREE.MeshBasicMaterial({
		color: boardAccent(host),
		depthWrite: false,
		toneMapped: false,
	});
	const turnMaterial = new THREE.MeshBasicMaterial({
		color: studioTurnGlow,
		depthWrite: false,
		toneMapped: false,
	});
	const targetMaterial = new THREE.MeshBasicMaterial({
		color: "hsl(354, 92%, 73%)",
		depthWrite: false,
		toneMapped: false,
	});

	const areaMaterial = new THREE.MeshBasicMaterial({
		color: "hsl(43, 86%, 72%)",
		depthWrite: false,
		toneMapped: false,
	});

	function ring(
		geometry: THREE.BufferGeometry,
		material: THREE.MeshBasicMaterial,
	) {
		const mesh = new THREE.Mesh(geometry, material);
		mesh.position.y = 0.07;
		mesh.visible = false;
		mesh.raycast = () => undefined;
		return mesh;
	}

	function geometryFor(figure: TokenFigure) {
		let geometry = figures.get(figure);
		if (!geometry) {
			geometry = createStudioFigureGeometry(figure);
			figures.set(figure, geometry);
		}
		return geometry;
	}

	const skeletons = new Set<THREE.Skeleton>();
	const grip = new THREE.Vector3(...STUDIO_FIGURE_HAND).sub(
		new THREE.Vector3(...STUDIO_FIGURE_JOINTS[RIGHT_ELBOW].position),
	);
	const otherHand = new THREE.Vector3();

	function fitFigureBounds(body: THREE.SkinnedMesh) {
		if (!body.geometry.boundingBox) body.geometry.computeBoundingBox();
		if (!body.geometry.boundingSphere) body.geometry.computeBoundingSphere();
		const restBounds = body.geometry.boundingSphere;
		if (!restBounds) return;
		body.boundingSphere = restBounds.clone();
		body.boundingSphere.radius += 0.2;
		// Inclui a pose deitada no volume usado para visibilidade e cliques.
		body.boundingSphere.union(
			new THREE.Sphere(new THREE.Vector3(-0.18, 0, 0), 0.39),
		);
	}

	// As inversas pertencem ao espaço local da escultura. O token pode estar
	// girado, deitado ou ampliado quando a edição chega pela rede.
	function bindRig(
		figure: TokenFigure,
		skeleton: THREE.Skeleton,
		reaction: THREE.Group,
	) {
		const rig = isCreature(figure) ? creatureRig(figure) : null;
		const { bones, boneInverses } = skeleton;
		const [root, leftLeg, rightLeg, leftArm, rightArm, chest] = bones;
		bones.forEach((bone, i) => {
			const [x, y, z] = rig?.pivots[i] ?? STUDIO_FIGURE_JOINTS[i].position;
			bone.rotation.set(0, 0, 0);
			bone.position.set(x, y, z);
			boneInverses[i].makeTranslation(-x, -y, -z);
		});
		// A malha foi criada no espaço do corpo. Nos quatro filhos, converta
		// o pivô antes de tornar os ombros relativos ao peito.
		function hinge(parent: THREE.Bone, index: number) {
			const child = bones[index];
			child.position.sub(parent.position);
			parent.add(child);
		}
		hinge(leftLeg, LEFT_KNEE);
		hinge(rightLeg, RIGHT_KNEE);
		hinge(leftArm, LEFT_ELBOW);
		hinge(rightArm, RIGHT_ELBOW);
		reaction.rotation.set(0, 0, 0);
		reaction.position.copy(chest.position);
		if (rig) root.add(leftArm, rightArm);
		else {
			leftArm.position.sub(chest.position);
			rightArm.position.sub(chest.position);
			chest.add(leftArm, rightArm);
		}
		chest.position.set(0, 0, 0);
		reaction.add(chest);
		root.add(leftLeg, rightLeg, reaction, bones[CLOAK_JOINT]);
		return rig;
	}

	function create(id: string, figure: TokenFigure = "traveler") {
		const group = new THREE.Group();
		group.userData.tokenId = id;
		const base = new THREE.Mesh(baseGeometry, baseMaterial);
		base.name = "token-base";
		base.castShadow = base.receiveShadow = true;
		const body = new THREE.SkinnedMesh(geometryFor(figure), figureMaterial);
		const bones = STUDIO_FIGURE_JOINTS.map(({ name }) => {
			const bone = new THREE.Bone();
			bone.name = name;
			return bone;
		});
		const reaction = new THREE.Group();
		reaction.name = "token-reaction";
		body.add(bones[0]);
		const skeleton = new THREE.Skeleton(bones);
		body.bind(skeleton, new THREE.Matrix4());
		const rig = bindRig(figure, skeleton, reaction);
		skeletons.add(skeleton);
		fitFigureBounds(body);
		body.name = "token-body";
		body.position.y = bodyHeight;
		body.rotation.y = -0.23;
		body.castShadow = body.receiveShadow = true;
		const selected = ring(selectionGeometry, selectionMaterial);
		const turn = ring(turnGeometry, turnMaterial);
		const target = ring(targetGeometry, targetMaterial);
		const area = ring(areaGeometry, areaMaterial);
		group.add(base, body, selected, turn, target, area);
		// O cenário opaco vem antes, para a silhueta saber o que ficou à vista.
		for (const part of group.children) part.renderOrder = TOKEN_RENDER_ORDER;
		return {
			group,
			base,
			body,
			bones,
			reaction,
			rig,
			figure,
			selected,
			turn,
			target,
			area,
			prone: 0,
			pose: undefined as { from: number; to: number; time: number } | undefined,
			portrait: undefined as THREE.Sprite | undefined,
		};
	}

	type Miniature = ReturnType<typeof create>;
	const moving = new Set<Miniature>();
	function applyPose(token: Miniature) {
		const root = token.bones[0];
		const angle = (token.prone * Math.PI) / 2;
		token.body.rotation.z = -angle;
		const box = token.body.geometry.boundingBox;
		if (!box || token.prone === 0) {
			root.position.set(0, 0, 0);
			root.scale.setScalar(1);
		} else {
			// Deitada, a extensão da figura no tabuleiro vem da altura e
			// profundidade do traje. Gire o esqueleto sobre o centro da base,
			// sem deslocar o token ou disputar o recuo do impacto no corpo.
			const { min, max } = box;
			const diagonal = Math.hypot(max.y - min.y, max.z - min.z);
			const fit = Math.min(1, 0.61 / diagonal);
			const roll = Math.sin(angle);
			const size = THREE.MathUtils.lerp(1, fit, roll);
			const center = -(min.y + max.y) * 0.5 * size * roll;
			const lift = (max.x * size * roll + baseTop - bodyHeight) * roll;
			const cos = Math.cos(angle);
			root.scale.setScalar(size);
			root.position.set(
				center * cos - lift * roll,
				center * roll + lift * cos,
				-(min.z + max.z) * 0.5 * size * roll,
			);
		}
		if (token.portrait) {
			token.portrait.center.y = 0.5 + token.prone * 0.3;
			token.portrait.material.rotation = -token.prone * Math.PI * 0.16;
		}
	}

	return {
		accent: selectionMaterial.color,
		create,
		setProne(
			token: Miniature,
			prone: boolean,
			portrait: THREE.Sprite | undefined,
			time: number,
			animate: boolean,
		) {
			token.portrait = portrait;
			if (prone || portrait) {
				token.reaction.rotation.set(0, 0, 0);
				token.bones[CLOAK_JOINT].rotation.set(0, 0, 0);
			}
			const previous = token.prone;
			const goal = prone ? 1 : 0;
			if (!animate) {
				token.prone = goal;
				token.pose = undefined;
				moving.delete(token);
			} else if (goal !== (token.pose?.to ?? token.prone)) {
				token.pose = { from: token.prone, to: goal, time };
				moving.add(token);
			}
			applyPose(token);
			return previous !== token.prone;
		},
		tick(time: number) {
			const hadMovement = moving.size > 0;
			for (const token of moving) {
				const pose = token.pose;
				if (!pose) continue;
				const progress = THREE.MathUtils.clamp(
					(time - pose.time) / proneDuration,
					0,
					1,
				);
				token.prone = THREE.MathUtils.lerp(
					pose.from,
					pose.to,
					THREE.MathUtils.smoothstep(progress, 0, 1),
				);
				applyPose(token);
				if (progress === 1) {
					token.pose = undefined;
					moving.delete(token);
				}
			}
			return hadMovement;
		},
		get animating() {
			return moving.size > 0;
		},
		setTravelPose(
			token: Miniature,
			time: number,
			progress: number,
			horizontal: boolean,
		) {
			const strength = horizontal
				? Math.min(1, progress * 5, (1 - progress) * 5) * (1 - token.prone)
				: 0;
			const cycle = (time / 340) * Math.PI * 2;
			const step = Math.sin(cycle) * strength;
			if (isCreature(token.figure)) {
				travelCreature(token.figure, token.bones, step, Math.abs(step));
				return;
			}
			const [, , , leftArm, rightArm, chest] = token.bones;
			const leftElbow = token.bones[LEFT_ELBOW];
			const rightElbow = token.bones[RIGHT_ELBOW];
			// O tecido fica atrás do passo. A bainha retorna com a passada,
			// sem abrir outro ciclo de renderização quando o token para.
			token.bones[CLOAK_JOINT].rotation.set(
				strength * 0.325 + 0.104 * Math.abs(step),
				-0.174 * step,
				0.125 * step,
			);
			// A perna livre dobra ao passar pela de apoio e estende antes
			// do contato. A transferência de peso tem os dois pés no chão.
			const swing = Math.cos(cycle);
			for (const side of footSides) {
				const passing =
					THREE.MathUtils.smoothstep(side * swing, 0.12, 1) * strength;
				setFoot(
					token.bones,
					token.figure,
					side,
					-side * step * 0.46 - passing * 0.43,
					passing * 0.87,
					passing * 0.042,
				);
			}
			leftArm.rotation.set(-step * 0.37, 0, 0);
			rightArm.rotation.set(step * 0.37, 0, 0);
			leftElbow.rotation.set(0.18 * step - strength * 0.054, 0, 0);
			rightElbow.rotation.set(-0.18 * step - strength * 0.054, 0, 0);
			chest.rotation.set(
				strength * (0.075 + Math.abs(step) * 0.03),
				step * 0.1,
				step * 0.032,
			);
		},
		setAttackPose(
			token: Miniature,
			facing: number,
			windup: number,
			release: number,
			projectile?: TableAttackProjectile,
		) {
			const [, , , leftArm, rightArm, chest] = token.bones;
			const leftElbow = token.bones[LEFT_ELBOW];
			const rightElbow = token.bones[RIGHT_ELBOW];
			const raise = windup * (1 - token.prone);
			const reach = release * (1 - token.prone);
			const stance = 0.06 * raise + 0.14 * reach;
			token.body.rotation.y = facing;
			if (isCreature(token.figure)) {
				strikeCreature(
					token.figure,
					token.bones,
					raise,
					reach,
					Boolean(projectile),
				);
				return;
			}
			token.bones[CLOAK_JOINT].rotation.set(
				0.08 * raise + 0.35 * reach,
				-0.12 * raise + 0.22 * reach,
				0.08 * reach,
			);
			const brace = 0.19 * raise + 0.12 * reach;
			setFoot(token.bones, token.figure, -1, stance - brace, 2 * brace, 0);
			setFoot(token.bones, token.figure, 1, -stance - brace, 2 * brace, 0);
			if (projectile === "spell") {
				chest.rotation.set(0.25 * reach - 0.17 * raise, -0.14 * raise, 0);
				const extend = 0.92 * raise + 1.39 * reach;
				const gather = 0.44 * raise + 0.29 * reach;
				leftArm.rotation.set(-extend, gather, -0.13 * raise);
				rightArm.rotation.set(-extend, -gather, 0.13 * raise);
				leftElbow.rotation.set(-0.1 * raise + 0.64 * reach, 0.16 * raise, 0);
				rightElbow.rotation.set(-0.1 * raise + 0.64 * reach, -0.16 * raise, 0);
			} else if (projectile) {
				chest.rotation.set(
					0.08 * reach - 0.07 * raise,
					0.45 * raise + 0.24 * reach,
					0.07 * raise,
				);
				leftArm.rotation.set(-1.05 * raise - 1.41 * reach, 0, -0.1 * reach);
				rightArm.rotation.set(
					-0.59 * raise + 0.26 * reach,
					-0.25 * raise,
					0.56 * reach,
				);
				leftElbow.rotation.set(0.54 * raise + 0.92 * reach, 0, 0);
				rightElbow.rotation.set(-0.42 * raise, -0.29 * raise, 0);
			} else {
				const left = token.figure === "scout" || token.figure === "mystic";
				const lead = left ? leftArm : rightArm;
				const support = left ? rightArm : leftArm;
				const sign = left ? -1 : 1;
				chest.rotation.set(
					0.36 * reach - 0.13 * raise,
					sign * (0.39 * raise - 0.48 * reach),
					sign * 0.1 * reach,
				);
				const elbow = left ? leftElbow : rightElbow;
				const other = left ? rightElbow : leftElbow;
				lead.rotation.set(0.34 * raise - 1.32 * reach, 0, sign * 0.31 * raise);
				elbow.rotation.set(-0.64 * raise + 0.73 * reach, 0, 0);
				other.rotation.set(0.21 * raise - 0.17 * reach, 0, 0);
				support.rotation.set(
					-0.31 * raise + 0.28 * reach,
					0,
					-sign * 0.18 * reach,
				);
			}
		},
		castPoint(token: Miniature, point: THREE.Vector3) {
			if (token.rig)
				return token.bones[5].localToWorld(point.copy(token.rig.muzzle));
			// As mãos são simétricas no repouso e seguem os ossos na animação.
			token.bones[LEFT_ELBOW].localToWorld(point.set(-grip.x, grip.y, grip.z));
			token.bones[RIGHT_ELBOW].localToWorld(otherHand.copy(grip));
			return point.lerp(otherHand, 0.5);
		},
		setReactionPose(
			token: Miniature,
			outcome: StudioAttackOutcome,
			angle: number,
			progress: number,
		) {
			const pivot = token.reaction;
			if (
				progress >= 1 ||
				token.prone > 0 ||
				token.pose?.to === 1 ||
				!token.body.visible
			) {
				pivot.rotation.set(0, 0, 0);
				return;
			}
			const dodge = outcome === "miss";
			const peak = dodge ? 0.28 : 0.19;
			const pulse =
				THREE.MathUtils.smoothstep(progress, 0, peak) *
				(1 - THREE.MathUtils.smootherstep(progress, peak, 1));
			// O rastro do erro passa pelo +Z local do impacto. A esquiva vai
			// para o outro lado, mesmo se a miniatura estiver de costas.
			const local = angle - token.body.rotation.y;
			const tilt =
				pulse * (dodge ? 0.53 : outcome === "critical" ? 0.47 : 0.25);
			pivot.rotation.set(
				tilt * (dodge ? -Math.cos(local) : Math.sin(local)),
				pulse * (dodge ? 0.42 : -0.13),
				tilt * (dodge ? Math.sin(local) : Math.cos(local)),
				"ZXY",
			);
		},
		remove(token: Miniature) {
			moving.delete(token);
			token.body.skeleton.dispose();
			skeletons.delete(token.body.skeleton);
		},
		setFigure(token: Miniature, figure: TokenFigure = "traveler") {
			const geometry = geometryFor(figure);
			if (token.body.geometry === geometry) return false;
			token.body.geometry = geometry;
			token.figure = figure;
			token.rig = bindRig(figure, token.body.skeleton, token.reaction);
			fitFigureBounds(token.body);
			applyPose(token);
			return true;
		},
		setEnemy(token: Miniature, enemy: boolean) {
			token.base.material = enemy ? enemyBaseMaterial : baseMaterial;
		},
		setFacing(token: Miniature, degrees: number | undefined) {
			if (degrees === undefined || !Number.isFinite(degrees)) return false;
			const angle = THREE.MathUtils.degToRad(180 - degrees);
			if (token.body.rotation.y === angle) return false;
			token.body.rotation.y = angle;
			return true;
		},
		dispose() {
			moving.clear();
			for (const skeleton of skeletons) skeleton.dispose();
			skeletons.clear();
			for (const geometry of figures.values()) geometry.dispose();
			figures.clear();
			for (const asset of [
				baseGeometry,
				baseMaterial,
				enemyBaseMaterial,
				figureMaterial,
				selectionGeometry,
				selectionMaterial,
				turnGeometry,
				turnMaterial,
				targetGeometry,
				targetMaterial,
				areaGeometry,
				areaMaterial,
			])
				asset.dispose();
		},
	};
}
