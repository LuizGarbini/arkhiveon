import * as THREE from "three";
import { studioTimberPanel } from "./studio-interior-textures";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

type WallSpan = Pick<StudioCutawayWall, "center" | "angle"> & {
	length: number;
};

type Beam = {
	x: number;
	y: number;
	width: number;
	height: number;
	angle: number;
};

export function createStudioTimberWalls(
	root: THREE.Group,
	box: THREE.BufferGeometry,
	woodGrain: THREE.Texture,
	unit: number,
	wallHeight: number,
	wallDepth: number,
) {
	const plasterGrain = studioTimberPanel();
	const lime = new THREE.MeshStandardMaterial({
		map: plasterGrain,
		bumpMap: plasterGrain,
		bumpScale: 0.018,
		roughness: 0.97,
	});
	const timber = new THREE.MeshStandardMaterial({
		color: "hsl(28, 33%, 28%)",
		map: woodGrain,
		bumpMap: woodGrain,
		bumpScale: 0.023,
		roughness: 0.86,
	});
	const transform = new THREE.Object3D();
	const wallMatrix = new THREE.Matrix4();
	const local = new THREE.Matrix4();
	const heightScale = new THREE.Matrix4();
	let wallCount = 0;
	let beamCount = 0;
	let infill: THREE.InstancedMesh | undefined;
	let framing: THREE.InstancedMesh | undefined;

	return {
		add(wall: WallSpan): StudioCutawayWall {
			const panelIndex = wallCount;
			const beamStart = beamCount;
			const bayCount = Math.min(18, Math.ceil(wall.length / (unit * 2.2)));
			wallCount += bayCount;
			const bayWidth = wall.length / bayCount;
			const beamWidth = Math.min(unit * 0.139, bayWidth * 0.23);
			const depth = wallDepth * 1.22;
			const parts: Beam[] = [];
			for (const y of [beamWidth / 2, wallHeight - beamWidth / 2]) {
				parts.push({
					x: 0,
					y,
					width: wall.length,
					height: beamWidth,
					angle: 0,
				});
			}
			for (let bay = 0; bay <= bayCount; bay++) {
				const x =
					THREE.MathUtils.clamp(
						bay * bayWidth,
						beamWidth / 2,
						wall.length - beamWidth / 2,
					) -
					wall.length / 2;
				parts.push({
					x,
					y: wallHeight / 2,
					width: beamWidth,
					height: wallHeight,
					angle: 0,
				});
			}
			const rail = wallHeight * 0.296;
			parts.push({
				x: 0,
				y: rail,
				width: wall.length,
				height: beamWidth * 0.53,
				angle: 0,
			});
			if (bayWidth >= unit * 1.3) {
				for (let bay = 0; bay < bayCount; bay++) {
					const braceWidth = bayWidth - beamWidth * 0.72;
					const braceHeight = wallHeight - rail - beamWidth * 1.2;
					parts.push({
						x: (bay + 0.5) * bayWidth - wall.length / 2,
						y: (rail + wallHeight - beamWidth * 0.48) / 2,
						width: Math.hypot(braceWidth, braceHeight),
						height: beamWidth * 0.74,
						angle: Math.atan2(braceHeight, braceWidth) * (bay % 2 ? -1 : 1),
					});
				}
			}
			beamCount += parts.length;
			return {
				center: wall.center,
				angle: wall.angle,
				width: wall.length,
				height: wallHeight,
				depth,
				applyHeight(factor) {
					if (!infill || !framing) return;
					wallMatrix.makeRotationY(wall.angle).setPosition(wall.center);
					heightScale.makeScale(1, factor, 1);
					transform.rotation.set(0, 0, 0);
					// O frechal cobre o topo do painel, inclusive com as paredes baixas.
					transform.scale.set(bayWidth, wallHeight - beamWidth, wallDepth);
					// Cada vão mantém a escala da textura mesmo em paredes longas.
					for (let i = 0; i < bayCount; i++) {
						transform.position.set(
							(i + 0.5) * bayWidth - wall.length / 2,
							wallHeight / 2,
							0,
						);
						transform.updateMatrix();
						local
							.multiplyMatrices(wallMatrix, heightScale)
							.multiply(transform.matrix);
						infill.setMatrixAt(panelIndex + i, local);
					}
					for (const [index, part] of parts.entries()) {
						transform.position.set(part.x, part.y, 0);
						transform.rotation.z = part.angle;
						transform.scale.set(part.width, part.height, depth);
						transform.updateMatrix();
						local
							.multiplyMatrices(wallMatrix, heightScale)
							.multiply(transform.matrix);
						framing.setMatrixAt(beamStart + index, local);
					}
					infill.instanceMatrix.needsUpdate = true;
					framing.instanceMatrix.needsUpdate = true;
				},
			};
		},
		finish() {
			if (!wallCount) return;
			infill = new THREE.InstancedMesh(box, lime, wallCount);
			infill.name = "studio-wall-plaster";
			framing = new THREE.InstancedMesh(box, timber, beamCount);
			framing.name = "studio-wall-timber";
			for (const mesh of [infill, framing]) {
				mesh.castShadow = mesh.receiveShadow = true;
				mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
				root.add(mesh);
			}
		},
		updateBounds() {
			infill?.computeBoundingSphere();
			framing?.computeBoundingSphere();
		},
		dispose() {
			infill?.dispose();
			framing?.dispose();
			lime.dispose();
			timber.dispose();
			plasterGrain.dispose();
		},
	};
}
