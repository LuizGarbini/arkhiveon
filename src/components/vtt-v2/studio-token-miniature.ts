import * as THREE from "three";
import type { TokenFigure } from "@/lib/vtt/token-figure";
import {
	createStudioFigureGeometry,
	STUDIO_FIGURE_JOINTS,
} from "./studio-figure-geometry";
import { studioTurnGlow } from "./studio-turn-label";

const proneDuration = 180;
const baseTop = 0.172;
const bodyHeight = 0.159;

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

export function mountStudioTokenMiniatures(host: HTMLElement) {
	const baseGeometry = solidProfile([
		[0, 0.018],
		[0.254, 0.018],
		[0.302, 0.03],
		[0.319, 0.055],
		[0.319, 0.081],
		[0.293, 0.095],
		[0.29, 0.113],
		[0.302, 0.124],
		[0.299, 0.146],
		[0.268, baseTop],
		[0, baseTop],
	]);
	const vertices = baseGeometry.getAttribute("position");
	const iron = new THREE.Color("hsl(222, 16%, 26%)");
	const edge = new THREE.Color("hsl(32, 24%, 59%)");
	const inset = new THREE.Color("hsl(224, 15%, 14%)");
	const shades = [];
	for (let vertex = 0; vertex < vertices.count; vertex++) {
		const y = vertices.getY(vertex);
		const color = y > 0.107 && y < 0.15 ? edge : y < 0.043 ? inset : iron;
		shades.push(color.r, color.g, color.b);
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

	function create(id: string, figure: TokenFigure = "traveler") {
		const group = new THREE.Group();
		group.userData.tokenId = id;
		const base = new THREE.Mesh(baseGeometry, baseMaterial);
		base.name = "token-base";
		base.castShadow = base.receiveShadow = true;
		const body = new THREE.SkinnedMesh(geometryFor(figure), figureMaterial);
		const bones = STUDIO_FIGURE_JOINTS.map(({ name, position: [x, y, z] }) => {
			const bone = new THREE.Bone();
			bone.name = name;
			bone.position.set(x, y, z);
			return bone;
		});
		const [root, ...limbs] = bones;
		root.add(...limbs);
		body.add(root);
		const skeleton = new THREE.Skeleton(bones);
		body.bind(skeleton);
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
		return {
			group,
			body,
			bones,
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
		create,
		setProne(
			token: Miniature,
			prone: boolean,
			portrait: THREE.Sprite | undefined,
			time: number,
			animate: boolean,
		) {
			token.portrait = portrait;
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
			const step = Math.sin((time / 340) * Math.PI * 2) * strength;
			const [, leftLeg, rightLeg, leftArm, rightArm] = token.bones;
			leftLeg.rotation.x = step * 0.48;
			rightLeg.rotation.x = -step * 0.48;
			leftArm.rotation.x = -step * 0.3;
			rightArm.rotation.x = step * 0.3;
			token.body.rotation.x = strength * (0.075 + Math.abs(step) * 0.03);
		},
		setAttackPose(
			token: Miniature,
			facing: number,
			windup: number,
			release: number,
		) {
			const strength = 1 - token.prone;
			const recoil = (release * 0.16 - windup * 0.055) * strength;
			const swipe = (windup * 0.34 - release * 0.78) * strength;
			const [, leftLeg, rightLeg, leftArm, rightArm] = token.bones;
			const leftHanded = token.figure === "scout" || token.figure === "mystic";
			leftLeg.rotation.x = recoil * 0.68;
			rightLeg.rotation.x = -recoil * 0.68;
			leftArm.rotation.x = leftHanded ? swipe : -release * 0.15 * strength;
			rightArm.rotation.x = leftHanded ? -release * 0.15 * strength : swipe;
			token.body.rotation.x = recoil;
			token.body.rotation.y = facing;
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
			fitFigureBounds(token.body);
			applyPose(token);
			return true;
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
