import * as THREE from "three";
import { studioTurnGlow } from "./studio-turn-label";

const proneDuration = 180;

function solidProfile(points: readonly (readonly [number, number])[]) {
	return new THREE.LatheGeometry(
		points.map(([radius, height]) => new THREE.Vector2(radius, height)),
		24,
	);
}

function lightBand(inner: number, outer: number) {
	return new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2);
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
		[0.268, 0.172],
		[0, 0.172],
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
	const bodyGeometry = solidProfile([
		[0, 0.159],
		[0.137, 0.159],
		[0.151, 0.202],
		[0.173, 0.249],
		[0.177, 0.295],
		[0.163, 0.336],
		[0.128, 0.365],
		[0.072, 0.382],
		[0.066, 0.41],
		[0.091, 0.42],
		[0.117, 0.458],
		[0.124, 0.498],
		[0.115, 0.536],
		[0.09, 0.57],
		[0.048, 0.59],
		[0, 0.596],
	]).translate(0, -0.159, 0);
	const silver = new THREE.MeshStandardMaterial({
		color: "hsl(211, 34%, 61%)",
		roughness: 0.57,
		metalness: 0.33,
	});
	const bronze = new THREE.MeshStandardMaterial({
		color: "hsl(21, 41%, 49%)",
		roughness: 0.62,
		metalness: 0.29,
	});
	const selectionGeometry = lightBand(0.388, 0.427);
	const turnGeometry = lightBand(0.444, 0.476);
	const targetGeometry = lightBand(0.503, 0.541);
	const areaGeometry = lightBand(0.556, 0.584);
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
		geometry: THREE.RingGeometry,
		material: THREE.MeshBasicMaterial,
	) {
		const mesh = new THREE.Mesh(geometry, material);
		mesh.position.y = 0.07;
		mesh.visible = false;
		mesh.raycast = () => undefined;
		return mesh;
	}

	function create(id: string) {
		const group = new THREE.Group();
		group.userData.tokenId = id;
		const base = new THREE.Mesh(baseGeometry, baseMaterial);
		base.name = "token-base";
		base.castShadow = base.receiveShadow = true;
		const body = new THREE.Mesh(bodyGeometry, silver);
		body.name = "token-body";
		body.position.y = 0.159;
		body.castShadow = body.receiveShadow = true;
		const selected = ring(selectionGeometry, selectionMaterial);
		const turn = ring(turnGeometry, turnMaterial);
		const target = ring(targetGeometry, targetMaterial);
		const area = ring(areaGeometry, areaMaterial);
		group.add(base, body, selected, turn, target, area);
		return {
			group,
			body,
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
		token.body.rotation.z = -token.prone * Math.PI * 0.46;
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
		removePose(token: Miniature) {
			moving.delete(token);
		},
		setFinish(token: ReturnType<typeof create>, hasSilverFinish: boolean) {
			token.body.material = hasSilverFinish ? silver : bronze;
		},
		dispose() {
			moving.clear();
			for (const asset of [
				baseGeometry,
				baseMaterial,
				bodyGeometry,
				silver,
				bronze,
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
