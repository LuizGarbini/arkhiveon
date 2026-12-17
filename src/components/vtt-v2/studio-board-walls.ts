import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import { createStudioCavernWalls } from "./studio-cavern-wall";
import { createCryptAshlar } from "./studio-crypt-ashlar";
import { cryptPilasterCount, mountCryptReliefs } from "./studio-crypt-relief";
import {
	createStudioDoorGeometry,
	createStudioWindowGeometry,
} from "./studio-door-geometry";
import {
	studioContactShadow,
	studioInteriorGrain,
} from "./studio-interior-textures";
import {
	applyStoneWeathering,
	studioStoneSurface,
} from "./studio-stone-material";
import { createStudioTimberWalls } from "./studio-timber-walls";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

const courses = 4;
const pilasterCourses = [
	{ bottom: 0, top: 0.12, width: 0.57, depth: 2.1 },
	{ bottom: 0.12, top: 0.21, width: 0.48, depth: 1.87 },
	{ bottom: 0.21, top: 0.79, width: 0.37, depth: 1.61 },
	{ bottom: 0.79, top: 0.88, width: 0.47, depth: 1.82 },
	{ bottom: 0.88, top: 1, width: 0.54, depth: 2 },
];
const maxStonesPerCourse = 36;

type WallSegment = {
	start: THREE.Vector3;
	axis: THREE.Vector3;
	center: THREE.Vector3;
	angle: number;
	length: number;
};

function segmentsOf(
	walls: readonly VTTWall[],
	project: (point: WallPoint) => THREE.Vector3,
) {
	return walls.flatMap((wall) => {
		const start = project({ x: wall.x1, y: wall.y1 });
		const end = project({ x: wall.x2, y: wall.y2 });
		const axis = end.clone().sub(start);
		const length = axis.length();
		if (!Number.isFinite(length) || length < 0.001) return [];
		const angle = -Math.atan2(axis.z, axis.x);
		const center = start.clone().lerp(end, 0.5);
		return [{ wall, start, axis: axis.normalize(), center, angle, length }];
	});
}

export function mountStudioBoardWalls(
	scene: THREE.Scene,
	walls: readonly VTTWall[],
	project: (point: WallPoint) => THREE.Vector3,
	cellSize: number,
	rockWalls = false,
	onMaterialReady?: () => void,
	style?: "crypt" | "timber",
	interior?: (x: number, z: number) => boolean,
) {
	const cryptStyle = style === "crypt";
	const timberStyle = style === "timber" && !rockWalls;
	const root = new THREE.Group();
	scene.add(root);
	const segments = segmentsOf(walls, project);
	const box = new THREE.BoxGeometry();
	const slate = studioStoneSurface(walls.length ? onMaterialReady : undefined);
	const woodGrain = studioInteriorGrain("wood");
	const mortar = new THREE.MeshStandardMaterial({
		color: "hsl(225, 10%, 23%)",
		roughness: 1,
	});
	const stone = new THREE.MeshStandardMaterial({
		map: slate.map,
		bumpMap: slate.bumpMap,
		roughnessMap: slate.roughnessMap,
		bumpScale: rockWalls ? 0.087 : 0.053,
		roughness: 1,
	});
	const oak = new THREE.MeshStandardMaterial({
		color: cryptStyle ? "hsl(26, 24%, 28%)" : "hsl(28, 39%, 43%)",
		map: woodGrain,
		bumpMap: woodGrain,
		bumpScale: 0.023,
		roughness: 0.87,
	});
	const frame = new THREE.MeshStandardMaterial({
		color: "hsl(32, 11%, 47%)",
		map: slate.map,
		bumpMap: slate.bumpMap,
		roughnessMap: slate.roughnessMap,
		bumpScale: 0.022,
		roughness: 0.91,
	});
	const iron = new THREE.MeshStandardMaterial({
		color: cryptStyle ? "hsl(36, 38%, 42%)" : "hsl(37, 32%, 34%)",
		metalness: 0.6,
		roughness: 0.46,
	});
	const unit = THREE.MathUtils.clamp(cellSize || 1, 0.35, 1.55);
	if (cryptStyle && !rockWalls) applyStoneWeathering(stone, unit, "wall");
	const wallHeight = unit * 1.52;
	const wallDepth = unit * 0.25;
	const timber = timberStyle
		? createStudioTimberWalls(root, box, woodGrain, unit, wallHeight, wallDepth)
		: undefined;
	const openingFrame = timberStyle ? oak : frame;
	const cutawayWalls: StudioCutawayWall[] = [];
	const decoratedPanels: {
		pilasters: { point: THREE.Vector3; hidden: boolean }[];
		refresh: () => void;
	}[] = [];
	const cavern = rockWalls ? createStudioCavernWalls(root, stone, unit) : null;
	const doors = new Map<string, THREE.Group>();
	const windows = new Map<string, readonly [THREE.Group, THREE.Group]>();
	const windowTargets = new Map<
		THREE.Object3D,
		{ id: string; point: WallPoint }
	>();
	const windowMeshes: THREE.Mesh[] = [];
	const stones: Array<{
		point: THREE.Vector3;
		length: number;
		bottom: number;
		top: number;
		cap: boolean;
		course: number;
		depthFactor: number;
		pilaster?: { hidden: boolean };
	}> = [];
	const foundations: WallSegment[] = [];
	const transform = new THREE.Object3D();
	const scratch = new THREE.Color();
	let masonry: THREE.InstancedMesh | undefined;
	let bevel: THREE.BufferGeometry | undefined;
	let doorGeometry: ReturnType<typeof createStudioDoorGeometry> | undefined;
	let windowGeometry: ReturnType<typeof createStudioWindowGeometry> | undefined;
	let foundation:
		| THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
		| undefined;

	const panelCount =
		cavern || timber
			? 0
			: segments.filter(
					({ wall }) => wall.kind !== "door" && wall.kind !== "window",
				).length;
	const backing = panelCount
		? new THREE.InstancedMesh(box, mortar, panelCount)
		: null;
	if (backing) {
		backing.name = "studio-wall-mortar";
		backing.castShadow = backing.receiveShadow = true;
		backing.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		root.add(backing);
	}
	let panelCursor = 0;

	function installPilasters(wall: WallSegment) {
		const count = cryptPilasterCount(wall.length, unit);
		return Array.from({ length: count }, (_, index) => {
			const distance = ((index + 0.5) * wall.length) / count;
			const point = wall.start.clone().addScaledVector(wall.axis, distance);
			const pilaster = { point, hidden: false };
			for (const course of pilasterCourses) {
				stones.push({
					point,
					length: unit * course.width,
					bottom: wallHeight * course.bottom,
					top: wallHeight * course.top,
					cap: false,
					course: Math.floor(courses * course.bottom),
					depthFactor: course.depth,
					pilaster,
				});
			}
			return pilaster;
		});
	}

	function installPanel(wall: WallSegment) {
		const panelIndex = panelCursor++;
		foundations.push(wall);

		const first = stones.length;
		const count = THREE.MathUtils.clamp(
			Math.ceil(wall.length / (unit * 0.75)),
			1,
			maxStonesPerCourse,
		);
		const stoneWidth = wall.length / count;
		const rowHeight = wallHeight / courses;
		const gap = Math.min(unit * 0.023, stoneWidth * 0.12);
		const vary = harborRandom(
			Math.round(
				(wall.start.x + 1.17) * 42283 + (wall.start.z + 1.61) * 61939,
			) || 1,
		);
		for (let row = 0; row < courses; row++) {
			const stagger = row % 2 === 0 ? 0 : 0.5;
			let left = 0;
			for (let col = stagger ? 0 : 1; col <= count; col++) {
				const right =
					col === count
						? wall.length
						: (col + stagger + (vary() - 0.5) * 0.29) * stoneWidth;
				stones.push({
					point: wall.start
						.clone()
						.addScaledVector(wall.axis, (left + right) / 2),
					length: right - left - gap,
					bottom: row * rowHeight + gap / 2,
					top: (row + 1) * rowHeight - gap / 2,
					cap: false,
					course: row,
					depthFactor: 0.91 + vary() * 0.24,
				});
				left = right;
			}
		}
		for (let index = 0; index < count; index++)
			stones.push({
				point: wall.start
					.clone()
					.addScaledVector(wall.axis, (index + 0.5) * stoneWidth),
				length: stoneWidth - gap * 0.38,
				bottom: wallHeight,
				top: wallHeight + unit * 0.11,
				cap: true,
				course: courses,
				depthFactor: 1.2,
			});
		const pilasters = cryptStyle ? installPilasters(wall) : [];
		const end = stones.length;
		let lastHeight = 1;
		const panel: StudioCutawayWall = {
			center: wall.center,
			angle: wall.angle,
			width: wall.length,
			height: wallHeight + unit * 0.11,
			depth: wallDepth * (pilasters.length ? 2.1 : 1.2),
			applyHeight(factor) {
				lastHeight = factor;
				const cut = wallHeight * factor;
				transform.rotation.y = wall.angle;
				if (backing) {
					transform.position.copy(wall.center).setY(cut / 2);
					transform.scale.set(
						wall.length + unit * 0.015,
						cut,
						wallDepth * 0.83,
					);
					transform.updateMatrix();
					backing.setMatrixAt(panelIndex, transform.matrix);
					backing.instanceMatrix.needsUpdate = true;
				}
				if (!masonry) return;
				for (let i = first; i < end; i++) {
					const { point, length, bottom, top, cap, depthFactor, pilaster } =
						stones[i];
					const y = cap ? cut : Math.min(cut, bottom);
					const height = pilaster?.hidden
						? 0
						: cap
							? top - bottom
							: Math.max(0, Math.min(top, cut) - y);
					if (height > 0) {
						transform.position.copy(point).setY(y + height / 2);
						transform.scale.set(length, height, wallDepth * depthFactor);
					} else {
						// A base do mapa pode ser transparente. Recolha o bloco dentro
						// da argamassa, mantendo a matriz inversível para as normais.
						transform.position.copy(wall.center).setY(cut / 2);
						transform.scale.setScalar(0.0001);
					}
					transform.updateMatrix();
					masonry.setMatrixAt(i, transform.matrix);
				}
				masonry.instanceMatrix.needsUpdate = true;
			},
		};
		cutawayWalls.push(panel);
		if (pilasters.length)
			decoratedPanels.push({
				pilasters,
				refresh: () => panel.applyHeight(lastHeight),
			});
	}

	function installDoor(wall: WallSegment, id: string) {
		const entrance = new THREE.Group();
		entrance.position.copy(wall.center);
		entrance.rotation.y = wall.angle;
		root.add(entrance);
		const width = wall.length;
		const height = wallHeight;
		doorGeometry ??= createStudioDoorGeometry(style);
		const jamb = width * 0.0935;
		const inset = width - 2 * jamb;
		const leafHeight = height * 0.93;
		const sillHeight = unit * 0.036;
		const sill = new THREE.Mesh(box, frame);
		sill.name = "studio-door-sill";
		sill.position.copy(wall.center).setY(sillHeight / 2);
		sill.rotation.y = wall.angle;
		sill.scale.set(
			width,
			sillHeight,
			timberStyle ? Math.min(unit, cellSize) : wallDepth * 1.65,
		);
		sill.receiveShadow = true;
		root.add(sill);

		const gate = new THREE.Group();
		gate.position.x = -inset / 2;
		entrance.add(gate);
		doors.set(id, gate);

		function piece(
			parent: THREE.Group,
			material: THREE.Material,
			geometry: THREE.BufferGeometry,
			x: number,
			name: string,
		) {
			const mesh = new THREE.Mesh(geometry, material);
			mesh.name = name;
			mesh.scale.set(inset, leafHeight, wallDepth);
			mesh.position.x = x;
			mesh.castShadow = mesh.receiveShadow = true;
			parent.add(mesh);
		}

		piece(entrance, openingFrame, doorGeometry.frame, 0, "studio-door-arch");
		piece(gate, mortar, doorGeometry.core, inset / 2, "studio-door-core");
		piece(gate, oak, doorGeometry.planks, inset / 2, "studio-door-planks");
		piece(gate, iron, doorGeometry.hardware, inset / 2, "studio-door-hardware");

		cutawayWalls.push({
			center: wall.center,
			angle: wall.angle,
			width,
			height: leafHeight * (cryptStyle ? 1.137 : timberStyle ? 1.1 : 1.075),
			depth: wallDepth,
			kind: "door",
			applyHeight: (factor) => {
				entrance.scale.y = factor;
			},
		});
	}

	function installWindow(wall: WallSegment & { wall: VTTWall }) {
		const rootWindow = new THREE.Group();
		rootWindow.position.copy(wall.center);
		rootWindow.rotation.y = wall.angle;
		rootWindow.name = "studio-window";
		root.add(rootWindow);
		foundations.push(wall);
		windowGeometry ??= createStudioWindowGeometry();
		const geometry = windowGeometry;
		const surround = new THREE.Mesh(geometry.frame, openingFrame);
		surround.name = "studio-window-frame";
		surround.scale.set(wall.length, wallHeight, wallDepth);
		surround.castShadow = surround.receiveShadow = true;
		rootWindow.add(surround);

		const leafWidth = wall.length * 0.402;
		function shutter(direction: 1 | -1) {
			const hinge = new THREE.Group();
			hinge.position.set(
				-direction * wall.length * 0.407,
				wallHeight * 0.69,
				0,
			);
			hinge.name = "studio-window-shutter";
			for (const [shape, material] of [
				[geometry.planks, oak],
				[geometry.hinges, iron],
			] as const) {
				const panel = new THREE.Mesh(shape, material);
				panel.position.x = (direction * leafWidth) / 2;
				panel.scale.set(leafWidth, wallHeight * 0.41, wallDepth);
				panel.castShadow = panel.receiveShadow = true;
				hinge.add(panel);
			}
			rootWindow.add(hinge);
			return hinge;
		}
		windows.set(wall.wall.id, [shutter(1), shutter(-1)]);
		const target = new THREE.Mesh(box, mortar);
		target.name = "studio-window-hit-area";
		target.visible = false;
		target.position.y = wallHeight * 0.68;
		target.scale.set(wall.length, wallHeight * 0.59, wallDepth);
		rootWindow.add(target);
		windowMeshes.push(target);
		windowTargets.set(target, {
			id: wall.wall.id,
			point: {
				x: (wall.wall.x1 + wall.wall.x2) / 2,
				y: (wall.wall.y1 + wall.wall.y2) / 2,
			},
		});
		cutawayWalls.push({
			center: wall.center,
			angle: wall.angle,
			width: wall.length,
			height: wallHeight,
			depth: wallDepth,
			kind: "window",
			applyHeight: (factor) => {
				rootWindow.scale.y = factor;
			},
		});
	}

	for (const segment of segments) {
		if (segment.wall.kind === "door") {
			installDoor(segment, segment.wall.id);
		} else if (segment.wall.kind === "window") {
			installWindow(segment);
		} else if (timber) {
			cutawayWalls.push(timber.add(segment));
			foundations.push(segment);
		} else if (cavern) {
			cutawayWalls.push(cavern.add(segment));
			foundations.push(segment);
		} else {
			installPanel(segment);
		}
	}
	if (stones.length) {
		// High-detail edges on modest scenes. Large maps retain the same material on boxes.
		if (stones.length <= 1_600)
			bevel = cryptStyle
				? createCryptAshlar(0.09)
				: new RoundedBoxGeometry(1, 1, 1, 1, 0.09);
		masonry = new THREE.InstancedMesh(bevel ?? box, stone, stones.length);
		masonry.name = "studio-masonry";
		masonry.castShadow = masonry.receiveShadow = true;
		masonry.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		// The full-height masonry bounds also contain the cutaway poses.
		const weathering = harborRandom(67143);
		stones.forEach(({ cap, course, pilaster }, i) => {
			const dampBase = course === 0 && weathering() > 0.48;
			const lightness =
				(cap ? 0.55 : 0.42 + course * 0.014) +
				weathering() * 0.13 -
				(dampBase ? 0.08 : 0) +
				(pilaster ? 0.08 : 0);
			const cool = weathering() > 0.5;
			masonry?.setColorAt(
				i,
				scratch.setHSL(
					dampBase ? 0.19 : cool ? 0.59 : 0.095,
					dampBase ? 0.16 : cool ? 0.03 : 0.085,
					lightness,
					THREE.SRGBColorSpace,
				),
			);
		});
		root.add(masonry);
	}
	// A planta reserva uma célula de largura para a parede. A soleira
	// cobre as faixas entre esse recorte e a viga de cada lado, com uma
	// soleira própria nas portas. Ela permanece no chão durante o corte da câmera.
	const sills =
		timber && foundations.length
			? new THREE.InstancedMesh(box, oak, foundations.length)
			: null;
	if (sills) {
		sills.name = "studio-timber-sills";
		sills.receiveShadow = true;
		sills.raycast = () => {};
		const depth = Math.min(unit, cellSize);
		foundations.forEach(({ center, angle, length }, index) => {
			const height =
				Math.min(0.019, depth * 0.017) *
				(Math.abs(Math.sin(angle)) > 0.5 ? 0.9 : 1);
			transform.position.copy(center).setY(height / 2);
			transform.rotation.y = angle;
			transform.scale.set(length, height, depth);
			transform.updateMatrix();
			sills.setMatrixAt(index, transform.matrix);
		});
		root.add(sills);
	}

	if (foundations.length) {
		foundation = new THREE.InstancedMesh(
			new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
			new THREE.MeshBasicMaterial({
				color: "hsl(224, 18%, 8%)",
				map: studioContactShadow("wall"),
				transparent: true,
				opacity: 0.53,
				depthWrite: false,
				toneMapped: false,
			}),
			foundations.length,
		);
		foundation.name = "studio-wall-contact";
		foundations.forEach(({ center, angle, length }, index) => {
			// A sombra do rodapé deve ficar acima da face superior das tábuas.
			transform.position.copy(center).setY(timber ? 0.023 : 0.012);
			transform.rotation.y = angle;
			transform.scale.set(length + unit * 0.14, 1, wallDepth * 3.9);
			transform.updateMatrix();
			foundation?.setMatrixAt(index, transform.matrix);
		});
		root.add(foundation);
	}
	cavern?.finish();
	timber?.finish();
	for (const panel of cutawayWalls) panel.applyHeight(1);
	timber?.updateBounds();
	backing?.computeBoundingSphere();
	masonry?.computeBoundingSphere();
	if (masonry?.boundingSphere) masonry.boundingSphere.radius += unit;
	const reliefs =
		cryptStyle && !rockWalls && interior
			? mountCryptReliefs(root, cutawayWalls, unit, slate.map, {
					cell: cellSize,
					interior,
				})
			: null;
	return {
		cutawayWalls: reliefs?.cutawayWalls ?? cutawayWalls,
		doors,
		windows,
		updateSconces(points: readonly WallPoint[]) {
			if (!decoratedPanels.length && !reliefs) return false;
			const lightPoints = points.map(project);
			const clearanceSquared = (unit * 0.66) ** 2;
			let changed = reliefs?.updateSconces(lightPoints) ?? false;
			for (const { pilasters, refresh } of decoratedPanels) {
				let panelChanged = false;
				for (const pilaster of pilasters) {
					const hidden = lightPoints.some(
						(light) =>
							light.distanceToSquared(pilaster.point) < clearanceSquared,
					);
					if (hidden === pilaster.hidden) continue;
					pilaster.hidden = hidden;
					panelChanged = true;
				}
				if (!panelChanged) continue;
				refresh();
				changed = true;
			}
			return changed;
		},
		hitWindow(ray: THREE.Raycaster) {
			const hit = ray.intersectObjects(windowMeshes, false)[0];
			const opening = hit && windowTargets.get(hit.object);
			return hit && opening
				? { ...opening, distance: hit.distance }
				: undefined;
		},
		dispose() {
			root.removeFromParent();
			reliefs?.dispose();
			backing?.dispose();
			sills?.dispose();
			masonry?.dispose();
			cavern?.dispose();
			timber?.dispose();
			box.dispose();
			bevel?.dispose();
			if (doorGeometry)
				for (const geometry of Object.values(doorGeometry)) geometry.dispose();
			if (windowGeometry)
				for (const geometry of Object.values(windowGeometry))
					geometry.dispose();
			slate.dispose();
			woodGrain.dispose();
			if (foundation) {
				foundation.geometry.dispose();
				foundation.material.map?.dispose();
				foundation.material.dispose();
				foundation.dispose();
			}
			for (const material of [mortar, stone, oak, frame, iron])
				material.dispose();
		},
	};
}
